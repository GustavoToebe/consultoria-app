package br.com.treinos.api.posts;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.atualizacoes.Atualizacao;
import br.com.treinos.api.atualizacoes.AtualizacaoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.comunidade.RegrasDoPerfil;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.posts.DocumentoDoPost.Foco;
import br.com.treinos.api.posts.DocumentoDoPost.Fundo;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.posts.DocumentoDoPost.Posicao;
import br.com.treinos.api.posts.DocumentoDoPost.TipoDePagina;
import br.com.treinos.api.security.SessaoDeSuporte;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * O que o aluno escreveu nas atualizações só vai a um post com a autorização dada por ele, que ele pode retirar, e retirar
 * apaga o texto dele dos posts salvos. A página que
 * nasce desse texto guarda as atualizações de origem ({@code origens}); salvar e baixar conferem cada uma, e a IA não a lê.
 * Texto digitado ou colado à mão não tem origem e não há como reconhecê-lo aqui.
 */
@Service
public class FeedbackEmPostService {

    /** Mudou o texto: suba o número. Quem aceitou o anterior volta a não autorizado até aceitar o novo. */
    static final int VERSAO_DO_TEXTO = 1;
    /** Aprovado pelo Gustavo: mudar uma palavra é texto novo. */
    static final String TEXTO = "Autorizo a consultoria a usar trechos do que escrevi nas minhas atualizações, inclusive nas que "
            + "já enviei, em posts de divulgação, sem o meu nome e sem a minha foto. O trecho pode ser encurtado, sem mudar o sentido. "
            + "Autorizar é opcional e não muda nada no meu acompanhamento. Posso retirar quando quiser; o que já foi baixado ou "
            + "publicado não some sozinho.";

    /** Cópia menor que isto fora dos balões é frase comum da equipe, e fica. */
    private static final int TRECHO_MINIMO = 15;
    private static final int PEDACO_MINIMO = 5;
    private static final String TITULO_NEUTRO = "Novo post";

    /**
     * {@code autorizadoEm} nulo = não autorizado (nunca, retirado ou o texto mudou). {@code podeAutorizar} falso: menor de 18 ou
     * sem data de nascimento; o que já estava ligado continua à vista para retirar, mas não vale.
     */
    public record Autorizacao(Instant autorizadoEm, int versao, String texto, boolean podeAutorizar) {
    }

    /** Para a equipe: dá para usar em um post o que esta atualização traz? */
    public record NaAtualizacao(boolean autorizado) {
    }

    private final AlunoRepository alunos;
    private final AtualizacaoRepository atualizacoes;
    private final PoliticaDeAcesso politica;
    private final AlunosDoEscopo escopo;
    private final PostEditorialRepository posts;
    private final Auditoria auditoria;
    private final JsonMapper json;
    private final ConsultoriaRepository consultorias;

