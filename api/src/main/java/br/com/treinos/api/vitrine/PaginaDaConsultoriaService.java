package br.com.treinos.api.vitrine;

import br.com.plataforma.comum.web.ApiError.FieldError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.MotivoDoAcessoDesativado;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.comunidade.RegrasDoPerfil;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.MarcaPublica;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.consultoria.RedesSociais;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.fotos.ComparacaoDeFotosService;
import br.com.treinos.api.fotos.FotoException;
import br.com.treinos.api.inscricoes.InscricaoService;
import br.com.treinos.api.pagamentos.PagamentosProperties;
import br.com.treinos.api.posts.GeracaoDePostService;
import br.com.treinos.api.profissionais.PerfilProfissionalService;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AlunoAutorizado;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacaoDaEquipe;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacaoEscolhida;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacaoPublica;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacoesDaEquipeResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacoesResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.CartaoDaConsultoria;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ConsultoriaRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ConsultoriaResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ConsultoriasResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.Nota;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.PaginaDaConsultoria;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ResultadoDaEquipe;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ResultadoPublico;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ResultadoRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ResumoDasNotas;
import br.com.treinos.api.vitrine.VitrineDtos.MarcaDaLoja;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.Formatos;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * Página pública da consultoria: o que a equipe configura e o que o visitante vê. Tudo roda na consultoria da sessão ({@code @TenantId});
 * nas rotas públicas quem chama já a descobriu pelo código, com a página publicada. A equipe escolhe o que aparece e a ordem: nota e
 * texto de avaliação são só do aluno. Nada daqui vai a log e a auditoria leva resumo fixo, sem nome nem texto.
 */
@Service
public class PaginaDaConsultoriaService {

    static final List<String> SECOES = List.of("RESULTADOS", "AVALIACOES", "EQUIPE");
    static final int AVALIACOES_NA_PAGINA = 6;
    static final int AVALIACOES_POR_PAGINA = 20;
    /** Teto técnico: a página leva todos os resultados de uma vez. shortcut: paginar se alguém precisar de mais. */
    static final int RESULTADOS_MAXIMO = 30;
    static final int CAPAS_POR_DIA = 100;
    private static final int ANO_MINIMO = 1950;

    private final VitrinePaginaService loja;
    private final VitrinePaginaRepository paginas;
    private final VitrineCapaRepository capas;
    private final AvaliacaoDaConsultoriaRepository avaliacoes;
    private final VitrineResultadoRepository resultados;
    private final ConsultoriaRepository consultorias;
    private final AlunoRepository alunos;
    private final AlunosDoEscopo escopo;
    private final MarcaService marcas;
    private final PerfilProfissionalService perfis;
    private final InscricaoService inscricoes;
    private final ComparacaoDeFotosService comparacao;
    private final LimiteTentativas limite;
    private final Auditoria auditoria;
    private final JsonMapper json;
    private final VitrinePublicaRepositorio busca;
    private final PagamentosProperties pagamentos;
    private final TransactionTemplate leitura;
    private final TransactionTemplate gravacao;

    public PaginaDaConsultoriaService(VitrinePaginaService loja, VitrinePaginaRepository paginas, VitrineCapaRepository capas,
                                      AvaliacaoDaConsultoriaRepository avaliacoes, VitrineResultadoRepository resultados,
                                      ConsultoriaRepository consultorias, AlunoRepository alunos, AlunosDoEscopo escopo,
                                      MarcaService marcas, PerfilProfissionalService perfis, InscricaoService inscricoes,
                                      ComparacaoDeFotosService comparacao, LimiteTentativas limite, Auditoria auditoria, JsonMapper json,
                                      VitrinePublicaRepositorio busca, PagamentosProperties pagamentos,
                                      PlatformTransactionManager transacoes) {
        this.busca = busca;
        this.pagamentos = pagamentos;
        this.loja = loja;
        this.paginas = paginas;
        this.capas = capas;
        this.avaliacoes = avaliacoes;
        this.resultados = resultados;
        this.consultorias = consultorias;
        this.alunos = alunos;
        this.escopo = escopo;
        this.marcas = marcas;
        this.perfis = perfis;
        this.inscricoes = inscricoes;
        this.comparacao = comparacao;
        this.limite = limite;
        this.auditoria = auditoria;
        this.json = json;
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setReadOnly(true);
        this.gravacao = new TransactionTemplate(transacoes);
    }

