package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.AgenteDtos.Consideracao;
import br.com.treinos.api.agente.AgenteDtos.Diferenca;
import br.com.treinos.api.agente.AgenteDtos.PropostaDoPlano;
import br.com.treinos.api.agente.PropostaDePlano.Situacao;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente.Previa;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.agente.metodo.MudancasDoPlano;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auditoria.ViaAssistente;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.planos.PlanoBase;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Propostas de alteração no rascunho de um plano: o modelo monta a prévia, só a pessoa que conversou a vê, confirma ou recusa.
 * Confirmar não recebe conteúdo: aplica o que a prévia mostrou, com permissão, carteira, aceite e versão do plano relidos do banco,
 * numa transação só, com a linha travada. Confirmar de novo o que já foi aplicado devolve o mesmo resultado sem gravar; plano
 * mudado, prazo vencido ou proposta já recusada é 409. Proposta de outra pessoa ou consultoria é 404.
 */
@Service
public class PropostasDoAgente {

    static final Duration PRAZO = Duration.ofMinutes(15);

    private final PropostaDePlanoRepository propostas;
    private final RascunhosDoAgente rascunhos;
    private final AgenteAlteracaoRepository alteracoes;
    private final AcessoDaConversa acesso;
    private final SuspensaoDoAgente suspensao;
    private final AlunosDoEscopo escopo;
    private final AlunoRepository alunos;
    private final PlanoTreinoRepository planosDeTreino;
    private final PlanoDietaRepository planosDeDieta;
    private final MemoriaDoAgente memoria;
    private final Auditoria auditoria;
    private final JsonMapper json;
    private final TransactionTemplate transacao;