    public FeedbackEmPostService(AlunoRepository alunos, AtualizacaoRepository atualizacoes, PoliticaDeAcesso politica,
                                 PostEditorialRepository posts, Auditoria auditoria, JsonMapper json, AlunosDoEscopo escopo,
                                 ConsultoriaRepository consultorias) {
        this.consultorias = consultorias;
        this.escopo = escopo;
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

    /** A auditoria sai só quando o estado muda. Autorizar exige o texto atual e 18 anos, como as fotos na página; retirar, nunca. */
    @Transactional
    public Autorizacao definir(UsuarioAutenticado eu, boolean autorizado, Integer versao) {
        if (autorizado && (versao == null || versao != VERSAO_DO_TEXTO)) {
            throw new ConflictException("Leia o texto atual para autorizar.", "FEEDBACK_EM_POST_TEXTO_DESATUALIZADO");
        }
        // Consultoria antes do aluno e dos posts, na ordem da anonimização: segura quem cria e salva enquanto o texto sai.
        Exigir.existe(consultorias.travar(TenantContext.get()), () -> new NaoEncontradoException("Consultoria não encontrada."));
        Aluno aluno = alunos.buscarParaAlterar(AlunoAppService.alunoDaSessao(eu)).orElseThrow(FeedbackEmPostService::semAluno);
        if (autorizado && !maiorDeIdade(aluno)) {
            throw new ConflictException("Só quem tem 18 anos ou mais, com a data de nascimento no cadastro, pode autorizar.",
                    "FEEDBACK_EM_POST_SO_MAIOR_DE_IDADE");
        }
        boolean estava = aceitou(aluno);
        if (autorizado && !estava) {
            // Sobra de uma retirada antiga não volta com o aceite novo.
            if (aluno.getFeedbackEmPostAutorizadoEm() == null) {
                apagarDosPosts(aluno.getId());
            }
            aluno.definirFeedbackEmPost(Instant.now().truncatedTo(ChronoUnit.MICROS), VERSAO_DO_TEXTO);
            auditoria.registrarEvento("FEEDBACK_EM_POST_AUTORIZADO", "ALUNO", aluno.getId(),
                    "Autorizou o uso do que escreveu nas atualizações em posts.");
        } else if (!autorizado && aluno.getFeedbackEmPostAutorizadoEm() != null) {
            aluno.definirFeedbackEmPost(null, null);
            auditoria.registrarEvento("FEEDBACK_EM_POST_REVOGADO", "ALUNO", aluno.getId(),
                    "Retirou o uso do que escreveu nas atualizações em posts.");
            apagarDosPosts(aluno.getId());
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
     * @throws NaoEncontradoException origem que não é uma atualização desta consultoria, ou de aluno fora do perfil travado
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
            Atualizacao a = atualizacao(id);
            // Antes do 409: quem não alcança o aluno não fica sabendo se ele autorizou.
            if (!alcanca(a)) {
                throw semAtualizacao();
            }
            if (!vale(a)) {
                throw new ConflictException("O aluno não autorizou usar o que escreveu em posts.",
                        "FEEDBACK_EM_POST_NAO_AUTORIZADO");
            }
        }
    }

    /**
     * O post como quem pede pode vê-lo: as páginas com texto de aluno que ele não lê (suporte, sem permissão ou aluno fora do
     * perfil travado) saem sem o texto. As {@code origens} ficam, e salvar de volta cai na recusa de {@link #exigirAutorizado}.
     */
    DocumentoDoPost visivel(DocumentoDoPost d) {
        return d.comPaginas(d.paginas().stream().map(p -> podeLer(p) && !retirada(p) ? p : new Pagina(p.tipo(), "", "", List.of(),
                List.of(), "", p.fundo(), p.imagemId(), p.foco(), p.posicao(), p.origens(), List.of())).toList());
    }

    /** Origem de quem não tem a autorização ligada: retirou antes de o texto passar a ser apagado. O gravado fica como está. */
    private boolean retirada(Pagina p) {
        return p.origens().stream().anyMatch(id -> atualizacoes.findById(id).flatMap(a -> alunos.findById(a.getAlunoId()))
                .filter(a -> a.getFeedbackEmPostAutorizadoEm() == null).isPresent());
    }

    /** Antes de escrever por cima de um post salvo: quem não vê o texto não o apaga. */
    void exigirLeitura(DocumentoDoPost salvo) {
        if (!escondidas(salvo).isEmpty()) {
            throw new AccessDeniedException("Este post tem texto de aluno que você não pode ler.");
        }
    }

    /** Índices das páginas que {@link #visivel} devolve sem o texto: em branco, elas não se distinguem da que a pessoa esvaziou. */
    List<Integer> escondidas(DocumentoDoPost d) {
        return IntStream.range(0, d.paginas().size()).filter(i -> !podeLer(d.paginas().get(i))).boxed().toList();
    }

    private boolean podeLer(Pagina p) {
        if (p.origens().isEmpty()) {
            return true;
        }
        if (suporte() || !AcessoAtual.pode("ATUALIZACAO_LER") || !AcessoAtual.pode("ALUNO_SENSIVEL_LER")) {
            return false;
        }
        // Com o perfil travado, origem que sumiu também esconde: não há como saber de quem era.
        return !AlunosDoEscopo.ativo()
                || p.origens().stream().allMatch(id -> atualizacoes.findById(id).filter(this::alcanca).isPresent());
    }

    private boolean alcanca(Atualizacao a) {
        return escopo.alcancaTodos(List.of(a.getAlunoId()));
    }

    /**
     * Origem que o post ainda não tinha só entra com quem salva confirmando o trecho. {@code antes} são as páginas salvas.
     *
     * @throws ValidacaoException 422 {@code FEEDBACK_EM_POST_SEM_CONFIRMACAO}
     */
    void exigirConferencia(DocumentoDoPost novo, Set<UUID> antes, Boolean conferido) {
        if (Boolean.TRUE.equals(conferido) || antes.containsAll(origens(novo))) {
            return;
        }
        String mensagem = "Confirme que o trecho não fala de saúde, medicação ou exame, nem identifica o aluno.";
        throw new ValidacaoException(mensagem, "FEEDBACK_EM_POST_SEM_CONFIRMACAO",
                List.of(new ApiError.FieldError("trechoConferido", mensagem)));
    }

    /** O post guarda texto de aluno que hoje não vale (retirou, saiu ou a atualização sumiu). */
    boolean semAutorizacao(DocumentoDoPost documento) {
        return !origens(documento).stream().allMatch(id -> atualizacoes.findById(id).filter(this::vale).isPresent());
    }

    private void apagarDosPosts(UUID alunoId) {
        tirar(atualizacoes.findByAlunoIdOrderByDataAtualizacaoDesc(alunoId).stream().map(Atualizacao::getId)
                .collect(Collectors.toSet()), true);
    }

    /** Anonimização: cada página com texto do aluno sai inteira, e as cópias dele junto. */
    @Transactional
    public void esquecer(Set<UUID> doAluno) {
        tirar(doAluno, false);
    }

    /**
     * O texto do aluno sai de cada página, que fica no mesmo lugar (a IA refaz página pelo índice), e do que o repete: nome do
     * post, legenda e outras páginas, também na cópia guardada para desfazer a escrita da IA. Só trava os posts que têm a
     * origem: quem chama já tem a consultoria, que segura quem cria e salva. {@code soOsBaloes}: na retirada, o texto dos
     * outros alunos fica quando se sabe qual é.
     */
    private void tirar(Set<UUID> doAluno, boolean soOsBaloes) {
        if (doAluno.isEmpty()) {
            return;
        }
        List<String> procurados = doAluno.stream().map(UUID::toString).toList();
        for (Object[] guardado : posts.conteudos()) {
            String texto = guardado[1] + " " + guardado[2];
            if (procurados.stream().noneMatch(texto::contains)) {
                continue;
            }
            PostEditorial post = posts.buscarParaAlterar((UUID) guardado[0]).orElse(null);
            if (post == null) {
                continue;
            }
            DocumentoDoPost d = json.readValue(post.getDocumento(), DocumentoDoPost.class);
            EstadoDaGeracao e = post.getGeracao() == null ? null : json.readValue(post.getGeracao(), EstadoDaGeracao.class);
            EstadoDaGeracao.Anterior anterior = e == null ? null : e.anterior();
            List<Pagina> antes = anterior == null ? List.of() : anterior.paginas();
            List<Pagina> paginas = semEles(d.paginas(), doAluno, soOsBaloes);
            List<Pagina> anteriores = semEles(antes, doAluno, soOsBaloes);
            Set<String> sairam = new HashSet<>();
            lembrarOQueSaiu(sairam, d.paginas(), paginas, doAluno);
            lembrarOQueSaiu(sairam, antes, anteriores, doAluno);

            paginas = semCopias(d.paginas(), paginas, sairam, doAluno);
            String titulo = repete(post.getTitulo(), sairam) ? TITULO_NEUTRO : post.getTitulo();
            String legenda = repete(post.getLegenda(), sairam) ? null : post.getLegenda();
            if (!paginas.equals(d.paginas()) || !titulo.equals(post.getTitulo()) || !Objects.equals(legenda, post.getLegenda())) {
                post.semTextoDeAluno(titulo, legenda, json.writeValueAsString(d.comPaginas(paginas)));
            }
            if (anterior == null) {
                continue;
            }
            anteriores = semCopias(antes, anteriores, sairam, doAluno);
            String legendaAnterior = repete(anterior.legenda(), sairam) ? null : anterior.legenda();
            if (!anteriores.equals(antes) || !Objects.equals(legendaAnterior, anterior.legenda())) {
                post.andamento(post.situacaoGravada(), json.writeValueAsString(e.comAnterior(anteriores, legendaAnterior)));
            }
        }
    }

    private static List<Pagina> semEles(List<Pagina> paginas, Set<UUID> doAluno, boolean soOsBaloes) {
        return paginas.stream().map(p -> Collections.disjoint(p.origens(), doAluno) ? p
                : soOsBaloes ? semOTexto(p, doAluno) : emBranco()).toList();
    }

    private static Pagina emBranco() {
        return new Pagina(TipoDePagina.TEXTO, "", "", List.of(), List.of(), "", Fundo.LISO, null, Foco.CENTRO, Posicao.MEIO,
                List.of(), List.of());
    }

    static void lembrarOQueSaiu(Set<String> sairam, List<Pagina> antes, List<Pagina> depois, Set<UUID> doAluno) {
        for (int i = 0; i < antes.size(); i++) {
            Set<String> ficou = ValidacaoDoPost.provas(depois.get(i)).filter(Objects::nonNull).map(FeedbackEmPostService::semEnfeite)
                    .collect(Collectors.toSet());
            // O balão de outro aluno ou da equipe não vira "cópia" quando a página sai inteira.
            List<UUID> donos = antes.get(i).origensDosItens();
            if (donos.size() == antes.get(i).itens().size()) {
                boolean temDele = donos.stream().anyMatch(d -> d != null && doAluno.contains(d));
                for (int j = 0; j < donos.size(); j++) {
                    if ((donos.get(j) == null) ? temDele : !doAluno.contains(donos.get(j))) {
                        ficou.add(semEnfeite(antes.get(i).itens().get(j)));
                    }
                }
            }
            ValidacaoDoPost.provas(antes.get(i)).filter(Objects::nonNull).map(FeedbackEmPostService::semEnfeite)
                    .filter(t -> t.length() >= TRECHO_MINIMO && !ficou.contains(t)).forEach(sairam::add);
        }
    }

    /** Sem diferença de caixa nem de espaços. */
    private static String semEnfeite(String texto) {
        return texto.toLowerCase(Locale.ROOT).replaceAll("[\\s\\p{Z}]+", " ").strip();
    }

    private static boolean repete(String campo, Set<String> sairam) {
        return campo != null && sairam.stream().anyMatch(semEnfeite(campo)::contains);
    }

    /** O título costuma ser um pedaço da frase: vale também "está contido", com mínimo menor na página de onde o balão saiu. */
    static String tituloSemCopia(String titulo, Set<String> sairam, boolean deOndeSaiu) {
        String limpo = semEnfeite(titulo);
        boolean copia = repete(titulo, sairam) || (limpo.length() >= (deOndeSaiu ? PEDACO_MINIMO : TRECHO_MINIMO) && sairam.stream().anyMatch(t -> t.contains(limpo)));
        return copia ? "" : titulo;
    }

    private static String semCopia(String texto, Set<String> sairam) {
        return repete(texto, sairam) ? "" : texto;
    }

    /** O balão marcado como de outro aluno é o que ele escreveu, e fica. */
    private static List<Pagina> semCopias(List<Pagina> originais, List<Pagina> paginas, Set<String> sairam, Set<UUID> doAluno) {
        if (sairam.isEmpty()) {
            return paginas;
        }
        return IntStream.range(0, paginas.size()).mapToObj(n -> {
            Pagina p = paginas.get(n);
            List<UUID> donos = p.origensDosItens();
            boolean marcada = donos.size() == p.itens().size();
            List<Integer> ficam = IntStream.range(0, p.itens().size()).filter(i -> (marcada && donos.get(i) != null
                    && !doAluno.contains(donos.get(i))) || !repete(p.itens().get(i), sairam)).boxed().toList();
            return new Pagina(p.tipo(), tituloSemCopia(p.titulo(), sairam, !Collections.disjoint(originais.get(n).origens(), doAluno)),
                    semCopia(p.texto(), sairam),
                    ficam.stream().map(p.itens()::get).toList(),
                    p.colunas().stream().map(c -> new DocumentoDoPost.Coluna(semCopia(c.titulo(), sairam),
                            c.itens().stream().filter(t -> !repete(t, sairam)).toList())).toList(),
                    semCopia(p.textoAlternativo(), sairam), p.fundo(), p.imagemId(), p.foco(), p.posicao(), p.origens(),
                    marcada ? ficam.stream().map(donos::get).toList() : donos);
        }).toList();
    }

    /**
     * Na página Feedbacks em que se sabe de quem é cada balão, ficam os dos outros. Se nenhum balão é marcado como dele (o
     * texto pode ter sido mudado de lugar), saem também os sem dono e o título. Sem saber os donos, com texto fora dos balões
     * ou com o tipo trocado, a página inteira vira uma em branco.
     */
    private static Pagina semOTexto(Pagina p, Set<UUID> doAluno) {
        List<UUID> donos = p.origensDosItens();
        if (p.tipo() == TipoDePagina.FEEDBACKS && donos.size() == p.itens().size() && p.texto().isEmpty()
                && p.textoAlternativo().isEmpty() && p.colunas().isEmpty()) {
            boolean marcados = p.origens().stream().filter(doAluno::contains).allMatch(donos::contains);
            List<Integer> ficam = IntStream.range(0, donos.size())
                    .filter(i -> donos.get(i) == null ? marcados : !doAluno.contains(donos.get(i))).boxed().toList();
            if (!ficam.isEmpty()) {
                // O título igual a um balão que sai é o texto dele copiado.
                boolean titulo = marcados && IntStream.range(0, donos.size())
                        .noneMatch(i -> !ficam.contains(i) && p.itens().get(i).equals(p.titulo()));
                return new Pagina(p.tipo(), titulo ? p.titulo() : "", "", ficam.stream().map(p.itens()::get).toList(), List.of(), "",
                        p.fundo(), p.imagemId(), p.foco(), p.posicao(),
                        p.origens().stream().filter(o -> !doAluno.contains(o)).toList(), ficam.stream().map(donos::get).toList());
            }
        }
        return emBranco();
    }

    static Set<UUID> origens(DocumentoDoPost d) {
        return d.paginas().stream().flatMap(p -> p.origens().stream()).collect(Collectors.toSet());
    }

    private Atualizacao atualizacao(UUID id) {
        return atualizacoes.findById(id).orElseThrow(FeedbackEmPostService::semAtualizacao);
    }

    private static NaoEncontradoException semAtualizacao() {
        return new NaoEncontradoException("Atualização não encontrada.");
    }

    /** Vale agora: atualização enviada, e aluno maior de idade que autorizou o texto atual e ainda entra no app para retirar. */
    private boolean vale(Atualizacao a) {
        return a.getEnviadaEm() != null && alunos.findById(a.getAlunoId())
                .filter(x -> aceitou(x) && maiorDeIdade(x) && x.isAtivo() && !x.isAnonimizado() && x.getAcessoDesativadoEm() == null
                        && !politica.encerrado(x.getConsultoriaId(), x.getId()))
                .isPresent();
    }

    private static boolean aceitou(Aluno a) {
        return a.getFeedbackEmPostAutorizadoEm() != null && Integer.valueOf(VERSAO_DO_TEXTO).equals(a.getFeedbackEmPostVersao());
    }

    private static boolean maiorDeIdade(Aluno a) {
        return RegrasDoPerfil.maiorDeIdade(a.getDataNascimento(), FaixaDeData.hoje());
    }

    private static Autorizacao resposta(Aluno a) {
        return new Autorizacao(aceitou(a) ? a.getFeedbackEmPostAutorizadoEm() : null, VERSAO_DO_TEXTO, TEXTO, maiorDeIdade(a));
    }

    private static boolean suporte() {
        return SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals(SessaoDeSuporte.AUTORIDADE));
    }

    private static NaoEncontradoException semAluno() {
        return new NaoEncontradoException("Aluno não encontrado.");
    }
}