    // ---- Antes de haver consultoria: a lista atravessa todas e o código descobre a da página ----

    public ConsultoriasResponse buscar(boolean online, boolean presencial, String uf, String cidade, String especialidade,
                                       boolean comPreco, Long precoAte, String texto, int pagina, int tamanho) {
        var lida = busca.consultorias(new VitrinePublicaRepositorio.Filtro(online, presencial, Buscas.opcional(uf),
                Buscas.opcional(cidade), Buscas.opcional(especialidade), comPreco, precoAte == null || precoAte < 1 ? null : precoAte,
                Buscas.opcional(texto)), pagamentos.habilitado(), pagina, tamanho);
        return new ConsultoriasResponse(lida.consultorias().stream().map(PaginaDaConsultoriaService::cartao).toList(), lida.total(),
                pagina, tamanho);
    }

    private static CartaoDaConsultoria cartao(VitrinePublicaRepositorio.ConsultoriaDoBanco c) {
        return new CartaoDaConsultoria(c.codigo(), new MarcaDaLoja(c.nome(), c.corPrimaria(), c.fonteTitulo(), c.temaPadrao(),
                MarcaPublica.logoUrl(c.consultoriaId(), c.logoTipo(), c.logoVersao())), c.atendeOnline(), c.atendePresencial(),
                c.cidade(), c.uf(), c.especialidades(),
                c.media() == null ? null : new Nota(Math.round(c.media() * 10) / 10.0, c.notas()),
                c.alunos() == null ? null : arredondar(c.alunos()), c.capaAtualizadaEm() != null, c.capaAtualizadaEm());
    }

    /** Código fora do ar dá o mesmo 404. Sem transação aqui: a leitura abre a dela já dentro da consultoria. */
    public <T> T naConsultoria(String codigo, Supplier<T> leituraDaPagina) {
        UUID consultoriaId = busca.consultoriaPublicada(codigo).orElseThrow(VitrinePublicaService::paginaNaoEncontrada);
        return TenantContext.executarComo(consultoriaId, leituraDaPagina);
    }

    // ---- Público (dentro da consultoria) ----

    @Transactional(readOnly = true)
    public PaginaDaConsultoria publica() {
        VitrinePagina p = publicada();
        UUID id = TenantContext.get();
        Consultoria c = consultoria();
        MarcaPublica m = marcas.marca(id);
        List<String> secoes = secoes(p);
        Instant capa = capas.atualizadaEm().orElse(null);
        boolean textos = secoes.contains("AVALIACOES");
        List<ResultadoPublico> fotos = !secoes.contains("RESULTADOS") ? List.of()
                : resultados.visiveis(VitrineResultadoRepository.adultos()).stream().map(r -> new ResultadoPublico(r.id(), r.intervaloDias())).toList();
        Long alunosAtivos = p.isMostrarAlunos() ? arredondar(alunos.countByAtivoTrueAndAnonimizadoEmIsNull()) : null;
        return new PaginaDaConsultoria(p.getCodigoPublico(),
                new MarcaDaLoja(m.nome(), m.corPrimaria(), m.fonteTitulo(), m.temaPadrao(), m.logoUrl()), p.getApresentacao(),
                p.getEspecialidades(), p.isAtendeOnline(), p.isAtendePresencial(), p.getCidade(), p.getUf(), p.getAtendeDesde(),
                alunosAtivos, p.isMostrarPreco() ? inscricoes.menorPrecoMensal() : null, instagram(c), c.getWhatsapp() != null,
                capa != null, capa, secoes, notas(), textos ? textos(0, AVALIACOES_NA_PAGINA) : List.of(),
                textos ? avaliacoes.quantasAMostra() : 0, fotos, secoes.contains("EQUIPE") ? perfis.equipeDaPagina() : List.of(),
                PerfilProfissionalService.consentimento(m.nome()));
    }

