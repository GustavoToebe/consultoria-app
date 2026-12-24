package br.com.treinos.api.comunidade;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.comunidade.ComunidadeDesafio.Situacao;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.Colocado;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioExportado;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioRequest;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ParaConferir;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.notificacoes.NotificacaoService;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluida;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Desafios da comunidade: adesão voluntária, um ponto por treino concluído (dia e sessão; sem descartados nem só-guia) feito no
 * período e a partir do dia da adesão, empate na mesma colocação e 48 h de tolerância para sincronizar. Vale o estado da sessão no
 * corte (V236): o que se edita, reabre ou conclui depois não muda o placar. Até congelar, ele é calculado a cada leitura; depois
 * vale o gravado, e a correção é só a revisão com o motivo, que não reabre o prêmio entregue. Só a equipe e quem aderiu veem nomes, e o aluno vê o colega pelo nome que a
 * Comunidade já mostra ({@link NomeExibido}); o membro da equipe travado nos próprios alunos ({@link AlunosDoEscopo}) vê os demais
 * do mesmo jeito. Nada de carga, peso ou outro dado. O prêmio é só texto. Título, prêmio e nomes nunca vão a log, auditoria nem
 * notificação.
 */
@Service
@Transactional
public class DesafiosService {

    static final int TITULO_MAXIMO = 80;
    static final int DESCRICAO_MAXIMA = 1000;
    static final int TEXTO_MAXIMO = 300;
    static final int REVISAO_MAXIMA = 500;
    static final int DIAS_MAXIMOS = 366;
    private static final String ENTIDADE = "COMUNIDADE_DESAFIO";
    private static final String DESTINO_DO_ALUNO = "/aluno/comunidade?aba=desafios";

    private final ComunidadeDesafioRepository desafios;
    private final ComunidadeDesafioParticipanteRepository participantes;
    private final AlunoRepository alunos;
    private final ComunidadePodRepository pods;
    private final SessaoConcluidaRepository sessoes;
    private final ComunidadeMuralPostRepository posts;
    private final UsuarioRepository usuarios;
    private final NotificacaoService notificacoes;
    private final Auditoria auditoria;
    private final AlunosDoEscopo escopo;

    public DesafiosService(ComunidadeDesafioRepository desafios, ComunidadeDesafioParticipanteRepository participantes,
                           AlunoRepository alunos, ComunidadePodRepository pods, SessaoConcluidaRepository sessoes,
                           ComunidadeMuralPostRepository posts, UsuarioRepository usuarios, NotificacaoService notificacoes,
                           Auditoria auditoria, AlunosDoEscopo escopo) {
        this.desafios = desafios;
        this.participantes = participantes;
        this.alunos = alunos;
        this.pods = pods;
        this.sessoes = sessoes;
        this.posts = posts;
        this.usuarios = usuarios;
        this.notificacoes = notificacoes;
        this.auditoria = auditoria;
        this.escopo = escopo;
    }

    // ---- Leitura ----

    /** Todos os desafios, com o placar (a equipe: nome completo de quem ela alcança). */
    // shortcut: a lista traz todos os desafios com o placar; paginar (ou rota de detalhe) quando uma consultoria passar de dezenas.
    @Transactional(readOnly = true)
    public List<DesafioResponse> listar() {
        return montar(desafios.findAllByOrderByInicioDescIdAsc(), null);
    }

    /** Publicados para todos ou para o grupo de hoje do aluno; o cancelado só aparece a quem tinha aderido. */
    @Transactional(readOnly = true)
    public List<DesafioResponse> listarDoAluno(UsuarioAutenticado eu) {
        Aluno aluno = aluno(AlunoAppService.alunoDaSessao(eu));
        Set<UUID> meus = participantes.findByAlunoIdOrderByAderiuEmDesc(aluno.getId()).stream()
                .map(ComunidadeDesafioParticipante::getDesafioId).collect(Collectors.toSet());
        return montar(desafios.findAllByOrderByInicioDescIdAsc().stream()
                .filter(d -> visivel(d, aluno) && (d.getCanceladoEm() == null || meus.contains(d.getId())))
                .toList(), aluno.getId());
    }