    public PropostasDoAgente(PropostaDePlanoRepository propostas, RascunhosDoAgente rascunhos, AgenteAlteracaoRepository alteracoes,
                             AcessoDaConversa acesso, AlunosDoEscopo escopo, AlunoRepository alunos, PlanoTreinoRepository planosDeTreino,
                             PlanoDietaRepository planosDeDieta, MemoriaDoAgente memoria, Auditoria auditoria, JsonMapper json,
                             PlatformTransactionManager transacoes, SuspensaoDoAgente suspensao) {
        this.propostas = propostas;
        this.rascunhos = rascunhos;
        this.alteracoes = alteracoes;
        this.acesso = acesso;
        this.suspensao = suspensao;
        this.escopo = escopo;
        this.alunos = alunos;
        this.planosDeTreino = planosDeTreino;
        this.planosDeDieta = planosDeDieta;
        this.memoria = memoria;
        this.auditoria = auditoria;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /**
     * Grava a prévia da mensagem; nulo se o depois é igual ao antes. Mudança que não saiu nas diferenças é erro: a pessoa só
     * confirma o que vê. O plano não é tocado.
     */
    PropostaDoPlano criar(UUID conversaId, UUID mensagemId, UUID usuarioId, Previa previa, List<Consideracao> consideracoes) {
        List<Diferenca> diferencas = AgenteAlteracao.TREINO.equals(previa.tipo())
                ? DiferencasDoPlano.treino(previa.antes(), previa.depois()) : DiferencasDoPlano.dieta(previa.antes(), previa.depois());
        if (diferencas.isEmpty()) {
            if (DiferencasDoPlano.mudou(previa.antes(), previa.depois())) throw new IllegalStateException("Mudança sem diferença visível");
            return null;
        }
        var depois = previa.depois().deepCopy();
        depois.remove("ergogenicos"); // a prévia não mexe neles: não há por que guardar
        Instant agora = Instant.now();
        return transacao.execute(s -> dto(propostas.save(new PropostaDePlano(conversaId, mensagemId, usuarioId, previa.alunoId(),
                previa.tipo(), previa.planoId(), previa.versaoBase(), depois.toString(),
                json.writeValueAsString(Map.of("diferencas", diferencas, "consideracoes", consideracoes,
                        "tipos", MudancasDoPlano.tipos(AgenteAlteracao.TREINO.equals(previa.tipo()), previa.antes(), previa.depois()))),
                agora, agora.plus(PRAZO)))));
    }

    /** Das mensagens de uma conversa que a pessoa pode ver (quem chama confere). */
    public Map<UUID, PropostaDoPlano> dasMensagens(Collection<UUID> mensagemIds) {
        if (mensagemIds.isEmpty()) return Map.of();
        return transacao.execute(s -> propostas.findByMensagemIdIn(mensagemIds).stream()
                .collect(Collectors.toMap(PropostaDePlano::getMensagemId, this::dto)));
    }

    public PropostaDoPlano ver(UUID id) {
        UsuarioAutenticado eu = acesso.pessoa();
        return transacao.execute(s -> dto(exigir(propostas.findByIdAndUsuarioId(id, eu.usuarioId()))));
    }

    public PropostaDoPlano confirmar(UUID id) {
        return decidir(id, p -> {
            if (p.getSituacao() == Situacao.APLICADA) return dto(p);
            // qualquer nível: suspenso, nada do assistente é aplicado
            if (suspensao.vigente(AgenteSessao.usuario().usuarioId()) != null) throw SuspensaoDoAgente.suspenso();
            if (p.getSituacao() == Situacao.RECUSADA) throw jaUsada();
            if (vencida(p)) {
                throw new ConflictException("O prazo para aplicar esta prévia acabou e nada mudou. Peça de novo ao assistente.",
                        "PROPOSTA_EXPIRADA");
            }
            rascunhos.aplicar(p);
            p.decidir(Situacao.APLICADA, Instant.now());
            auditar(p, "AGENTE_PROPOSTA_APLICADA", "Aplicou no rascunho uma proposta do assistente.");
            return dto(p);
        });
    }

    public PropostaDoPlano recusar(UUID id) {
        return decidir(id, p -> {
            if (p.getSituacao() == Situacao.APLICADA) throw jaUsada();
            if (p.getSituacao() == Situacao.ABERTA) {
                p.decidir(Situacao.RECUSADA, Instant.now());
                auditar(p, "AGENTE_PROPOSTA_RECUSADA", "Recusou uma proposta do assistente.");
            }
            return dto(p);
        });
    }

    private PropostaDoPlano decidir(UUID id, Function<PropostaDePlano, PropostaDoPlano> decisao) {
        UsuarioAutenticado eu = acesso.pessoa();
        acesso.reler();
        // o que o serviço do plano auditar sai com o nome do assistente, a pedido de quem confirmou
        ViaAssistente.marcar(memoria.identidade().nome());
        try {
            return transacao.execute(s -> decisao.apply(exigir(propostas.travar(id, eu.usuarioId()))));
        } finally {
            ViaAssistente.limpar();
        }
    }

    /** A proposta é da pessoa e ela ainda pode, agora, ver a conversa e alterar aquele plano daquele aluno. */
    private PropostaDePlano exigir(Optional<PropostaDePlano> daPessoa) {
        PropostaDePlano p = daPessoa.orElseThrow(() -> new NaoEncontradoException("Proposta não encontrada."));
        for (String permissao : List.of("AGENTE_USAR", "ALUNO_LER", p.getTipo() + "_LER", p.getTipo() + "_ALTERAR")) {
            AcessoAtual.exigir(permissao);
        }
        escopo.exigir(p.getAlunoId());
        if (!acesso.visiveis(List.of(p.getConversaId())).containsKey(p.getConversaId())) {
            throw new NaoEncontradoException("Proposta não encontrada.");
        }
        return p;
    }

    private PropostaDoPlano dto(PropostaDePlano p) {
        boolean treino = AgenteAlteracao.TREINO.equals(p.getTipo());
        AgenteAlteracao alteracao = p.getSituacao() != Situacao.APLICADA ? null
                : alteracoes.findByMensagemId(p.getMensagemId()).stream().findFirst().orElse(null);
        String situacao = p.getSituacao() != Situacao.ABERTA ? p.getSituacao().name()
                : vencida(p) ? "VENCIDA" : rascunhos.naVersao(p) ? "ABERTA" : "CONFLITO";
        Optional<? extends PlanoBase> plano = treino ? planosDeTreino.findById(p.getPlanoId()) : planosDeDieta.findById(p.getPlanoId());
        // a coluna guarda as diferenças e o "O que levei em conta"; a proposta de antes dele é só a lista
        JsonNode guardado = json.readTree(p.getDiferencas());
        boolean soLista = guardado.isArray();
        return new PropostaDoPlano(p.getId(), p.getTipo(), p.getPlanoId(), p.getAlunoId(),
                alunos.findById(p.getAlunoId()).map(Aluno::getNome).orElse(""), plano.map(PlanoBase::getTitulo).orElse(""),
                Arrays.asList(json.treeToValue(soLista ? guardado : guardado.path("diferencas"), Diferenca[].class)),
                soLista ? List.of() : Arrays.asList(json.treeToValue(guardado.path("consideracoes"), Consideracao[].class)),
                situacao, p.getExpiraEm(), alteracao == null ? null : alteracao.getId(),
                alteracao != null && alteracao.getDesfeitoEm() != null);
    }

    private void auditar(PropostaDePlano p, String acao, String resumo) {
        auditoria.registrarEvento(acao, "PLANO_" + p.getTipo(), p.getPlanoId(), resumo);
    }

    private static boolean vencida(PropostaDePlano p) {
        return !Instant.now().isBefore(p.getExpiraEm());
    }

    private static ConflictException jaUsada() {
        return new ConflictException("Esta proposta já foi decidida.", "PROPOSTA_JA_USADA");
    }
}