    @Transactional(readOnly = true)
    public AvaliacoesResponse avaliacoesPublicas(int pagina) {
        boolean mostra = secoes(publicada()).contains("AVALIACOES");
        return new AvaliacoesResponse(mostra ? textos(pagina, AVALIACOES_POR_PAGINA) : List.of(),
                mostra ? avaliacoes.quantasAMostra() : 0, pagina, AVALIACOES_POR_PAGINA);
    }

    @Transactional(readOnly = true)
    public byte[] capaPublica() {
        publicada();
        return capas.daConsultoria().map(VitrineCapa::getJpeg).orElseThrow(PaginaDaConsultoriaService::semFoto);
    }

    @Transactional(readOnly = true)
    public byte[] resultadoPublico(UUID id) {
        if (!secoes(publicada()).contains("RESULTADOS")) {
            throw semFoto();
        }
        return resultados.jpegVisivel(id, VitrineResultadoRepository.adultos()).orElseThrow(PaginaDaConsultoriaService::semFoto);
    }

    /** O WhatsApp só sai pela rota de interesse, depois do consentimento. */
    record Contato(String whatsapp, String consentimento) {
    }

    @Transactional(readOnly = true)
    Contato contato() {
        publicada();
        return new Contato(consultoria().getWhatsapp(), PerfilProfissionalService.consentimento(marcas.marca(TenantContext.get()).nome()));
    }

    static Long arredondar(long quantos) {
        return quantos == 0 ? null : quantos < 10 ? quantos : quantos / 10 * 10;
    }

    static ResumoDasNotas resumo(List<AvaliacaoDaConsultoriaRepository.PorNota> linhas) {
        Map<Integer, Long> porNota = linhas.stream().collect(Collectors.toMap(AvaliacaoDaConsultoriaRepository.PorNota::nota,
                AvaliacaoDaConsultoriaRepository.PorNota::quantas));
        long total = porNota.values().stream().mapToLong(Long::longValue).sum();
        if (total == 0) {
            return null;
        }
        double soma = porNota.entrySet().stream().mapToDouble(e -> (double) e.getKey() * e.getValue()).sum();
        return new ResumoDasNotas(Math.round(soma / total * 10) / 10.0, total,
                IntStream.iterate(5, n -> n >= 1, n -> n - 1).mapToObj(n -> porNota.getOrDefault(n, 0L)).toList());
    }

    private ResumoDasNotas notas() {
        return resumo(avaliacoes.porNota());
    }

    private List<AvaliacaoPublica> textos(int pagina, int tamanho) {
        return avaliacoes.aMostra(PageRequest.of(pagina, tamanho)).stream().map(a -> new AvaliacaoPublica(a.nota(), a.texto(),
                NomeNaPagina.de(a.nomeDoAluno(), a.comoAparece()), NomeNaPagina.iniciais(a.nomeDoAluno(), a.comoAparece()),
                a.comoAparece() == AvaliacaoDaConsultoria.Exibicao.ANONIMO ? null
                        : Math.toIntExact(ChronoUnit.MONTHS.between(a.alunoDesde().atZone(Fuso.BRASILIA).toLocalDate(),
                        FaixaDeData.hoje())))).toList();
    }

    private static String instagram(Consultoria c) {
        try {
            return RedesSociais.link(RedesSociais.Rede.INSTAGRAM, c.redesSociais().get(RedesSociais.Rede.INSTAGRAM));
        } catch (RuntimeException formatoAntigo) {
            return null;
        }
    }

    // ---- Equipe ----

    @Transactional(readOnly = true)
    public ConsultoriaResponse ler() {
        return resposta(paginas.daConsultoria().orElse(null));
    }