    // ---- Equipe ----

    public DesafioResponse criar(DesafioRequest r) {
        ComunidadeDesafio d = new ComunidadeDesafio();
        preencher(d, r);
        desafios.save(d);
        auditoria.registrarEvento("DESAFIO_CRIADO", ENTIDADE, d.getId(), "Criou um desafio da comunidade.");
        return um(d);
    }

    public DesafioResponse alterar(UUID id, DesafioRequest r) {
        ComunidadeDesafio d = rascunho(id);
        preencher(d, r);
        auditoria.registrarEvento("DESAFIO_ALTERADO", ENTIDADE, id, "Alterou o rascunho de um desafio.");
        return um(d);
    }

    public void excluir(UUID id) {
        desafios.delete(rascunho(id));
        auditoria.registrarEvento("DESAFIO_EXCLUIDO", ENTIDADE, id, "Excluiu o rascunho de um desafio.");
    }

    /** Congela critério, datas e prêmio, chama a turma no mural e avisa no sino quem pode participar. */
    public DesafioResponse publicar(UUID id, UsuarioAutenticado eu) {
        travarPod(id);
        ComunidadeDesafio d = rascunho(id);
        if (d.getFim().isBefore(hoje())) {
            throw invalido(List.of(new ApiError.FieldError("fim", "O término já passou.")));
        }
        d.publicar(eu.usuarioId());
        chamarNoMural(d, "Novo desafio: " + d.getTitulo() + ". Veja as regras e participe na aba Desafios.");
        alunos.findByAtivoTrueOrderByNomeAsc().stream()
                .filter(a -> d.getPodId() == null || d.getPodId().equals(a.getPodId()))
                .forEach(a -> notificacoes.registrarParaAluno(d.getConsultoriaId(), a.getId(), "DESAFIO", "Novo desafio",
                        "Abra a Comunidade para ver e participar.", DESTINO_DO_ALUNO, id.toString()));
        auditoria.registrarEvento("DESAFIO_PUBLICADO", ENTIDADE, id, "Publicou um desafio da comunidade.");
        return um(d);
    }

    public DesafioResponse cancelar(UUID id) {
        ComunidadeDesafio d = travar(id);
        if (d.getPublicadoEm() == null || d.getEncerradoEm() != null) {
            throw new ConflictException("Este desafio não pode ser cancelado.", "DESAFIO_SITUACAO");
        }
        if (d.getCanceladoEm() == null) {
            d.cancelar();
            auditoria.registrarEvento("DESAFIO_CANCELADO", ENTIDADE, id, "Cancelou um desafio da comunidade.");
        }
        return um(d);
    }

    public DesafioResponse entregarPremio(UUID id) {
        ComunidadeDesafio d = encerrado(id);
        if (d.getPremioEntregueEm() == null) {
            d.entregarPremio();
            auditoria.registrarEvento("DESAFIO_PREMIO_ENTREGUE", ENTIDADE, id, "Registrou a entrega do prêmio de um desafio.");
        }
        return um(d);
    }

    /** A justificativa de uma revisão, mostrada junto do resultado; o resultado congelado não muda. */
    public DesafioResponse revisar(UUID id, String texto) {
        ComunidadeDesafio d = encerrado(id);
        String limpo = limpo(texto);
        List<ApiError.FieldError> erros = new ArrayList<>();
        conferir(erros, "texto", limpo, REVISAO_MAXIMA, true);
        if (!erros.isEmpty()) {
            throw invalido(erros);
        }
        d.revisar(limpo);
        auditoria.registrarEvento("DESAFIO_RESULTADO_REVISADO", ENTIDADE, id, "Registrou a revisão do resultado de um desafio.");
        return um(d);
    }

