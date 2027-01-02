package br.com.treinos.api.conversas;

import br.com.treinos.api.agenda.Compromisso;
import br.com.treinos.api.agenda.CompromissoRepository;
import br.com.treinos.api.agenda.SituacaoCompromisso;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.atualizacoes.AtualizacaoRepository;
import br.com.treinos.api.conversas.ConversasDtos.Candidato;
import br.com.treinos.api.conversas.ConversasDtos.Observacoes;
import br.com.treinos.api.conversas.ConversasDtos.PlanoDoAluno;
import br.com.treinos.api.conversas.ConversasDtos.ProximoCompromisso;
import br.com.treinos.api.conversas.ConversasDtos.SobreAluno;
import br.com.treinos.api.conversas.ConversasDtos.SobreInteressado;
import br.com.treinos.api.conversas.ConversasDtos.SobreResponse;
import br.com.treinos.api.conversas.ConversasDtos.UltimaAtualizacao;
import br.com.treinos.api.conversas.ConversasDtos.UltimoTreino;
import br.com.treinos.api.conversas.ConversasDtos.Vinculo;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.InscricaoRepository;
import br.com.treinos.api.pagamentos.CobrancaAluno;
import br.com.treinos.api.pagamentos.CobrancaService;
import br.com.treinos.api.pagamentos.ContratacaoAluno;
import br.com.treinos.api.pagamentos.ContratacaoService;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratacaoResponse;
import br.com.treinos.api.pagamentos.PagamentosProperties;
import br.com.treinos.api.retorno.RetornoProperties;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * "Sobre o aluno" ao lado da conversa. Quem chama os serviços direto pula o {@code @PreAuthorize} e a chave da rota de origem:
 * cada bloco confere aqui a permissão, a chave e a trava dos próprios. Sem uma delas o bloco não vai na resposta.
 */
@Service
public class SobreAConversaService {

    /** Até onde se procura o último treino concluído. */
    private static final int DIAS_DO_ULTIMO_TREINO = 90;

    private final ConversasService conversas;
    private final VinculoDasConversas vinculo;
    private final AlunosDoEscopo escopo;
    private final AlunoRepository alunos;
    private final InscricaoRepository inscricoes;
    private final SessaoConcluidaService sessoes;
    private final AtualizacaoRepository atualizacoes;
    private final ContratacaoService contratacoes;
    private final CobrancaService cobrancas;
    private final CompromissoRepository compromissos;
    private final PagamentosProperties pagamentos;
    private final RetornoProperties retorno;

    SobreAConversaService(ConversasService conversas, VinculoDasConversas vinculo, AlunosDoEscopo escopo, AlunoRepository alunos,
                          InscricaoRepository inscricoes, SessaoConcluidaService sessoes, AtualizacaoRepository atualizacoes,
                          ContratacaoService contratacoes, CobrancaService cobrancas, CompromissoRepository compromissos,
                          PagamentosProperties pagamentos, RetornoProperties retorno) {
        this.conversas = conversas;
        this.vinculo = vinculo;
        this.escopo = escopo;
        this.alunos = alunos;
        this.inscricoes = inscricoes;
        this.sessoes = sessoes;
        this.atualizacoes = atualizacoes;
        this.contratacoes = contratacoes;
        this.cobrancas = cobrancas;
        this.compromissos = compromissos;
        this.pagamentos = pagamentos;
        this.retorno = retorno;
    }

    @Transactional(readOnly = true)
    public SobreResponse de(UUID eu, UUID id) {
        Conversa c = conversas.visivel(eu, id);
        boolean ligada = c.getAlunoId() != null || c.getInscricaoId() != null;
        Vinculo tipo = c.getAlunoId() != null ? Vinculo.ALUNO : ligada ? Vinculo.INTERESSADO : Vinculo.SEM_CADASTRO;
        Aluno aluno = c.getAlunoId() == null || !AcessoAtual.pode("ALUNO_LER") ? null : alunos.findById(c.getAlunoId()).orElse(null);
        SobreInteressado interessado = c.getInscricaoId() == null || !AcessoAtual.pode("INSCRICAO_LER") ? null
                : inscricoes.findById(c.getInscricaoId()).map(i -> new SobreInteressado(i.getNome(), i.getSituacao())).orElse(null);
        boolean meuNumero = c.getDonoId().equals(eu) && AcessoAtual.pode("WHATSAPP_CONVERSAS_RESPONDER");
        return new SobreResponse(tipo, c.getAlunoId(), c.getInscricaoId(), ligada && meuNumero,
                meuNumero && !vinculo.deAluno(c),
                ligada ? List.of() : candidatos(c),
                aluno == null ? null : new SobreAluno(aluno.getNome(), dia(aluno.getCriadoEm())),
                interessado,
                aluno == null ? null : ultimoTreino(aluno.getId()),
                aluno == null ? null : atualizacao(aluno.getId()),
                aluno == null ? null : plano(aluno.getId()),
                aluno == null ? null : compromisso(aluno.getId()),
                aluno == null || !AcessoAtual.pode("ALUNO_SENSIVEL_LER") ? null : new Observacoes(aluno.getObservacoes()));
    }

