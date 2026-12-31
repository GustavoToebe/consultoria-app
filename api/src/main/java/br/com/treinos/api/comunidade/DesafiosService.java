package br.com.treinos.api.comunidade;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.comunidade.ComunidadeDesafio.Situacao;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.Colocado;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioExportado;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioRequest;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ParaConferir;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.MarcaDoDesafio;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.MedalhaResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.TentativaExportada;
import br.com.treinos.api.equipe.AcessoAtual;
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
 * Campeonatos da comunidade ("desafios" no código e nas rotas), com adesão voluntária, empate na mesma colocação e prêmio só em
 * texto. {@code CONSTANCIA}: um ponto por treino concluído (dia e sessão; sem descartados nem só-guia) feito no período e a partir
 * do dia da adesão, com 48 h de tolerância para sincronizar; fecha sozinha e vale o estado da sessão no corte (V260): o que se
 * edita, reabre ou conclui depois não muda o placar. {@code MARCA}: a melhor tentativa validada ({@link TentativasService}), com
 * placar que pode ficar escondido e classificação por sexo; só maiores de idade, e quem encerra é o treinador. Até congelar, o
 * placar é calculado a cada leitura; depois vale o gravado, e a correção é só a revisão com o motivo, que não reabre o prêmio
 * entregue. Só a equipe e quem aderiu veem nomes, e o aluno vê o colega pelo nome que a Comunidade já mostra
 * ({@link NomeExibido}); o membro da equipe travado nos próprios alunos ({@link AlunosDoEscopo}) vê os demais do mesmo jeito. Fora
 * a marca do próprio campeonato, nada de carga, peso ou outro dado. Título, prêmio e nomes nunca vão a log, auditoria nem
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
    // Pelo nome já exibido: ordenar pelo completo revelaria a ordem dos sobrenomes.
    private static final Comparator<Colocado> ORDEM_DO_PLACAR = Comparator.comparingInt(Colocado::posicao)
            .thenComparing(Colocado::nome, String.CASE_INSENSITIVE_ORDER);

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
    private final CampeonatoTentativaRepository tentativas;
    private final CampeonatoMedalhaRepository medalhas;
    private final ExercicioRepository exercicios;
    private final TentativasService envios;
    private final ForaDaComunidade fora;

    public DesafiosService(ComunidadeDesafioRepository desafios, ComunidadeDesafioParticipanteRepository participantes,
                           AlunoRepository alunos, ComunidadePodRepository pods, SessaoConcluidaRepository sessoes,
                           ComunidadeMuralPostRepository posts, UsuarioRepository usuarios, NotificacaoService notificacoes,
                           Auditoria auditoria, AlunosDoEscopo escopo, CampeonatoTentativaRepository tentativas,
                           CampeonatoMedalhaRepository medalhas, ExercicioRepository exercicios, TentativasService envios,
                           ForaDaComunidade fora) {
        this.fora = fora;
        this.tentativas = tentativas;
        this.medalhas = medalhas;
        this.exercicios = exercicios;
        this.envios = envios;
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
        chamarNoMural(d, "Novo campeonato: " + d.getTitulo() + ". Veja as regras e participe na aba Campeonatos.");
        LocalDate hoje = hoje();
        // Só quem pode participar: no de marca, menor de idade fica de fora do aviso.
        alunos.findByAtivoTrueOrderByNomeAsc().stream()
                .filter(a -> (d.getPodId() == null || d.getPodId().equals(a.getPodId()))
                        && (!d.ehMarca() || RegrasDoPerfil.maiorDeIdade(a.getDataNascimento(), hoje)))
                .forEach(a -> notificacoes.registrarParaAluno(d.getConsultoriaId(), a.getId(), "DESAFIO", "Novo campeonato",
                        "Abra a Comunidade para ver e participar.", DESTINO_DO_ALUNO, id.toString()));
        auditoria.registrarEvento("DESAFIO_PUBLICADO", ENTIDADE, id, "Publicou um desafio da comunidade.");
        return um(d);
    }

    public DesafioResponse cancelar(UUID id) {
        ComunidadeDesafio d = travar(id);
        if (d.getPublicadoEm() == null || d.getEncerradoEm() != null) {
            throw new ConflictException("Este campeonato não pode ser cancelado.", "DESAFIO_SITUACAO");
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

    /** Na Marca, só maior de idade e com o aceite das regras; {@code aderiuEm} é o instante do aceite. */
    public void participar(UUID id, UsuarioAutenticado eu, Boolean aceitouRegras) {
        Aluno aluno = aluno(AlunoAppService.alunoDaSessao(eu));
        ComunidadeDesafio d = doAluno(id, aluno);
        if (participantes.findByDesafioIdAndAlunoId(id, aluno.getId()).isPresent()) {
            return;
        }
        Situacao s = d.situacao(hoje());
        if (s != Situacao.AGENDADO && s != Situacao.EM_ANDAMENTO) {
            throw new ConflictException("Este campeonato não aceita mais participantes.", "DESAFIO_ENCERRADO");
        }
        if (d.ehMarca()) {
            exigirMaioridade(aluno);
            if (!Boolean.TRUE.equals(aceitouRegras)) {
                throw new ValidacaoException("Leia e aceite as regras para se inscrever.", "CAMPEONATO_REGRAS",
                        List.of(new ApiError.FieldError("aceitouRegras", "Aceite as regras do campeonato.")));
            }
        }
        participantes.save(new ComunidadeDesafioParticipante(id, aluno.getId()));
    }

    public void sair(UUID id, UsuarioAutenticado eu) {
        Aluno aluno = aluno(AlunoAppService.alunoDaSessao(eu));
        ComunidadeDesafio d = doAluno(id, aluno);
        if (d.getEncerradoEm() != null) {
            throw new ConflictException("O resultado deste campeonato já foi fechado.", "DESAFIO_ENCERRADO");
        }
        participantes.findByDesafioIdAndAlunoId(id, aluno.getId()).ifPresent(p -> {
            participantes.delete(p);
            // O que já foi decidido fica: sair e voltar não zera o limite de tentativas.
            envios.descartarPendentes(id, aluno.getId());
        });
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
        if (d.ehMarca() || d.getEncerradoEm() != null || d.getCanceladoEm() != null || agora.isBefore(d.sincronizaAte())) {
            return false;
        }
        List<ComunidadeDesafioParticipante> todos = participantes.findByDesafioIdIn(List.of(id));
        Map<UUID, Aluno> porId = alunosDe(todos);
        List<ComunidadeDesafioParticipante> elegiveis = todos.stream().filter(p -> elegivel(d, porId.get(p.getAlunoId()))).toList();
        Map<UUID, Integer> pontos = contar(d, elegiveis);
        elegiveis.forEach(p -> p.congelar(pontos.get(p.getAlunoId()), posicao(pontos, p.getAlunoId())));
        d.encerrar(agora);
        anunciarResultado(d, elegiveis);
        return true;
    }

    /**
     * O treinador encerra o campeonato de marca depois do fim, com a fila zerada: congela marcas e colocações, grava as medalhas de 1º
     * a 3º (pela categoria de quem tem, quando separa por sexo) e avisa no mural e no sino. Repetir devolve o mesmo.
     */
    public DesafioResponse encerrarMarca(UUID id) {
        travarPod(id);
        ComunidadeDesafio d = travar(id);
        if (!d.ehMarca() || d.getPublicadoEm() == null || d.getCanceladoEm() != null) {
            throw new ConflictException("Este campeonato não pode ser encerrado.", "DESAFIO_SITUACAO");
        }
        if (d.getEncerradoEm() != null) {
            return um(d);
        }
        if (!RegrasDoCampeonato.podeEncerrar(Instant.now(), d.getFim())) {
            throw new ConflictException("O campeonato só pode ser encerrado alguns minutos depois do fim do último dia.",
                    "CAMPEONATO_EM_ANDAMENTO");
        }
        List<CampeonatoTentativa> doCampeonato = tentativas.findByDesafioIdInOrderByCriadaEmAsc(List.of(id));
        long pendentes = doCampeonato.stream().filter(t -> t.getSituacao() == CampeonatoTentativa.Situacao.AGUARDANDO).count();
        if (pendentes > 0) {
            // Com a trava "só os próprios alunos" o número (da consultoria inteira) não aparece.
            throw new ConflictException(AlunosDoEscopo.ativo() ? "Ainda há tentativas a validar antes de encerrar."
                    : pendentes == 1 ? "Falta validar 1 tentativa antes de encerrar."
                    : "Faltam validar " + pendentes + " tentativas antes de encerrar.", "TENTATIVAS_PENDENTES");
        }
        envios.descartarPendentes(id, null);
        List<ComunidadeDesafioParticipante> todos = participantes.findByDesafioIdIn(List.of(id));
        Map<UUID, Aluno> porId = alunosDe(todos);
        List<ComunidadeDesafioParticipante> elegiveis = todos.stream().filter(p -> elegivel(d, porId.get(p.getAlunoId()))).toList();
        Classificacao c = classificar(d, elegiveis, porId, doCampeonato);
        for (ComunidadeDesafioParticipante p : elegiveis) {
            UUID alunoId = p.getAlunoId();
            RegrasDoCampeonato.Marca marca = c.marcas().get(alunoId);
            if (marca == null) {
                continue;
            }
            String categoria = c.categorias().get(alunoId);
            Integer naCategoria = c.naCategoria().get(alunoId);
            p.congelarMarca(c.geral().get(alunoId), categoria, naCategoria, marca);
            int colocacao = categoria == null ? c.geral().get(alunoId) : naCategoria;
            if (colocacao <= 3) {
                medalhas.save(new CampeonatoMedalha(alunoId, d, colocacao, categoria == null ? "GERAL" : categoria));
            }
        }
        d.encerrar(Instant.now());
        anunciarResultado(d, elegiveis);
        auditoria.registrarEvento("CAMPEONATO_ENCERRADO", ENTIDADE, id, "Encerrou um campeonato de marca.");
        return um(d);
    }

    /** Sem nomes no mural nem no sino: o texto ficaria depois de o aluno ser anonimizado. */
    private void anunciarResultado(ComunidadeDesafio d, List<ComunidadeDesafioParticipante> elegiveis) {
        chamarNoMural(d, "O campeonato " + d.getTitulo() + " terminou. O resultado está na aba Campeonatos.");
        elegiveis.forEach(p -> notificacoes.registrarParaAluno(d.getConsultoriaId(), p.getAlunoId(), "DESAFIO_RESULTADO",
                "Campeonato encerrado", "O resultado está na Comunidade.", DESTINO_DO_ALUNO, d.getId().toString()));
    }

    /** Exportação do aluno (LGPD): os desafios a que ele aderiu; nada de colega. */
    @Transactional(readOnly = true)
    public List<DesafioExportado> exportarDoAluno(UUID alunoId) {
        return participantes.findByAlunoIdOrderByAderiuEmDesc(alunoId).stream()
                .map(p -> {
                    ComunidadeDesafio d = desafios.findById(p.getDesafioId()).orElseThrow();
                    return new DesafioExportado(d.getTitulo(), p.getAderiuEm(), p.getTreinos(), p.getPosicao(), d.getTipo().name(),
                            p.isMostrarVideo());
                })
                .toList();
    }

    /** Exportação do aluno (LGPD): as tentativas dele, sem o vídeo; inclui as de campeonato de que saiu. */
    @Transactional(readOnly = true)
    public List<TentativaExportada> exportarTentativas(UUID alunoId) {
        return tentativas.findByAlunoIdOrderByCriadaEmAsc(alunoId).stream()
                .map(t -> new TentativaExportada(desafios.findById(t.getDesafioId()).orElseThrow().getTitulo(), t.getCargaKg(),
                        t.getRepeticoes(), t.getCargaValidadaKg(), t.getRepeticoesValidadas(), t.getSituacao().name(),
                        t.getMotivo() == null ? null : t.getMotivo().name(), t.getObservacao(), t.getEnviadaEm(), t.getDecididaEm()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MedalhaResponse> medalhasDo(UUID alunoId) {
        return medalhas.findByAlunoIdOrderByDataDescTituloAsc(alunoId).stream()
                .map(m -> new MedalhaResponse(m.getTitulo(), m.getData(), m.getPosicao(), m.getCategoria())).toList();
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
        List<UUID> deMarca = lista.stream().filter(ComunidadeDesafio::ehMarca).map(ComunidadeDesafio::getId).toList();
        Map<UUID, List<CampeonatoTentativa>> enviadas = deMarca.isEmpty() ? Map.of()
                : tentativas.findByDesafioIdInOrderByCriadaEmAsc(deMarca).stream()
                        .collect(Collectors.groupingBy(CampeonatoTentativa::getDesafioId));
        Map<UUID, Aluno> porId = alunosDe(porDesafio.values().stream().flatMap(List::stream).toList());
        Set<UUID> nomeCompleto = alunoId == null ? escopo.alcancaveis(porId.keySet()) : Set.of();
        boolean travado = AlunosDoEscopo.ativo();
        Map<UUID, String> grupos = pods.findAllById(lista.stream().map(ComunidadeDesafio::getPodId).filter(Objects::nonNull).toList())
                .stream().collect(Collectors.toMap(ComunidadePod::getId, ComunidadePod::getNome));
        LocalDate hoje = hoje();
        Aluno eu = alunoId == null ? null : aluno(alunoId);
        return lista.stream().map(d -> {
            Situacao situacao = d.situacao(hoje);
            boolean marca = d.ehMarca();
            boolean equipe = alunoId == null;
            List<ComunidadeDesafioParticipante> todos = porDesafio.getOrDefault(d.getId(), List.of());
            ComunidadeDesafioParticipante meu = todos.stream().filter(p -> p.getAlunoId().equals(alunoId)).findFirst().orElse(null);
            // Encerrada, a Marca mantém quem se inscreveu e não marcou; a Constância congelou uma linha por pessoa da turma.
            List<ComunidadeDesafioParticipante> contados = todos.stream()
                    .filter(p -> situacao == Situacao.ENCERRADO ? marca || p.getPosicao() != null
                            : elegivel(d, porId.get(p.getAlunoId())))
                    .toList();
            boolean comPlacar = (equipe || meu != null) && situacao != Situacao.CANCELADO && situacao != Situacao.RASCUNHO
                    && (equipe || !d.isPlacarEscondido() || situacao == Situacao.ENCERRADO);
            List<CampeonatoTentativa> doCampeonato = enviadas.getOrDefault(d.getId(), List.of());
            List<Colocado> colocados = !comPlacar ? List.of()
                    : marca ? placarDaMarca(d, contados, porId, alunoId, nomeCompleto, doCampeonato)
                    : placar(d, contados, porId, alunoId, nomeCompleto);
            MarcaDoDesafio regras = !marca ? null : new MarcaDoDesafio(d.getExercicioId(), d.getExercicioNome(), d.getCriterio().name(),
                    d.getCargaDefinidaKg(), d.getTentativasMaximas(), d.isPlacarEscondido(), d.isSeparaPorSexo());
            boolean paraOAluno = marca && !equipe;
            boolean aberta = situacao != Situacao.ENCERRADO && situacao != Situacao.CANCELADO;
            return new DesafioResponse(d.getId(), d.getTitulo(), d.getDescricao(), d.getPremio(), d.getEmpate(), d.getInicio(),
                    d.getFim(), d.sincronizaAte(), d.getPodId(), d.getPodId() == null ? null : grupos.get(d.getPodId()),
                    situacao.name(), contados.size(), meu != null, colocados, d.getPremioEntregueEm(), d.getRevisao(),
                    comPlacar && equipe && !marca && AcessoAtual.pode("REGISTRO_LER")
                            ? paraConferir(d, contados, porId, nomeCompleto) : List.of(),
                    d.getTipo().name(), regras,
                    paraOAluno ? RegrasDoPerfil.maiorDeIdade(eu.getDataNascimento(), hoje) : null,
                    (paraOAluno && meu != null) ? meu.isMostrarVideo() : null,
                    paraOAluno ? doCampeonato.stream().filter(t -> t.getAlunoId().equals(alunoId)).map(TentativasService::resposta)
                            .toList() : null,
                    // As contagens da equipe são só dos alunos alcançáveis (todos, sem a trava), como a fila "Para validar".
                    marca && equipe ? (int) doCampeonato.stream()
                            .filter(t -> aberta && t.getSituacao() == CampeonatoTentativa.Situacao.AGUARDANDO
                                    && (!travado || nomeCompleto.contains(t.getAlunoId()))).count() : null,
                    marca && equipe && d.isSeparaPorSexo() ? (int) contados.stream()
                            .filter(p -> !travado || nomeCompleto.contains(p.getAlunoId()))
                            .filter(p -> RegrasDoCampeonato.categoria(porId.get(p.getAlunoId()).getSexo()) == null).count() : null);
        }).toList();
    }

    /** Marca e colocação de cada um (por aluno): quem não tem tentativa validada fica de fora do placar. */
    private record Classificacao(Map<UUID, RegrasDoCampeonato.Marca> marcas, Map<UUID, Integer> geral, Map<UUID, String> categorias,
                                 Map<UUID, Integer> naCategoria) {}

    private static Classificacao classificar(ComunidadeDesafio d, List<ComunidadeDesafioParticipante> quem, Map<UUID, Aluno> porId,
                                             List<CampeonatoTentativa> doCampeonato) {
        Map<UUID, List<RegrasDoCampeonato.Marca>> validadas = doCampeonato.stream()
                .filter(t -> t.getSituacao() == CampeonatoTentativa.Situacao.VALIDADA)
                .collect(Collectors.groupingBy(CampeonatoTentativa::getAlunoId,
                        Collectors.mapping(CampeonatoTentativa::marca, Collectors.toList())));
        Map<UUID, RegrasDoCampeonato.Marca> marcas = new HashMap<>();
        quem.forEach(p -> RegrasDoCampeonato.melhor(d.getCriterio(), validadas.getOrDefault(p.getAlunoId(), List.of()))
                .ifPresent(m -> marcas.put(p.getAlunoId(), m)));
        Map<UUID, String> categorias = new HashMap<>();
        if (d.isSeparaPorSexo()) {
            marcas.keySet().forEach(id -> {
                String categoria = RegrasDoCampeonato.categoria(porId.get(id).getSexo());
                if (categoria != null) {
                    categorias.put(id, categoria);
                }
            });
        }
        Map<UUID, Integer> naCategoria = new HashMap<>();
        categorias.values().stream().distinct().forEach(categoria -> naCategoria.putAll(RegrasDoCampeonato.posicoes(d.getCriterio(),
                marcas.entrySet().stream().filter(e -> categoria.equals(categorias.get(e.getKey())))
                        .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue)))));
        return new Classificacao(marcas, RegrasDoCampeonato.posicoes(d.getCriterio(), marcas), categorias, naCategoria);
    }

    private List<Colocado> placarDaMarca(ComunidadeDesafio d, List<ComunidadeDesafioParticipante> contados, Map<UUID, Aluno> porId,
                                         UUID alunoId, Set<UUID> nomeCompleto, List<CampeonatoTentativa> doCampeonato) {
        boolean congelado = d.getEncerradoEm() != null;
        Classificacao c = congelado ? null : classificar(d, contados, porId, doCampeonato);
        Set<UUID> comVideo = doCampeonato.stream().filter(t -> t.getVideoId() != null).map(CampeonatoTentativa::getId)
                .collect(Collectors.toSet());
        // Vídeo de quem está fora não abre ao colega (o nome fica no placar); a equipe (alunoId nulo) vê todos.
        Set<UUID> semAcesso = alunoId == null ? Set.of() : fora.porPrazoOuContrato();
        return contados.stream()
                .filter(p -> congelado ? p.getPosicao() != null : c.marcas().containsKey(p.getAlunoId()))
                .map(p -> {
                    UUID quem = p.getAlunoId();
                    Aluno a = porId.get(quem);
                    boolean voce = quem.equals(alunoId);
                    RegrasDoCampeonato.Marca m = congelado
                            ? new RegrasDoCampeonato.Marca(p.getMarcaTentativaId(), p.getMarcaCargaKg(), p.getMarcaRepeticoes())
                            : c.marcas().get(quem);
                    boolean video = comVideo.contains(m.tentativaId())
                            && (alunoId == null || voce || (p.isMostrarVideo() && a.isAtivo() && !a.isAnonimizado()
                                    && a.getAcessoDesativadoMotivo() == null && !semAcesso.contains(quem)));
                    return new Colocado(congelado ? p.getPosicao() : c.geral().get(quem), nome(a, !nomeCompleto.contains(quem)), null,
                            voce, m.cargaKg(), m.repeticoes(), congelado ? p.getCategoria() : c.categorias().get(quem),
                            congelado ? p.getPosicaoCategoria() : c.naCategoria().get(quem), video ? m.tentativaId() : null);
                })
                .sorted(ORDEM_DO_PLACAR)
                .toList();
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
                        p.getAlunoId().equals(alunoId), null, null, null, null, null))
                .sorted(ORDEM_DO_PLACAR)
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

    /**
     * Só quem lê registros ({@code REGISTRO_LER}), depois do corte e dos alunos cujo nome completo o membro vê: os treinos sem o
     * horário da conclusão, que ficaram fora do placar. A lista é a do fechamento do resultado (até ele, a de agora).
     */
    private List<ParaConferir> paraConferir(ComunidadeDesafio d, List<ComunidadeDesafioParticipante> quem, Map<UUID, Aluno> porId,
                                            Set<UUID> nomeCompleto) {
        if (quem.isEmpty() || Instant.now().isBefore(d.sincronizaAte())) {
            return List.of();
        }
        List<UUID> ids = quem.stream().map(ComunidadeDesafioParticipante::getAlunoId).filter(nomeCompleto::contains).toList();
        Instant fechadoEm = d.getEncerradoEm() == null ? Instant.now() : d.getEncerradoEm();
        return doPeriodo(quem, sessoes.semComprovacaoEm(ids, d.getInicio(), d.getFim(), d.sincronizaAte(), fechadoEm)).stream()
                .collect(Collectors.toMap(s -> s.getAlunoId() + " " + identidade(s), Function.identity(), (a, b) -> a)).values()
                .stream()
                .map(s -> new ParaConferir(porId.get(s.getAlunoId()).getNome(), s.getData()))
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

    /** Na turma hoje: ativo, não anonimizado, no desafio de grupo ainda no grupo e, na Marca, maior de idade. */
    static boolean elegivel(ComunidadeDesafio d, Aluno a) {
        return a.isAtivo() && !a.isAnonimizado() && (d.getPodId() == null || d.getPodId().equals(a.getPodId()))
                && (!d.ehMarca() || RegrasDoPerfil.maiorDeIdade(a.getDataNascimento(), hoje()));
    }

    /** A mensagem fala da regra, nunca da idade de quem pede. */
    static void exigirMaioridade(Aluno a) {
        if (!RegrasDoPerfil.maiorDeIdade(a.getDataNascimento(), hoje())) {
            throw new ConflictException("Para participar, é preciso ter 18 anos ou mais e a data de nascimento no cadastro. "
                    + "Fale com seu treinador.", "CAMPEONATO_SO_MAIORES");
        }
    }

    private Map<UUID, Aluno> alunosDe(List<ComunidadeDesafioParticipante> lista) {
        return alunos.findAllById(lista.stream().map(ComunidadeDesafioParticipante::getAlunoId).distinct().toList()).stream()
                .collect(Collectors.toMap(Aluno::getId, Function.identity()));
    }

    private Aluno aluno(UUID id) {
        return alunos.findById(id).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    static boolean visivel(ComunidadeDesafio d, Aluno a) {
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
        ComunidadeDesafio.Tipo tipo = limpo(r.tipo()).isEmpty() ? ComunidadeDesafio.Tipo.CONSTANCIA
                : da(ComunidadeDesafio.Tipo.values(), r.tipo());
        boolean marca = tipo == ComunidadeDesafio.Tipo.MARCA;
        conferir(erros, "titulo", titulo, TITULO_MAXIMO, true);
        conferir(erros, "descricao", descricao, DESCRICAO_MAXIMA, marca);
        conferir(erros, "premio", premio, TEXTO_MAXIMO, true);
        conferir(erros, "empate", empate, TEXTO_MAXIMO, !marca);
        if (tipo == null) {
            erros.add(new ApiError.FieldError("tipo", "Escolha constância ou marca."));
        }
        RegrasDoCampeonato.Criterio criterio = marca ? da(RegrasDoCampeonato.Criterio.values(), r.criterio()) : null;
        boolean porRepeticoes = criterio == RegrasDoCampeonato.Criterio.REPETICOES;
        Integer maximas = !marca ? null
                : r.tentativasMaximas() == null ? Integer.valueOf(RegrasDoCampeonato.TENTATIVAS_PADRAO) : r.tentativasMaximas();
        if (marca) {
            if (r.exercicioId() == null) {
                erros.add(new ApiError.FieldError("exercicioId", "Escolha o exercício."));
            }
            if (criterio == null) {
                erros.add(new ApiError.FieldError("criterio", "Escolha o que vale: maior carga ou mais repetições."));
            }
            if (porRepeticoes && !RegrasDoCampeonato.cargaValida(r.cargaDefinidaKg())) {
                erros.add(new ApiError.FieldError("cargaDefinidaKg", "Informe a carga em kg, de 0 a 999,99."));
            }
            if (maximas < 1 || maximas > RegrasDoCampeonato.TENTATIVAS_MAXIMO) {
                erros.add(new ApiError.FieldError("tentativasMaximas", "Use de 1 a " + RegrasDoCampeonato.TENTATIVAS_MAXIMO + "."));
            }
        }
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
        String exercicio = !marca ? null : exercicios.findById(r.exercicioId()).filter(Exercicio::isAtivo).map(Exercicio::getNome)
                .orElseThrow(() -> new NaoEncontradoException("Exercício não encontrado."));
        d.preencher(titulo, descricao.isEmpty() ? null : descricao, premio, empate, r.inicio(), r.fim(), r.podId());
        d.preencherMarca(tipo, marca ? r.exercicioId() : null, exercicio, criterio, porRepeticoes ? r.cargaDefinidaKg() : null, maximas,
                marca && Boolean.TRUE.equals(r.placarEscondido()), marca && Boolean.TRUE.equals(r.separaPorSexo()));
    }

    /** O valor do enum com aquele nome, ou nulo. */
    private static <E extends Enum<E>> E da(E[] valores, String nome) {
        for (E e : valores) {
            if (e.name().equals(nome)) {
                return e;
            }
        }
        return null;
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
        return new ValidacaoException("Confira o campeonato.", "DESAFIO_INVALIDO", erros);
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }
}