    // ---- Adesão (sempre o aluno da sessão) ----

    public void participar(UUID id, UsuarioAutenticado eu) {
        Aluno aluno = aluno(AlunoAppService.alunoDaSessao(eu));
        ComunidadeDesafio d = doAluno(id, aluno);
        if (participantes.findByDesafioIdAndAlunoId(id, aluno.getId()).isPresent()) {
            return;
        }
        Situacao s = d.situacao(hoje());
        if (s != Situacao.AGENDADO && s != Situacao.EM_ANDAMENTO) {
            throw new ConflictException("Este desafio não aceita mais participantes.", "DESAFIO_ENCERRADO");
        }
        participantes.save(new ComunidadeDesafioParticipante(id, aluno.getId()));
    }

    public void sair(UUID id, UsuarioAutenticado eu) {
        Aluno aluno = aluno(AlunoAppService.alunoDaSessao(eu));
        ComunidadeDesafio d = doAluno(id, aluno);
        if (d.getEncerradoEm() != null) {
            throw new ConflictException("O resultado deste desafio já foi fechado.", "DESAFIO_ENCERRADO");
        }
        participantes.findByDesafioIdAndAlunoId(id, aluno.getId()).ifPresent(participantes::delete);
    }

    // ---- Apuração ----

    /** Os desafios da consultoria do contexto que passaram do último dia e seguem abertos. */
    @Transactional(readOnly = true)
    public List<UUID> terminados(Instant agora) {
        return desafios.terminados(LocalDate.ofInstant(agora, Fuso.BRASILIA));
    }

    /**
     * Congela um desafio cuja tolerância acabou: grava treinos e posição de quem ainda está na turma, avisa no mural e no sino de
     * quem participou. Uma transação por desafio; a trava da linha faz a segunda instância ver o desafio já encerrado.
     */
    public boolean encerrar(UUID id, Instant agora) {
        travarPod(id);
        ComunidadeDesafio d = travar(id);
        if (d.getEncerradoEm() != null || d.getCanceladoEm() != null || agora.isBefore(d.sincronizaAte())) {
            return false;
        }
        List<ComunidadeDesafioParticipante> todos = participantes.findByDesafioIdIn(List.of(id));
        Map<UUID, Aluno> porId = alunosDe(todos);
        List<ComunidadeDesafioParticipante> elegiveis = todos.stream().filter(p -> elegivel(d, porId.get(p.getAlunoId()))).toList();
        Map<UUID, Integer> pontos = contar(d, elegiveis);
        elegiveis.forEach(p -> p.congelar(pontos.get(p.getAlunoId()), posicao(pontos, p.getAlunoId())));
        d.encerrar(agora);
        chamarNoMural(d, "O desafio " + d.getTitulo() + " terminou. O resultado está na aba Desafios.");
        elegiveis.forEach(p -> notificacoes.registrarParaAluno(d.getConsultoriaId(), p.getAlunoId(), "DESAFIO_RESULTADO",
                "Desafio encerrado", "O resultado está na Comunidade.", DESTINO_DO_ALUNO, id.toString()));
        return true;
    }

    /** Exportação do aluno (LGPD): os desafios a que ele aderiu; nada de colega. */
    @Transactional(readOnly = true)
    public List<DesafioExportado> exportarDoAluno(UUID alunoId) {
        return participantes.findByAlunoIdOrderByAderiuEmDesc(alunoId).stream()
                .map(p -> new DesafioExportado(desafios.findById(p.getDesafioId()).orElseThrow().getTitulo(), p.getAderiuEm(),
                        p.getTreinos(), p.getPosicao()))
                .toList();
    }

    // ---- Interno ----

    private DesafioResponse um(ComunidadeDesafio d) {
        return montar(List.of(d), null).getFirst();
    }

