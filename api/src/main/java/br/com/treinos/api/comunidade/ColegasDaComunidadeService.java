package br.com.treinos.api.comunidade;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.ColegaDaComunidade;
import br.com.treinos.api.alunos.FotoPerfilService;
import br.com.treinos.api.alunos.VotanteDaComunidade;
import br.com.treinos.api.gamificacao.ConquistaAluno;
import br.com.treinos.api.gamificacao.ConquistaAlunoRepository;
import br.com.treinos.api.gamificacao.GamificacaoDtos.PatenteDto;
import br.com.treinos.api.gamificacao.regras.EstiloDoElo;
import br.com.treinos.api.gamificacao.GamificacaoService;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.Familia;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.AtividadeRecente;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ColegaDaLista;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ConquistaRecente;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ConquistaDoColega;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ConquistaDoPerfil;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ConquistaResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DestaqueDoPerfil;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.PaginaDeColegas;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.MedalhaResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.PerfilResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.RecordeDisponivel;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.RecordeDoColega;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.RedesDoColega;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Os colegas na comunidade (V070; plano {@code perfil-estilo-steam}, passos 4 a 6): perfil, foto e lista de quem não reservou o
 * perfil. {@code autorId} é o id de usuário que o mural expõe. Equipe, inexistente, de outra consultoria e quem está fora
 * ({@link ForaDaComunidade}) dão
 * o mesmo 404 ({@link #NAO_ENCONTRADO}); na foto, o perfil reservado e a falta de foto também (a resposta não distingue). A
 * data de nascimento decide a reserva aqui dentro e nunca sai. Só leitura. Patente e emblemas vêm prontos da gamificação (nunca
 * a família Diário para o colega; o XP, só o do ranking em vigor e quando o dono e quem olha participam); com ela desligada na
 * consultoria, não saem.
 */
@Service
public class ColegasDaComunidadeService {

    /** A mesma mensagem em toda recusa (perfil e foto): o corpo do 404 não distingue o motivo. */
    static final String NAO_ENCONTRADO = "Perfil não encontrado.";
    private static final int TAMANHO_DA_PAGINA = 30;
    private static final int TAMANHO_MAXIMO = 100;

    private final AlunoRepository alunos;
    private final SessaoConcluidaRepository sessoes;
    private final ConquistaAlunoRepository conquistas;
    private final FotoPerfilService fotos;
    private final PerfilDoAlunoService perfis;
    private final GamificacaoService gamificacao;
    private final CampeonatoMedalhaRepository medalhas;
    private final ForaDaComunidade fora;

    public ColegasDaComunidadeService(AlunoRepository alunos, SessaoConcluidaRepository sessoes, ConquistaAlunoRepository conquistas,
                                      FotoPerfilService fotos, PerfilDoAlunoService perfis,
                                      GamificacaoService gamificacao, CampeonatoMedalhaRepository medalhas, ForaDaComunidade fora) {
        this.fora = fora;
        this.medalhas = medalhas;
        this.alunos = alunos;
        this.sessoes = sessoes;
        this.conquistas = conquistas;
        this.fotos = fotos;
        this.perfis = perfis;
        this.gamificacao = gamificacao;
    }

    /**
     * Perfil de um aluno ativo da mesma consultoria. Reservado (e não é o próprio aluno): só o nome (já montado) e {@code reservado}.
     * Senão traz a patente, emblemas, destaques, cor, moldura, foto (só se tem), atividade (só datas), semanas seguidas, XP e posição
     * (só com os dois no ranking), recordes de carga (todos, e os até 3 em destaque) e, só se o dono ligou a opção em Meus dados e é maior de idade (ou é o próprio aluno), as redes preenchidas (V129). De um menor,
     * sem data de nascimento ou que ainda não viu o aviso do ranking, o colega não recebe semanas seguidas, XP, posição nem a
     * escolha dos destaques, e os recordes param nas 10 maiores cargas. Quem está fora
     * ({@link ForaDaComunidade}) não tem perfil (404). O filtro é daqui, nunca da tela.
     */
    @Transactional(readOnly = true)
    public PerfilResponse perfil(UUID autorId, UsuarioAutenticado eu) {
        Aluno aluno = exigirColega(autorId);
        boolean ehVoce = autorId.equals(eu.usuarioId());
        // Rota só de aluno: o nome sai montado pela escolha do colega e o apelido, que já entrou nele, não vai à parte.
        String nome = NomeExibido.paraColegas(aluno.getExibicaoDoNome(), aluno.getNome(), aluno.getApelido());
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        boolean reservado = RegrasDoPerfil.reservadoEfetivo(aluno.getPerfilReservado(), aluno.getDataNascimento(), hoje);
        if (!RegrasDoPerfil.mostraTudo(ehVoce, reservado)) {
            return PerfilResponse.soONome(autorId, nome, null);
        }
        int treinos = (int) sessoes.contarConcluidas(aluno.getId());
        boolean gamificada = gamificacao.configuracao().gamificacaoAtiva();
        List<ConquistaAluno> ganhas = gamificada ? visiveis(aluno, ehVoce) : List.of();
        // Só o próprio aluno recebe o id e o instante; o colega vê só o que a conquista é (o horário revelaria o uso do app).
        List<ConquistaDoPerfil> todas = ganhas.stream()
                .<ConquistaDoPerfil>map(c -> ehVoce
                        ? ConquistaResponse.de(c.getId(), emblema(c), c.getConquistadaEm())
                        : ConquistaDoColega.de(emblema(c)))
                .toList();
        var doColega = gamificada ? gamificacao.doColega(aluno.getId()) : null;
        // O que é novo no perfil (semanas seguidas, XP, posição, destaques escolhidos, mais de 10 recordes) só vai ao colega de
        // um maior de idade que viu o aviso do ranking e não o recusou; dos outros sai só o que já saía.
        boolean completo = ehVoce || (RegrasDoPerfil.maiorDeIdade(aluno.getDataNascimento(), hoje)
                && gamificacao.aceitouORanking(aluno.getId()));
        List<RecordeDisponivel> todosOsRecordes = perfis.recordesDe(aluno.getId());
        List<RecordeDisponivel> recordes = completo ? todosOsRecordes
                : todosOsRecordes.stream().limit(RegrasDoPerfil.MAXIMO_DE_RECORDES).toList();
        Map<UUID, RecordeDoColega> porExercicio = recordes.stream().collect(Collectors.toMap(RecordeDisponivel::exercicioId,
                r -> new RecordeDoColega(r.nome(), r.carga())));
        List<RecordeDoColega> maisFortes = RegrasDoPerfil.maisFortes(completo ? aluno.getPerfilRecordes() : List.of(),
                recordes.stream().map(RecordeDisponivel::exercicioId).toList()).stream().map(porExercicio::get).toList();
        return new PerfilResponse(autorId, nome, null, ehVoce, reservado, treinos,
                gamificada ? gamificacao.patentesDe(List.of(aluno.getId())).get(aluno.getId()) : null,
                todas, destaques(aluno, ganhas),
                (aluno.getPerfilCor() == null ? CorDoPerfil.PADRAO : aluno.getPerfilCor()).name(),
                (aluno.getPerfilMoldura() == null ? MolduraDoPerfil.PADRAO : aluno.getPerfilMoldura()).name(),
                fotos.temFoto(aluno.getId()), atividade(aluno, ganhas, hoje),
                recordes.stream().map(r -> porExercicio.get(r.exercicioId())).toList(),
                ehVoce || (aluno.isRedesNaComunidade() && RegrasDoPerfil.maiorDeIdade(aluno.getDataNascimento(), hoje))
                        ? RedesDoColega.de(aluno) : null,
                doColega == null ? null : doColega.temporadas(), doColega == null ? null : doColega.moldura(),
                medalhas(aluno),
                gamificada && completo ? gamificacao.semanasSeguidas(aluno.getId()) : null,
                gamificada && completo ? gamificacao.noRankingDoPerfil(aluno.getId(), eu.alunoId()) : null,
                maisFortes,
                gamificada ? gamificacao.estilosDe(List.of(aluno.getId())).get(aluno.getId()) : null);
    }

    /** As medalhas de campeonato (independem da gamificação); sem nenhuma, o campo nem sai. */
    private List<MedalhaResponse> medalhas(Aluno aluno) {
        List<MedalhaResponse> lista = medalhas.findByAlunoIdOrderByDataDescTituloAsc(aluno.getId()).stream()
                .map(m -> new MedalhaResponse(m.getTitulo(), m.getData(), m.getPosicao(), m.getCategoria())).toList();
        return lista.isEmpty() ? null : lista;
    }

    /**
     * Foto do colega. Recusa igual ao perfil e, além disso, perfil reservado e aluno sem foto dão o MESMO 404 (quem pede não
     * descobre quem reservou nem quem não tem foto). O próprio aluno sempre vê a dele.
     */
    @Transactional(readOnly = true)
    public byte[] foto(UUID autorId, UsuarioAutenticado eu) {
        Aluno aluno = exigirColega(autorId);
        if (!podeVerAFoto(autorId.equals(eu.usuarioId()), aluno.getPerfilReservado(), aluno.getDataNascimento(),
                LocalDate.now(Fuso.BRASILIA))) {
            throw new NaoEncontradoException(NAO_ENCONTRADO);
        }
        return fotos.jpegDoColega(aluno.getId()).orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADO));
    }

    /** A regra única da foto: o dono vê a dele; os outros, só se o perfil não está reservado (pela escolha ou pela idade). */
    private static boolean podeVerAFoto(boolean ehVoce, Boolean escolhaDoPerfil, LocalDate nascimento, LocalDate hoje) {
        return RegrasDoPerfil.mostraTudo(ehVoce, RegrasDoPerfil.reservadoEfetivo(escolhaDoPerfil, nascimento, hoje));
    }

    /**
     * Dos alunos votantes, os usuários cuja foto {@code quemPede} receberia em {@link #foto}: aluno ativo e não anonimizado, com
     * foto, acesso e perfil não reservado (ou o próprio). É a mesma regra da rota da foto, em lote (uma consulta de fotos);
     * equipe, quem está fora ({@link ForaDaComunidade}) e reservado ficam de fora. Quem não é aluno nem entra aqui.
     */
    @Transactional(readOnly = true)
    public Set<UUID> comFotoVisivel(java.util.Collection<VotanteDaComunidade> votantes, UUID quemPede) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Set<UUID> semAcesso = fora.porPrazoOuContrato();
        List<VotanteDaComunidade> elegiveis = votantes.stream()
                .filter(v -> v.ativo() && v.anonimizadoEm() == null && v.acessoDesativado() == null && !semAcesso.contains(v.alunoId())
                        && podeVerAFoto(v.usuarioId().equals(quemPede), v.perfilReservado(), v.dataNascimento(), hoje))
                .toList();
        Set<UUID> comFoto = fotos.comFoto(elegiveis.stream().map(VotanteDaComunidade::alunoId).toList());
        return elegiveis.stream().filter(v -> comFoto.contains(v.alunoId())).map(VotanteDaComunidade::usuarioId)
                .collect(Collectors.toSet());
    }

    /**
     * Quem não reservou o perfil, sem o próprio aluno, por nome (sem acento) e id, paginado. Decisão: a reserva e a idade se
     * decidem em memória pela mesma regra pura do perfil ({@code RegrasDoPerfil}), sobre uma consulta só dos colegas ativos da
     * consultoria (a foto da página vem agrupada); assim {@code total} conta só os visíveis e a data de nascimento não passa de um
     * record interno. A patente sai do total gravado, numa consulta só para a página. shortcut: carrega todos os colegas ativos da consultoria a cada
     * página, trocar por filtro na consulta se uma consultoria passar de alguns milhares de alunos ativos.
     */
    @Transactional(readOnly = true)
    public PaginaDeColegas listar(UsuarioAutenticado eu, Integer pagina, Integer tamanho) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        // Ordena pelo nome que o colega escolheu mostrar: ordenar pelo completo diria a ordem dos sobrenomes.
        record Linha(ColegaDaComunidade colega, String nome) {}
        Set<UUID> semAcesso = fora.porPrazoOuContrato();
        List<Linha> visiveis = alunos.colegasDaComunidade(eu.usuarioId()).stream()
                .filter(c -> !semAcesso.contains(c.alunoId()))
                .filter(c -> !RegrasDoPerfil.reservadoEfetivo(c.perfilReservado(), c.dataNascimento(), hoje))
                .map(c -> new Linha(c, NomeExibido.paraColegas(c.exibicaoDoNome(), c.nome(), c.apelido())))
                .sorted(Comparator.comparing((Linha l) -> Buscas.semAcento(l.nome())).thenComparing(l -> l.colega().alunoId()))
                .toList();
        int tam = tamanho == null ? TAMANHO_DA_PAGINA : Math.max(1, Math.min(tamanho, TAMANHO_MAXIMO));
        long inicio = (long) Math.max(0, pagina == null ? 0 : pagina) * tam;
        List<Linha> doIntervalo = inicio >= visiveis.size() ? List.of()
                : visiveis.subList((int) inicio, (int) Math.min(visiveis.size(), inicio + tam));
        List<UUID> ids = doIntervalo.stream().map(l -> l.colega().alunoId()).toList();
        Set<UUID> comFoto = fotos.comFoto(ids);
        boolean gamificada = gamificacao.configuracao().gamificacaoAtiva();
        Map<UUID, PatenteDto> patentes = gamificada ? gamificacao.patentesDe(ids) : Map.of();
        Map<UUID, EstiloDoElo> estilos = gamificada ? gamificacao.estilosDe(ids) : Map.of();
        return new PaginaDeColegas(doIntervalo.stream()
                .map(l -> new ColegaDaLista(l.colega().usuarioId(), l.nome(), null,
                        patentes.get(l.colega().alunoId()),
                        comFoto.contains(l.colega().alunoId()), estilos.get(l.colega().alunoId())))
                .toList(), visiveis.size());
    }

    private Aluno exigirColega(UUID autorId) {
        return alunos.findByUsuarioId(autorId)
                .filter(a -> !fora.fora(a))
                .orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADO));
    }

    /**
     * Os emblemas do catálogo. Para o colega, nunca a família Diário, e secreto só o que o dono pôs nos destaques.
     */
    private List<ConquistaAluno> visiveis(Aluno aluno, boolean ehVoce) {
        return conquistas.findByAlunoIdOrderByConquistadaEmDesc(aluno.getId()).stream()
                .filter(c -> Emblema.de(c.getTipo()).filter(e -> ehVoce || (e.familia() != Familia.DIARIO
                        && (e.familia() != Familia.SECRETO || aluno.getPerfilDestaques().contains(e.name())))).isPresent())
                .toList();
    }

    private static Emblema emblema(ConquistaAluno c) {
        return Emblema.valueOf(c.getTipo());
    }

    private static List<DestaqueDoPerfil> destaques(Aluno aluno, List<ConquistaAluno> ganhas) {
        Set<String> tipos = ganhas.stream().map(ConquistaAluno::getTipo).collect(Collectors.toSet());
        return RegrasDoPerfil.destaquesVisiveis(aluno.getPerfilDestaques(), tipos).stream()
                .map(Emblema::valueOf)
                .map(e -> new DestaqueDoPerfil(e.name(), e.titulo(), e.familia().name(), e.grau(), e.raridade().name())).toList();
    }

    private AtividadeRecente atividade(Aluno aluno, List<ConquistaAluno> ganhas, LocalDate hoje) {
        List<LocalDate> dias = sessoes.diasConcluidos(aluno.getId(), RegrasDoPerfil.inicioDaAtividade(hoje), hoje);
        List<ConquistaRecente> ultimas = ganhas.stream().limit(RegrasDoPerfil.MAXIMO_DE_CONQUISTAS_RECENTES)
                .map(c -> {
                    Emblema e = emblema(c);
                    return new ConquistaRecente(e.name(), e.titulo(), e.familia().name(), e.grau(), e.raridade().name(),
                            c.getConquistadaEm().atZone(Fuso.BRASILIA).toLocalDate());
                })
                .toList();
        return new AtividadeRecente(dias, ultimas);
    }
}
