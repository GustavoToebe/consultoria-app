package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.ferramentas.ErroDaFerramenta;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.planos.PlanoServiceBase;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoDetalhe;
import br.com.treinos.api.planos.dto.PlanoDtos.SalvarRascunhoRequest;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoService;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * Plano visto pelo assistente. O modelo só lê; quem grava aqui é a PESSOA, ao confirmar uma proposta ({@link #aplicar}) ou ao
 * desfazê-la ({@link #desfazer}), sempre no RASCUNHO e pelo mesmo serviço da rota do treinador (lock otimista, pasta e
 * ergogênicos). Nunca publica.
 */
@Component
public class RascunhosDoAgente {

    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final PlanoTreinoRepository planosDeTreino;
    private final PlanoDietaRepository planosDeDieta;
    private final AgenteAlteracaoRepository alteracoes;
    private final Auditoria auditoria;
    private final JsonMapper json;

    public RascunhosDoAgente(PlanoTreinoService treinos, PlanoDietaService dietas, PlanoTreinoRepository planosDeTreino,
                             PlanoDietaRepository planosDeDieta, AgenteAlteracaoRepository alteracoes, Auditoria auditoria,
                             JsonMapper json) {
        this.treinos = treinos;
        this.dietas = dietas;
        this.planosDeTreino = planosDeTreino;
        this.planosDeDieta = planosDeDieta;
        this.alteracoes = alteracoes;
        this.auditoria = auditoria;
        this.json = json;
    }

    /** O rascunho do plano de treino do aluno, como o treinador o lê (sem o que o perfil dele não vê). */
    @Transactional(readOnly = true)
    public PlanoDetalhe<ConteudoTreino> lerTreino(UUID alunoId, UUID planoId) {
        AcessoAtual.exigir("TREINO_LER");
        exigirDoAluno(treinos, alunoId, planoId);
        return treinos.detalhe(planoId);
    }

    @Transactional(readOnly = true)
    public PlanoDetalhe<ConteudoDieta> lerDieta(UUID alunoId, UUID planoId) {
        AcessoAtual.exigir("DIETA_LER");
        exigirDoAluno(dietas, alunoId, planoId);
        return dietas.detalhe(planoId);
    }

    /** Nunca publicado, ou com o rascunho mudado depois da última publicação (plano removido = não). */
    @Transactional(readOnly = true)
    public boolean aPublicar(String tipo, UUID planoId) {
        var plano = AgenteAlteracao.TREINO.equals(tipo) ? planosDeTreino.findById(planoId) : planosDeDieta.findById(planoId);
        return plano.filter(p -> !p.isArquivado() && (p.getVersaoPublicada() == 0 || p.rascunhoAlteradoDepoisDePublicar())).isPresent();
    }

    /**
     * Grava a proposta no rascunho e devolve o registro do Desfazer. O plano tem de estar na versão que a prévia leu; qualquer
     * mudança depois dela (edição, publicação, remoção) é 409 {@code CONFLITO_EDICAO}. Quem chama confere o dono e o acesso.
     */
    @Transactional
    AgenteAlteracao aplicar(PropostaDePlano p, List<String> descricoes) {
        if (AgenteAlteracao.TREINO.equals(p.getTipo())) {
            AcessoAtual.exigir("TREINO_ALTERAR");
            return aplicar(treinos, ConteudoTreino.class, p, descricoes, c -> c);
        }
        AcessoAtual.exigir("DIETA_ALTERAR");
        // sem a lista de ergogênicos, o serviço mantém a que está no rascunho; o Desfazer faz o mesmo
        return aplicar(dietas, ConteudoDieta.class, p, descricoes, ConteudoDieta::semErgogenicos);
    }

    private <C> AgenteAlteracao aplicar(PlanoServiceBase<?, ?, C> servico, Class<C> classe, PropostaDePlano p, List<String> descricoes,
                                        UnaryOperator<C> semOQueNaoMuda) {
        if (!naVersao(servico, p)) {
            throw new ConflictException("O plano mudou depois desta prévia. Peça de novo ao assistente.", "CONFLITO_EDICAO");
        }
        var antes = servico.detalhe(p.getPlanoId());
        var plano = antes.plano();
        var depois = servico.salvarRascunho(p.getPlanoId(), new SalvarRascunhoRequest<>(plano.titulo(), plano.inicio(), plano.fim(),
                semOQueNaoMuda.apply(json.readValue(p.getConteudoDepois(), classe)), plano.versao()));
        AgenteAlteracao a = new AgenteAlteracao(p.getMensagemId(), p.getTipo(), p.getPlanoId(), p.getAlunoId(), plano.titulo(),
                plano.inicio(), plano.fim(), json.writeValueAsString(semOQueNaoMuda.apply(antes.rascunho())), depois.plano().versao(),
                Instant.now());
        a.registrar(depois.plano().versao(), json.writeValueAsString(descricoes), "[]");
        return alteracoes.save(a);
    }

    /** O plano da proposta ainda é do aluno, não foi removido e não mudou desde a prévia. */
    @Transactional(readOnly = true)
    public boolean naVersao(PropostaDePlano p) {
        return naVersao(AgenteAlteracao.TREINO.equals(p.getTipo()) ? treinos : dietas, p);
    }

    private static boolean naVersao(PlanoServiceBase<?, ?, ?> servico, PropostaDePlano p) {
        return servico.listar(p.getAlunoId()).stream()
                .anyMatch(x -> x.id().equals(p.getPlanoId()) && x.versao() != null && x.versao() == p.getVersaoBase());
    }

    /**
     * Desfaz a alteração de uma mensagem: devolve o rascunho de antes, mas só se ninguém mexeu no plano depois (a versão do plano é a
     * que o assistente deixou); senão 409 {@code CONFLITO_EDICAO}. Quem chama confere que a conversa é do usuário.
     */
    @Transactional
    public AgenteAlteracao desfazer(UUID alteracaoId) {
        AgenteAlteracao a = alteracoes.findById(alteracaoId).orElseThrow(() -> new NaoEncontradoException("Alteração não encontrada."));
        if (a.getDesfeitoEm() != null) throw new ConflictException("Esta alteração já foi desfeita.", "ALTERACAO_JA_DESFEITA");
        if (AgenteAlteracao.TREINO.equals(a.getTipo())) {
            AcessoAtual.exigir("TREINO_ALTERAR");
            restaurar(treinos, ConteudoTreino.class, a);
        } else {
            AcessoAtual.exigir("DIETA_ALTERAR");
            restaurar(dietas, ConteudoDieta.class, a);
        }
        a.desfazer(Instant.now());
        auditoria.registrarEvento("AGENTE_RASCUNHO_DESFEITO", AgenteAlteracao.TREINO.equals(a.getTipo()) ? "PLANO_TREINO" : "PLANO_DIETA",
                a.getPlanoId(), "Desfez uma alteração do assistente no rascunho de um plano.");
        return a;
    }

    private <C> void restaurar(PlanoServiceBase<?, ?, C> servico, Class<C> classe, AgenteAlteracao a) {
        exigirDoAluno(servico, a.getAlunoId(), a.getPlanoId());
        var atual = servico.detalhe(a.getPlanoId()).plano();
        if (atual.versao() == null || atual.versao() != a.getVersaoDepois()) {
            throw new ConflictException("O plano foi editado depois da alteração do assistente.", "CONFLITO_EDICAO");
        }
        C antes = json.readValue(a.getSnapshotAntes(), classe);
        servico.salvarRascunho(a.getPlanoId(), new SalvarRascunhoRequest<>(a.getTituloAntes(), a.getInicioAntes(), a.getFimAntes(),
                antes, atual.versao()));
    }

    /** O plano tem de ser um plano não arquivado do aluno (a listagem já confere o aluno e o alcance do usuário). */
    private static void exigirDoAluno(PlanoServiceBase<?, ?, ?> servico, UUID alunoId, UUID planoId) {
        if (servico.listar(alunoId).stream().noneMatch(p -> p.id().equals(planoId))) {
            throw new ErroDaFerramenta("Plano não encontrado para este aluno.");
        }
    }
}