    @Transactional
    public ConsultoriaResponse salvar(ConsultoriaRequest r) {
        VitrinePagina.Dados dados = validar(r);
        VitrinePagina p = loja.obterParaAlterar(r.versao());
        // Ligar o preço publica dado comercial: pede a permissão de quem o vê.
        if (dados.mostrarPreco() && !p.isMostrarPreco()) {
            AcessoAtual.exigir("FINANCEIRO_LER");
        }
        p.alterarConsultoria(dados);
        if (p.isConsultoriaPublicada()) {
            exigirPublicavel(p);
        }
        paginas.saveAndFlush(p);
        auditoria.registrarEvento("VITRINE_CONSULTORIA_SALVA", "VITRINE_PAGINA", null, "Salvou a página da consultoria.");
        return resposta(p);
    }

    /** Publicar exige o mínimo para aparecer na busca; retirar vale sempre, na hora. Repetir não grava nem audita. */
    @Transactional
    public ConsultoriaResponse publicar(Boolean publicada) {
        if (publicada == null) {
            throw invalido("publicada", "Informe se a página fica no ar.");
        }
        consultorias.travar(TenantContext.get());
        VitrinePagina p = paginas.daConsultoria().orElse(null);
        if (p == null && publicada) {
            throw invalido("publicada", "Salve a página antes de publicar.");
        }
        if (p != null && p.isConsultoriaPublicada() != publicada) {
            if (publicada) {
                exigirPublicavel(p);
            }
            p.publicarConsultoria(publicada);
            paginas.saveAndFlush(p);
            auditoria.registrarEvento(publicada ? "VITRINE_CONSULTORIA_PUBLICADA" : "VITRINE_CONSULTORIA_RETIRADA", "VITRINE_PAGINA", null,
                    publicada ? "Publicou a página da consultoria." : "Tirou a página da consultoria do ar.");
        }
        return resposta(p);
    }

    @Transactional(readOnly = true)
    public byte[] capaDaEquipe() {
        return capas.daConsultoria().map(VitrineCapa::getJpeg).orElseThrow(PaginaDaConsultoriaService::semFoto);
    }

    @Transactional
    public ConsultoriaResponse gravarCapa(byte[] recebido) {
        consultorias.travar(TenantContext.get());
        byte[] jpeg = FotosDaVitrineService.limpar(recebido);
        if (!limite.fotoDaVitrineCabe(Objects.requireNonNull(TenantContext.get()), CAPAS_POR_DIA)) {
            throw FotoException.limiteDoDia();
        }
        VitrineCapa capa = capas.daConsultoria().orElseGet(VitrineCapa::nova);
        capa.trocar(jpeg, Instant.now());
        capas.saveAndFlush(capa);
        auditoria.registrarEvento("VITRINE_CAPA_ALTERADA", "VITRINE_PAGINA", null, "Trocou a capa da página da consultoria.");
        return resposta(paginas.daConsultoria().orElse(null));
    }

    @Transactional
    public void removerCapa() {
        consultorias.travar(TenantContext.get());
        capas.daConsultoria().ifPresent(capa -> {
            capas.delete(capa);
            auditoria.registrarEvento("VITRINE_CAPA_REMOVIDA", "VITRINE_PAGINA", null, "Removeu a capa da página da consultoria.");
        });
    }

    /** shortcut: sem paginação (uma linha por aluno que escreveu); paginar quando uma consultoria passar de centenas. */
    @Transactional(readOnly = true)
    public AvaliacoesDaEquipeResponse avaliacoesDaEquipe() {
        return new AvaliacoesDaEquipeResponse(notas(), avaliacoes.daEquipe().stream().map(a -> new AvaliacaoDaEquipe(a.id(), a.nota(),
                a.texto(), NomeNaPagina.de(a.nomeDoAluno(), a.comoAparece()), a.textoEscolhido(), a.atualizadaEm())).toList());
    }

