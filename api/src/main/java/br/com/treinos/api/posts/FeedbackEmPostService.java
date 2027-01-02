package br.com.treinos.api.posts;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.atualizacoes.Atualizacao;
import br.com.treinos.api.atualizacoes.AtualizacaoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.posts.DocumentoDoPost.Foco;
import br.com.treinos.api.posts.DocumentoDoPost.Fundo;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.DocumentoDoPost.Posicao;
import br.com.treinos.api.posts.DocumentoDoPost.TipoDePagina;
import br.com.treinos.api.security.SessaoDeSuporte;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * O que o aluno escreveu nas atualizações só vai a um post com a autorização dada por ele, que ele pode retirar. A página que
 * nasce desse texto guarda as atualizações de origem ({@code origens}); salvar e baixar conferem cada uma, e a IA não a lê.
 * Texto digitado ou colado à mão não tem origem e não há como reconhecê-lo aqui.
 */
@Service
public class FeedbackEmPostService {

    /** Mudou o texto: suba o número. Quem aceitou o anterior volta a não autorizado até aceitar o novo. */
    static final int VERSAO_DO_TEXTO = 1;
    /** Proposta, a confirmar pelo Gustavo (e a revisão jurídica). */
    static final String TEXTO = "Autorizo a consultoria a usar o que escrevi nas minhas atualizações, inclusive nas que já enviei, "
            + "em posts de divulgação, sem o meu nome e sem a minha foto. O texto pode ser encurtado ou ajustado. Posso retirar "
            + "quando quiser; o que já foi baixado ou publicado não some sozinho.";

    /** {@code autorizadoEm} nulo = não autorizado (nunca, retirado ou o texto mudou). */
    public record Autorizacao(Instant autorizadoEm, int versao, String texto) {
    }

    /** Para a equipe: dá para usar em um post o que esta atualização traz? */
    public record NaAtualizacao(boolean autorizado) {
    }

    private final AlunoRepository alunos;
    private final AtualizacaoRepository atualizacoes;
    private final PoliticaDeAcesso politica;
    private final PostEditorialRepository posts;
    private final Auditoria auditoria;
    private final JsonMapper json;