    /** {@code alunoId} nulo = visão da equipe (todos os nomes; completos só os de quem ela alcança). */
    private List<DesafioResponse> montar(List<ComunidadeDesafio> lista, UUID alunoId) {
        if (lista.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<ComunidadeDesafioParticipante>> porDesafio = participantes
                .findByDesafioIdIn(lista.stream().map(ComunidadeDesafio::getId).toList()).stream()
                .collect(Collectors.groupingBy(ComunidadeDesafioParticipante::getDesafioId));
        Map<UUID, Aluno> porId = alunosDe(porDesafio.values().stream().flatMap(List::stream).toList());
        Set<UUID> nomeCompleto = alunoId == null ? escopo.alcancaveis(porId.keySet()) : Set.of();
        Map<UUID, String> grupos = pods.findAllById(lista.stream().map(ComunidadeDesafio::getPodId).filter(Objects::nonNull).toList())
                .stream().collect(Collectors.toMap(ComunidadePod::getId, ComunidadePod::getNome));
        LocalDate hoje = hoje();
        return lista.stream().map(d -> {
            Situacao situacao = d.situacao(hoje);
            List<ComunidadeDesafioParticipante> todos = porDesafio.getOrDefault(d.getId(), List.of());
            boolean participando = alunoId != null && todos.stream().anyMatch(p -> p.getAlunoId().equals(alunoId));
            List<ComunidadeDesafioParticipante> contados = todos.stream()
                    .filter(p -> situacao == Situacao.ENCERRADO ? p.getPosicao() != null : elegivel(d, porId.get(p.getAlunoId())))
                    .toList();
            boolean comPlacar = (alunoId == null || participando) && situacao != Situacao.CANCELADO && situacao != Situacao.RASCUNHO;
            return new DesafioResponse(d.getId(), d.getTitulo(), d.getDescricao(), d.getPremio(), d.getEmpate(), d.getInicio(),
                    d.getFim(), d.sincronizaAte(), d.getPodId(), d.getPodId() == null ? null : grupos.get(d.getPodId()),
                    situacao.name(), contados.size(), participando,
                    comPlacar ? placar(d, contados, porId, alunoId, nomeCompleto) : List.of(), d.getPremioEntregueEm(), d.getRevisao(),
                    comPlacar && alunoId == null ? paraConferir(d, contados, porId, nomeCompleto) : List.of());
        }).toList();
    }

    private List<Colocado> placar(ComunidadeDesafio d, List<ComunidadeDesafioParticipante> contados, Map<UUID, Aluno> porId,
                                  UUID alunoId, Set<UUID> nomeCompleto) {
        boolean congelado = d.getEncerradoEm() != null;
        Map<UUID, Integer> pontos = congelado ? Map.of() : contar(d, contados);
        return contados.stream()
                .map(p -> new Colocado(
                        congelado ? p.getPosicao() : posicao(pontos, p.getAlunoId()),
                        nome(porId.get(p.getAlunoId()), !nomeCompleto.contains(p.getAlunoId())),
                        congelado ? p.getTreinos() : pontos.get(p.getAlunoId()),
                        p.getAlunoId().equals(alunoId)))
                // Pelo nome já exibido: ordenar pelo completo revelaria a ordem dos sobrenomes.
                .sorted(Comparator.comparingInt(Colocado::posicao).thenComparing(Colocado::nome, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private Map<UUID, Integer> contar(ComunidadeDesafio d, List<ComunidadeDesafioParticipante> quem) {
        Map<UUID, Set<String>> feitos = new HashMap<>();
        quem.forEach(p -> feitos.put(p.getAlunoId(), new HashSet<>()));
        if (!quem.isEmpty()) {
            doPeriodo(quem, sessoes.contavamEm(feitos.keySet(), d.getInicio(), d.getFim(), d.sincronizaAte()))
                    .forEach(s -> feitos.get(s.getAlunoId()).add(identidade(s)));
        }
        return feitos.entrySet().stream().collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().size()));
    }

    /** Só a equipe, depois do corte: os treinos sem o horário da conclusão (anteriores à V236), que ficaram fora do placar. */
    private List<ParaConferir> paraConferir(ComunidadeDesafio d, List<ComunidadeDesafioParticipante> quem, Map<UUID, Aluno> porId,
                                            Set<UUID> nomeCompleto) {
        if (quem.isEmpty() || Instant.now().isBefore(d.sincronizaAte())) {
            return List.of();
        }
        List<UUID> ids = quem.stream().map(ComunidadeDesafioParticipante::getAlunoId).toList();
        return doPeriodo(quem, sessoes.semComprovacaoEm(ids, d.getInicio(), d.getFim(), d.sincronizaAte())).stream()
                .collect(Collectors.toMap(s -> s.getAlunoId() + " " + identidade(s), Function.identity(), (a, b) -> a)).values()
                .stream()
                .map(s -> new ParaConferir(nome(porId.get(s.getAlunoId()), !nomeCompleto.contains(s.getAlunoId())), s.getData()))
                .sorted(Comparator.comparing(ParaConferir::data).thenComparing(ParaConferir::nome, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /** Só as sessões a partir do dia (de Brasília) em que o dono delas aderiu. */
    private static List<SessaoConcluida> doPeriodo(List<ComunidadeDesafioParticipante> quem, List<SessaoConcluida> lista) {
        Map<UUID, LocalDate> adesao = quem.stream().collect(Collectors.toMap(ComunidadeDesafioParticipante::getAlunoId,
                p -> LocalDate.ofInstant(p.getAderiuEm(), Fuso.BRASILIA)));
        return lista.stream().filter(s -> !s.getData().isBefore(adesao.get(s.getAlunoId()))).toList();
    }

    /** A mesma sessão no mesmo dia vale um ponto, mesmo que registrada em duas versões do plano. */
    private static String identidade(SessaoConcluida s) {
        return s.getData() + " " + s.getSessaoUid();
    }

    /** Empate divide a colocação: 1, 1, 3. */
    private static int posicao(Map<UUID, Integer> pontos, UUID alunoId) {
        int meus = pontos.get(alunoId);
        return 1 + (int) pontos.values().stream().filter(v -> v > meus).count();
    }

    private static String nome(Aluno a, boolean paraColega) {
        if (!paraColega) {
            return a.getNome();
        }
        return a.isAnonimizado() ? "Membro" : NomeExibido.paraColegas(a.getExibicaoDoNome(), a.getNome(), a.getApelido());
    }

    /** Na turma hoje: ativo, não anonimizado e, no desafio de grupo, ainda no grupo. */
    private static boolean elegivel(ComunidadeDesafio d, Aluno a) {
        return a.isAtivo() && !a.isAnonimizado() && (d.getPodId() == null || d.getPodId().equals(a.getPodId()));
    }

    private Map<UUID, Aluno> alunosDe(List<ComunidadeDesafioParticipante> lista) {
        return alunos.findAllById(lista.stream().map(ComunidadeDesafioParticipante::getAlunoId).distinct().toList()).stream()
                .collect(Collectors.toMap(Aluno::getId, Function.identity()));
    }

    private Aluno aluno(UUID id) {
        return alunos.findById(id).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private static boolean visivel(ComunidadeDesafio d, Aluno a) {
        return d.getPublicadoEm() != null && (d.getPodId() == null || d.getPodId().equals(a.getPodId()));
    }

    /** O mesmo 404 para inexistente, de outra consultoria, rascunho e de outro grupo. A linha fica travada. */
    private ComunidadeDesafio doAluno(UUID id, Aluno aluno) {
        ComunidadeDesafio d = travar(id);
        if (!visivel(d, aluno)) {
            throw new NaoEncontradoException("Desafio não encontrado.");
        }
        return d;
    }

    /**
     * Pod antes do desafio, a mesma ordem de {@link PodsService#excluir} (que trava o pod e apaga o desafio em cascata): publicar e
     * encerrar escrevem no mural do pod, e na ordem inversa as duas transações se travariam.
     */
    private void travarPod(UUID desafioId) {
        desafios.podDoDesafio(desafioId).ifPresent(pods::travar);
    }

    private ComunidadeDesafio travar(UUID id) {
        return desafios.travar(id).orElseThrow(() -> new NaoEncontradoException("Desafio não encontrado."));
    }

    private ComunidadeDesafio rascunho(UUID id) {
        ComunidadeDesafio d = travar(id);
        if (d.getPublicadoEm() != null) {
            throw new ConflictException("O desafio já foi publicado e não muda mais.", "DESAFIO_PUBLICADO");
        }
        return d;
    }

    private ComunidadeDesafio encerrado(UUID id) {
        ComunidadeDesafio d = travar(id);
        if (d.getEncerradoEm() == null) {
            throw new ConflictException("O resultado ainda não foi fechado.", "DESAFIO_SITUACAO");
        }
        return d;
    }

    private void chamarNoMural(ComunidadeDesafio d, String texto) {
        usuarios.findById(d.getPublicadoPor()).ifPresent(u -> {
            ComunidadeMuralPost post = new ComunidadeMuralPost(u.getId(), u.getNome(), null, texto, TipoDePost.AVISO, null,
                    Buscas.semAcento(texto), d.getPodId());
            post.alternarFixado(); // o aviso nasce fixado; o do desafio não fica preso no topo
            posts.save(post);
        });
    }

    private void preencher(ComunidadeDesafio d, DesafioRequest r) {
        List<ApiError.FieldError> erros = new ArrayList<>();
        String titulo = limpo(r.titulo());
        String descricao = limpo(r.descricao());
        String premio = limpo(r.premio());
        String empate = limpo(r.empate());
        conferir(erros, "titulo", titulo, TITULO_MAXIMO, true);
        conferir(erros, "descricao", descricao, DESCRICAO_MAXIMA, false);
        conferir(erros, "premio", premio, TEXTO_MAXIMO, true);
        conferir(erros, "empate", empate, TEXTO_MAXIMO, true);
        if (r.inicio() == null) {
            erros.add(new ApiError.FieldError("inicio", "Informe o início."));
        }
        if (r.fim() == null) {
            erros.add(new ApiError.FieldError("fim", "Informe o término."));
        } else if (r.inicio() != null && (r.fim().isBefore(r.inicio()) || ChronoUnit.DAYS.between(r.inicio(), r.fim()) >= DIAS_MAXIMOS)) {
            erros.add(new ApiError.FieldError("fim", "O término fica entre o início e um ano depois."));
        }
        if (!erros.isEmpty()) {
            throw invalido(erros);
        }
        if (r.podId() != null && pods.findById(r.podId()).isEmpty()) {
            throw new NaoEncontradoException("Pod não encontrado.");
        }
        d.preencher(titulo, descricao.isEmpty() ? null : descricao, premio, empate, r.inicio(), r.fim(), r.podId());
    }

    private static String limpo(String valor) {
        return valor == null ? "" : valor.strip();
    }

    private static void conferir(List<ApiError.FieldError> erros, String campo, String valor, int maximo, boolean obrigatorio) {
        if (obrigatorio && valor.isEmpty()) {
            erros.add(new ApiError.FieldError(campo, "Preencha este campo."));
        } else if (valor.length() > maximo) {
            erros.add(new ApiError.FieldError(campo, "Use até " + maximo + " caracteres."));
        }
    }

    private static ValidacaoException invalido(List<ApiError.FieldError> erros) {
        return new ValidacaoException("Confira o desafio.", "DESAFIO_INVALIDO", erros);
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }
}