    /**
     * Os textos que aparecem, na ordem; o que ficar de fora sai da página. Não mexe em nota nem em texto. Cada um vem com a data em
     * que foi lido: se o aluno mexeu depois, nada é gravado (texto não lido nunca vai ao ar).
     */
    @Transactional
    public void escolher(List<AvaliacaoEscolhida> lidas) {
        if (lidas == null || lidas.stream().anyMatch(l -> l == null || l.id() == null || l.atualizadaEm() == null)
                || lidas.stream().map(AvaliacaoEscolhida::id).distinct().count() != lidas.size()) {
            throw invalido("avaliacoes", "Informe cada avaliação uma vez, como foi lida.");
        }
        consultorias.travar(TenantContext.get());
        Map<UUID, AvaliacaoDaConsultoria> todas = avaliacoes.comTextoPublicado().stream()
                .collect(Collectors.toMap(AvaliacaoDaConsultoria::getId, Function.identity()));
        for (AvaliacaoEscolhida lida : lidas) {
            AvaliacaoDaConsultoria atual = todas.get(lida.id());
            if (atual == null) {
                throw new NaoEncontradoException("Avaliação não encontrada.");
            }
            if (!atual.getAtualizadaEm().equals(lida.atualizadaEm())) {
                throw new ConflictException("Uma avaliação mudou depois que você a leu. Confira de novo.", "AVALIACAO_MUDOU");
            }
        }
        List<UUID> pedidos = lidas.stream().map(AvaliacaoEscolhida::id).toList();
        todas.values().forEach(a -> a.escolher(pedidos.contains(a.getId()) ? pedidos.indexOf(a.getId()) : null));
        auditoria.registrarEvento("VITRINE_AVALIACOES_ESCOLHIDAS", "VITRINE_PAGINA", null,
                "Escolheu as avaliações que aparecem na página.");
    }

    @Transactional(readOnly = true)
    public List<AlunoAutorizado> autorizados() {
        List<AlunoAutorizado> todos = resultados.autorizados(VitrineResultadoRepository.adultos());
        Set<UUID> meus = escopo.alcancaveis(todos.stream().map(AlunoAutorizado::alunoId).toList());
        return todos.stream().filter(a -> meus.contains(a.alunoId())).toList();
    }

    @Transactional(readOnly = true)
    public List<ResultadoDaEquipe> listarResultados() {
        List<VitrineResultadoRepository.Linha> todos = resultados.visiveis(VitrineResultadoRepository.adultos());
        Set<UUID> meus = escopo.alcancaveis(todos.stream().map(VitrineResultadoRepository.Linha::alunoId).toList());
        return todos.stream().filter(r -> meus.contains(r.alunoId()))
                .map(r -> new ResultadoDaEquipe(r.id(), r.alunoId(), r.nomeDoAluno(), r.intervaloDias(), r.comRosto())).toList();
    }

    @Transactional(readOnly = true)
    public byte[] imagemDoResultado(UUID alunoId, UUID id) {
        return resultados.jpegDoAluno(id, alunoId, VitrineResultadoRepository.adultos()).orElseThrow(PaginaDaConsultoriaService::semFoto);
    }

    /** Sem transação no topo: o desenho é demorado. O "sim" do aluno e as fotos são conferidos de novo na hora de gravar. */
    public ResultadoDaEquipe criarResultado(UsuarioAutenticado eu, UUID alunoId, ResultadoRequest r) {
        boolean semRosto = Boolean.TRUE.equals(r.semRosto());
        leitura.executeWithoutResult(s -> exigirAutorizacao(alunos.findById(alunoId), semRosto));
        ComparacaoDeFotosService.AntesEDepois imagem = comparacao.antesEDepois(eu, alunoId, r.fotoIds(), r.ajustes());
        return gravacao.execute(s -> {
            Aluno aluno = exigirAutorizacao(alunos.buscarParaAlterar(alunoId), semRosto);
            comparacao.exigirNoAlcance(alunoId, List.of(imagem.antes(), imagem.depois()));
            if (!RegrasDoPerfil.maiorDeIdade(aluno.getDataNascimento(), imagem.antesEm())) {
                throw invalido("fotoIds", "A foto mais antiga é de antes dos 18 anos. Escolha fotos tiradas depois disso.");
            }
            if (resultados.existsByAntesFotoIdAndDepoisFotoId(imagem.antes(), imagem.depois())) {
                throw new ConflictException("Estas duas fotos já estão na página.", "RESULTADO_REPETIDO");
            }
            VitrineResultado novo = resultados.saveAndFlush(new VitrineResultado(alunoId, imagem.antes(), imagem.depois(),
                    imagem.antesEm(), imagem.intervaloDias(), !semRosto, resultados.maiorOrdem() + 1, imagem.jpeg()));
            auditoria.registrarEvento("VITRINE_RESULTADO_CRIADO", "ALUNO", alunoId, "Pôs um antes e depois na página da consultoria.");
            return new ResultadoDaEquipe(novo.getId(), alunoId, aluno.getNome(), imagem.intervaloDias(), !semRosto);
        });
    }