    /** Os alunos com o telefone da conversa sem cadastro (com dois, ninguém é escolhido sozinho: pergunta). */
    private List<Candidato> candidatos(Conversa c) {
        if (!AcessoAtual.pode("ALUNO_LER")) {
            return List.of();
        }
        Set<UUID> ids = escopo.alcancaveis(vinculo.alunosDoNumero(c.getContatoTelefone()));
        return alunos.findAllById(ids).stream().filter(a -> !a.isAnonimizado())
                .sorted(Comparator.comparing(Aluno::getNome, String.CASE_INSENSITIVE_ORDER))
                .map(a -> new Candidato(a.getId(), a.getNome())).toList();
    }

    private UltimoTreino ultimoTreino(UUID alunoId) {
        if (!retorno.habilitado() || !AcessoAtual.pode("REGISTRO_LER")) {
            return null;
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        return sessoes.doAluno(alunoId, hoje.minusDays(DIAS_DO_ULTIMO_TREINO), hoje).sessoes().stream()
                .filter(s -> s.concluida()).findFirst()
                .map(s -> new UltimoTreino(s.data(), s.sessaoNome(), s.seriesFeitas()))
                .orElse(new UltimoTreino(null, null, null));
    }

    private UltimaAtualizacao atualizacao(UUID alunoId) {
        if (!AcessoAtual.pode("ATUALIZACAO_LER") || !AcessoAtual.pode("ALUNO_SENSIVEL_LER")) {
            return null;
        }
        return atualizacoes.findByAlunoIdOrderByDataAtualizacaoDesc(alunoId).stream().filter(a -> a.getEnviadaEm() != null).findFirst()
                .map(a -> new UltimaAtualizacao(a.getId(), a.getDataAtualizacao(), "ENVIADA".equals(a.getEstado())))
                .orElse(new UltimaAtualizacao(null, null, false));
    }

    private PlanoDoAluno plano(UUID alunoId) {
        if (!pagamentos.habilitado() || !AcessoAtual.pode("FINANCEIRO_LER") || !AcessoAtual.pode("ALUNO_LER")) {
            return null;
        }
        String nome = contratacoes.doAluno(alunoId).stream().filter(x -> x.situacao() == ContratacaoAluno.Situacao.ATIVA)
                .map(ContratacaoResponse::planoNome).findFirst().orElse(null);
        List<CobrancaResponse> abertas = cobrancas.doAluno(alunoId).stream()
                .filter(x -> x.situacao() == CobrancaAluno.Situacao.ABERTA).toList();
        Long atraso = abertas.stream().filter(CobrancaResponse::vencida).map(CobrancaResponse::diasDeAtraso).filter(Objects::nonNull)
                .max(Long::compare).orElse(null);
        LocalDate proximo = abertas.stream().filter(x -> !x.vencida()).map(CobrancaResponse::vencimento)
                .min(Comparator.naturalOrder()).orElse(null);
        return new PlanoDoAluno(nome, proximo, atraso);
    }

    private ProximoCompromisso compromisso(UUID alunoId) {
        if (!AcessoAtual.pode("AGENDA_LER")) {
            return null;
        }
        // Com a trava, a agenda só mostra os compromissos de quem pede.
        UUID travado = AlunosDoEscopo.responsavelTravado();
        return compromissos.proximosDoAluno(TenantContext.get(), alunoId, Instant.now(), EnumSet.of(SituacaoCompromisso.AGENDADO))
                .stream().map(l -> (Compromisso) l[0]).filter(x -> travado == null || travado.equals(x.getResponsavelId()))
                .findFirst().map(x -> new ProximoCompromisso(x.getInicio(), x.getTipo()))
                .orElse(new ProximoCompromisso(null, null));
    }

    private static LocalDate dia(Instant quando) {
        return LocalDate.ofInstant(quando, Fuso.BRASILIA);
    }
}