    public FeedbackEmPostService(AlunoRepository alunos, AtualizacaoRepository atualizacoes, PoliticaDeAcesso politica,
                                 PostEditorialRepository posts, Auditoria auditoria, JsonMapper json) {
        this.alunos = alunos;
        this.atualizacoes = atualizacoes;
        this.politica = politica;
        this.posts = posts;
        this.auditoria = auditoria;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Autorizacao doAluno(UsuarioAutenticado eu) {
        return resposta(alunos.findById(AlunoAppService.alunoDaSessao(eu)).orElseThrow(FeedbackEmPostService::semAluno));
    }

    /** A auditoria sai só quando o estado muda. Autorizar exige o texto atual; retirar, nunca. */
    @Transactional
    public Autorizacao definir(UsuarioAutenticado eu, boolean autorizado, Integer versao) {
        if (autorizado && (versao == null || versao != VERSAO_DO_TEXTO)) {
            throw new ConflictException("Leia o texto atual para autorizar.", "FEEDBACK_EM_POST_TEXTO_DESATUALIZADO");
        }
        Aluno aluno = alunos.buscarParaAlterar(AlunoAppService.alunoDaSessao(eu)).orElseThrow(FeedbackEmPostService::semAluno);
        boolean estava = aceitou(aluno);
        if (autorizado && !estava) {
            aluno.definirFeedbackEmPost(Instant.now().truncatedTo(ChronoUnit.MICROS), VERSAO_DO_TEXTO);
            auditoria.registrarEvento("FEEDBACK_EM_POST_AUTORIZADO", "ALUNO", aluno.getId(),
                    "Autorizou o uso do que escreveu nas atualizações em posts.");
        } else if (!autorizado && aluno.getFeedbackEmPostAutorizadoEm() != null) {
            aluno.definirFeedbackEmPost(null, null);
            auditoria.registrarEvento("FEEDBACK_EM_POST_REVOGADO", "ALUNO", aluno.getId(),
                    "Retirou o uso do que escreveu nas atualizações em posts.");
        }
        return resposta(aluno);
    }

    @Transactional(readOnly = true)
    public NaAtualizacao daAtualizacao(UUID atualizacaoId) {
        Atualizacao a = atualizacao(atualizacaoId);
        return new NaAtualizacao(!suporte() && vale(a));
    }

    /**
     * Antes de salvar ou baixar um post com texto de aluno. Roda na transação de quem chama.
     *
     * @throws AccessDeniedException no suporte ou sem permissão de ler o que o aluno respondeu
     * @throws NaoEncontradoException origem que não é uma atualização desta consultoria
     * @throws ConflictException 409 {@code FEEDBACK_EM_POST_NAO_AUTORIZADO}
     */
    void exigirAutorizado(DocumentoDoPost documento) {
        Set<UUID> origens = origens(documento);
        if (origens.isEmpty()) {
            return;
        }
        if (suporte()) {
            throw new AccessDeniedException("O suporte não usa o texto de alunos em posts.");
        }
        AcessoAtual.exigir("ATUALIZACAO_LER");
        AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        for (UUID id : origens) {
            if (!vale(atualizacao(id))) {
                throw new ConflictException("O aluno não autorizou usar o que escreveu em posts.",
                        "FEEDBACK_EM_POST_NAO_AUTORIZADO");
            }
        }
    }

    /** O post guarda texto de aluno que hoje não vale (retirou, saiu ou a atualização sumiu). */
    boolean semAutorizacao(DocumentoDoPost documento) {
        return !origens(documento).stream().allMatch(id -> atualizacoes.findById(id).filter(this::vale).isPresent());
    }

    /**
     * Anonimização: as páginas com texto do aluno saem dos posts, inclusive da cópia guardada para desfazer a escrita da IA.
     * O post nunca fica sem página.
     */
    @Transactional
    public void esquecer(Set<UUID> doAluno) {
        if (doAluno.isEmpty()) {
            return;
        }
        for (UUID id : posts.ids()) {
            PostEditorial post = posts.buscarParaAlterar(id).orElse(null);
            if (post == null) {
                continue;
            }
            DocumentoDoPost d = json.readValue(post.getDocumento(), DocumentoDoPost.class);
            if (!Collections.disjoint(origens(d), doAluno)) {
                post.trocarDocumento(json.writeValueAsString(new DocumentoDoPost(d.estilo(), d.formato(), d.fonte(), d.cores(),
                        d.comMarca(), d.tamanhoDaMarca(), d.autor(), d.hashtags(), semEles(d.paginas(), doAluno))));
            }
            if (post.getGeracao() == null) {
                continue;
            }
            EstadoDaGeracao e = json.readValue(post.getGeracao(), EstadoDaGeracao.class);
            if (e.anterior() != null && e.anterior().paginas().stream().anyMatch(p -> !Collections.disjoint(p.origens(), doAluno))) {
                post.andamento(post.situacaoGravada(),
                        json.writeValueAsString(e.comPaginasAnteriores(semEles(e.anterior().paginas(), doAluno))));
            }
        }
    }

    private static List<Pagina> semEles(List<Pagina> paginas, Set<UUID> doAluno) {
        List<Pagina> restantes = paginas.stream().filter(p -> Collections.disjoint(p.origens(), doAluno)).toList();
        return restantes.isEmpty() ? List.of(new Pagina(TipoDePagina.TEXTO, "", "", List.of(), List.of(), "", Fundo.LISO, null,
                Foco.CENTRO, Posicao.MEIO, List.of())) : restantes;
    }

    private static Set<UUID> origens(DocumentoDoPost d) {
        return d.paginas().stream().flatMap(p -> p.origens().stream()).collect(Collectors.toSet());
    }

    private Atualizacao atualizacao(UUID id) {
        return atualizacoes.findById(id).orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada."));
    }

    /** Vale agora: atualização enviada, e aluno que autorizou o texto atual e ainda consegue entrar no app para retirar. */
    private boolean vale(Atualizacao a) {
        return a.getEnviadaEm() != null && alunos.findById(a.getAlunoId())
                .filter(x -> aceitou(x) && x.isAtivo() && !x.isAnonimizado() && x.getAcessoDesativadoEm() == null
                        && !politica.encerrado(x.getConsultoriaId(), x.getId()))
                .isPresent();
    }

    private static boolean aceitou(Aluno a) {
        return a.getFeedbackEmPostAutorizadoEm() != null && Integer.valueOf(VERSAO_DO_TEXTO).equals(a.getFeedbackEmPostVersao());
    }

    private static Autorizacao resposta(Aluno a) {
        return new Autorizacao(aceitou(a) ? a.getFeedbackEmPostAutorizadoEm() : null, VERSAO_DO_TEXTO, TEXTO);
    }

    private static boolean suporte() {
        return SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals(SessaoDeSuporte.AUTORIDADE));
    }

    private static NaoEncontradoException semAluno() {
        return new NaoEncontradoException("Aluno não encontrado.");
    }
}