    private Aluno exigirAutorizacao(java.util.Optional<Aluno> achado, boolean semRosto) {
        Aluno aluno = achado.orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (aluno.getFotosNaPaginaEm() == null) {
            throw new ConflictException("O aluno não autorizou as fotos na página.", "FOTOS_NA_PAGINA_NAO_AUTORIZADAS");
        }
        // O que já está na página fica; novo, só de quem está ativo e com acesso.
        if (!aluno.isAtivo()) {
            throw new ConflictException("Aluno inativo. Reative para pôr fotos na página.", "ALUNO_INATIVO");
        }
        if (aluno.getAcessoDesativadoMotivo() == MotivoDoAcessoDesativado.MANUAL) {
            throw new ConflictException("O aluno está com o acesso desativado. Reative para pôr fotos novas na página.",
                    "ACESSO_DESATIVADO");
        }
        if (!RegrasDoPerfil.maiorDeIdade(aluno.getDataNascimento(), FaixaDeData.hoje())) {
            throw new ConflictException("O aluno precisa ter 18 anos ou mais, com a data de nascimento no cadastro.",
                    "FOTOS_NA_PAGINA_SO_MAIOR_DE_IDADE");
        }
        if (!aluno.isRostoNaPagina() && !semRosto) {
            throw invalido("semRosto", "O aluno não autorizou o rosto. Confira que o rosto não aparece nas duas fotos.");
        }
        if (resultados.quantosVisiveis(VitrineResultadoRepository.adultos()) >= RESULTADOS_MAXIMO) {
            throw invalido("fotoIds", "A página já tem " + RESULTADOS_MAXIMO + " resultados. Remova um antes.");
        }
        return aluno;
    }

    @Transactional
    public void apagarResultado(UUID alunoId, UUID id) {
        if (resultados.apagarUmDoAluno(id, alunoId) == 0) {
            throw new NaoEncontradoException("Resultado não encontrado.");
        }
        auditoria.registrarEvento("VITRINE_RESULTADO_REMOVIDO", "ALUNO", alunoId, "Tirou um antes e depois da página da consultoria.");
    }

    @Transactional
    public void ordenarResultados(List<UUID> ids) {
        List<UUID> pedidos = semRepetir(ids);
        for (int i = 0; i < pedidos.size(); i++) {
            if (resultados.posicionar(pedidos.get(i), i) == 0) {
                throw new NaoEncontradoException("Resultado não encontrado.");
            }
        }
        auditoria.registrarEvento("VITRINE_RESULTADOS_ORDENADOS", "VITRINE_PAGINA", null, "Reordenou os resultados da página.");
    }

    // ---- Comum ----

    private VitrinePagina publicada() {
        return paginas.daConsultoria().filter(VitrinePagina::isConsultoriaPublicada)
                .orElseThrow(VitrinePublicaService::paginaNaoEncontrada);
    }

    private Consultoria consultoria() {
        return consultorias.findById(TenantContext.get()).orElseThrow(VitrinePublicaService::paginaNaoEncontrada);
    }

    private List<String> secoes(VitrinePagina p) {
        return p == null || p.getSecoes() == null ? SECOES : List.of(json.readValue(p.getSecoes(), String[].class));
    }

    private ConsultoriaResponse resposta(VitrinePagina p) {
        Instant capa = capas.atualizadaEm().orElse(null);
        if (p == null) {
            return new ConsultoriaResponse(false, null, null, null, false, false, null, null, null, false, false, SECOES, capa != null,
                    capa, null);
        }
        return new ConsultoriaResponse(p.isConsultoriaPublicada(), p.getCodigoPublico(), p.getApresentacao(), p.getEspecialidades(),
                p.isAtendeOnline(), p.isAtendePresencial(), p.getCidade(), p.getUf(), p.getAtendeDesde(), p.isMostrarAlunos(),
                p.isMostrarPreco(), secoes(p), capa != null, capa, p.getVersao());
    }

    private VitrinePagina.Dados validar(ConsultoriaRequest r) {
        List<FieldError> erros = new ArrayList<>();
        String apresentacao = texto(erros, "apresentacao", r.apresentacao(), 600);
        String especialidades = texto(erros, "especialidades", r.especialidades(), 200);
        String cidade = texto(erros, "cidade", r.cidade(), 80);
        String uf = Buscas.opcional(r.uf());
        if (uf != null && !Formatos.UFS.contains(uf)) {
            erros.add(new FieldError("uf", "Escolha um estado da lista."));
        }
        int esteAno = FaixaDeData.hoje().getYear();
        if (r.atendeDesde() != null && (r.atendeDesde() < ANO_MINIMO || r.atendeDesde() > esteAno)) {
            erros.add(new FieldError("atendeDesde", "Informe um ano de " + ANO_MINIMO + " a " + esteAno + "."));
        }
        if (r.secoes() != null && (!SECOES.containsAll(r.secoes()) || new HashSet<>(r.secoes()).size() != r.secoes().size())) {
            erros.add(new FieldError("secoes", "Escolha as seções da lista, sem repetir."));
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os dados da página.", "VITRINE_CONSULTORIA_INVALIDA", erros);
        }
        return new VitrinePagina.Dados(apresentacao, especialidades, Boolean.TRUE.equals(r.atendeOnline()),
                Boolean.TRUE.equals(r.atendePresencial()), cidade, uf, r.atendeDesde(), Boolean.TRUE.equals(r.mostrarAlunos()),
                Boolean.TRUE.equals(r.mostrarPreco()), r.secoes() == null ? null : json.writeValueAsString(r.secoes()));
    }

    private static String texto(List<FieldError> erros, String campo, String bruto, int maximo) {
        String limpo = Buscas.opcional(bruto);
        if (limpo != null && limpo.length() > maximo) {
            erros.add(new FieldError(campo, "Use até " + maximo + " caracteres."));
        } else if (limpo != null && GeracaoDePostService.temContato(limpo)) {
            erros.add(new FieldError(campo, "Tire telefone, e-mail e documento: o contato chega pelo botão Quero conversar."));
        }
        return limpo;
    }

    private static void exigirPublicavel(VitrinePagina p) {
        List<FieldError> erros = new ArrayList<>();
        if (!p.isAtendeOnline() && !p.isAtendePresencial()) {
            erros.add(new FieldError("atendeOnline", "Marque atendimento online, presencial ou os dois."));
        }
        if (p.isAtendePresencial() && p.getCidade() == null) {
            erros.add(new FieldError("cidade", "Informe a cidade do atendimento presencial."));
        }
        if (p.isAtendePresencial() && p.getUf() == null) {
            erros.add(new FieldError("uf", "Informe o estado do atendimento presencial."));
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Complete a página para publicar.", "VITRINE_CONSULTORIA_INVALIDA", erros);
        }
    }

    private static List<UUID> semRepetir(List<UUID> ids) {
        if (ids == null || ids.contains(null) || new HashSet<>(ids).size() != ids.size()) {
            throw invalido("ids", "Informe cada item uma vez.");
        }
        return ids;
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados da página.", "VITRINE_CONSULTORIA_INVALIDA",
                List.of(new FieldError(campo, mensagem)));
    }

    private static NaoEncontradoException semFoto() {
        return new NaoEncontradoException("Foto não encontrada.");
    }
}
