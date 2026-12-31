package br.com.treinos.api.gamificacao;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.comunidade.ForaDaComunidade;
import br.com.treinos.api.comunidade.NomeExibido;
import br.com.treinos.api.comunidade.RegrasDoPerfil;
import br.com.treinos.api.comunidade.RegrasDoPerfil.ImpedimentoDoRanking;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.gamificacao.ConquistaAlunoRepository.Ganharam;
import br.com.treinos.api.gamificacao.GamificacaoAlunoRepository.NaExplicacao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.AlunoNaPatente;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Comemoracao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.ComemoracaoDeTemporada;
import br.com.treinos.api.gamificacao.GamificacaoDtos.DoColega;
import br.com.treinos.api.gamificacao.GamificacaoDtos.FimDeTemporada;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Historico;
import br.com.treinos.api.gamificacao.GamificacaoDtos.MolduraDaTemporada;
import br.com.treinos.api.gamificacao.GamificacaoDtos.MolduraDoColega;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Periodo;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Rank;
import br.com.treinos.api.gamificacao.GamificacaoDtos.TemporadaDoColega;
import br.com.treinos.api.gamificacao.GamificacaoDtos.TemporadaDoHistorico;
import br.com.treinos.api.gamificacao.GamificacaoDtos.TemporadaDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Configuracao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.DoAluno;
import br.com.treinos.api.gamificacao.GamificacaoDtos.EmblemaDasRegras;
import br.com.treinos.api.gamificacao.GamificacaoDtos.EmblemaDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Exportacao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Lancamento;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Novidades;
import br.com.treinos.api.gamificacao.GamificacaoDtos.PaginaDoExtrato;
import br.com.treinos.api.gamificacao.GamificacaoDtos.PatenteDasRegras;
import br.com.treinos.api.gamificacao.GamificacaoDtos.PatenteDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.PatenteNova;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Posicao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Ranking;
import br.com.treinos.api.gamificacao.GamificacaoDtos.RankingDasRegras;
import br.com.treinos.api.gamificacao.GamificacaoDtos.RankingNoPerfil;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Regras;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Resumo;
import br.com.treinos.api.gamificacao.GamificacaoDtos.SequenciaDasRegras;
import br.com.treinos.api.gamificacao.GamificacaoDtos.SequenciaDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.XpDasRegras;
import br.com.treinos.api.gamificacao.regras.Calculo;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.EstiloDoElo;
import br.com.treinos.api.gamificacao.regras.Familia;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.gamificacao.regras.Raridade;
import br.com.treinos.api.gamificacao.regras.Temporada;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import br.com.plataforma.comum.web.ApiError;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** O que o aluno e o treinador leem e escolhem na gamificação. Quem chama já decidiu de qual aluno é (sessão ou permissão). */
@Service
@Transactional
public class GamificacaoService {

    private static final int POR_PAGINA = 30;
    private static final int PRIMEIROS = 10;
    /** O ranking do mês soma todo o extrato ({@code rankingDoPeriodo}), inclusive o XP dos emblemas. */
    private static final boolean XP_DE_EMBLEMA_CONTA_NO_RANKING = true;

    private final AlunoRepository alunos;
    private final ConsultoriaRepository consultorias;
    private final MotorDeGamificacao motor;
    private final LeitorDeFatos leitor;
    private final GamificacaoAlunoRepository estados;
    private final ConquistaAlunoRepository conquistas;
    private final XpLancamentoRepository extrato;
    private final Auditoria auditoria;
    private final AlunosDoEscopo escopo;
    private final TemporadaAlunoRepository temporadas;
    private final RelogioDaGamificacao relogio;
    private final ForaDaComunidade fora;

    public GamificacaoService(AlunoRepository alunos, ConsultoriaRepository consultorias, MotorDeGamificacao motor,
                              LeitorDeFatos leitor, GamificacaoAlunoRepository estados, ConquistaAlunoRepository conquistas,
                              XpLancamentoRepository extrato, Auditoria auditoria, AlunosDoEscopo escopo,
                              TemporadaAlunoRepository temporadas, RelogioDaGamificacao relogio, ForaDaComunidade fora) {
        this.alunos = alunos;
        this.consultorias = consultorias;
        this.motor = motor;
        this.leitor = leitor;
        this.estados = estados;
        this.conquistas = conquistas;
        this.extrato = extrato;
        this.auditoria = auditoria;
        this.escopo = escopo;
        this.temporadas = temporadas;
        this.relogio = relogio;
        this.fora = fora;
    }

    public Resumo resumo(UUID alunoId) {
        Aluno aluno = aluno(alunoId);
        Consultoria consultoria = consultoria();
        GamificacaoAluno estado = estado(alunoId);
        Instant agora = relogio.agora();
        LocalDate hoje = LeitorDeFatos.dia(agora);
        Temporada atual = relogio.atual(agora);
        long xp = estado.xpEm(atual);
        PatenteDto patente = PatenteDto.de(xp, atual.escala());
        boolean pode = podeParticipar(aluno);
        boolean participa = pode && !estado.isForaDoRanking();
        boolean rankingAtivo = consultoria.isGamificacaoAtiva() && consultoria.isRankingAtivo();
        return new Resumo(consultoria.isGamificacaoAtiva(), rankingAtivo, xp,
                patente, patente.proximo() == null ? null : PatenteDto.de(patente.proximo(), atual.escala()),
                new SequenciaDto(estado.getSequenciaAtual(), estado.getSequenciaMaior(), estado.getFolgas()),
                participa, pode, estado.isAvisarEmblemas(), modo(atual), TemporadaDto.de(atual, hoje),
                moldura(estado, atual, agora), impedimento(aluno.getDataNascimento(), aluno.getPerfilReservado()),
                rankingAtivo && participa && estado.getRankingAvisadoEm() == null,
                EstiloDoElo.efetivo(estado.getEstiloDoElo(), consultoria.getElosDesligados()),
                EstiloDoElo.liberados(consultoria.getElosDesligados()));
    }

    /** Só o liberado pela consultoria; o Lapidado vale sempre, inclusive com a gamificação desligada. */
    public void usarEstiloDoElo(UUID alunoId, EstiloDoElo estilo) {
        aluno(alunoId);
        Consultoria consultoria = consultoria();
        if (estilo != EstiloDoElo.LAPIDADO
                && (!consultoria.isGamificacaoAtiva() || consultoria.getElosDesligados().contains(estilo))) {
            throw new ValidacaoException("Este estilo de elo não está disponível.", "ESTILO_DO_ELO_INDISPONIVEL",
                    List.of(new ApiError.FieldError("estilo", "Este estilo de elo não está disponível.")));
        }
        estado(alunoId).usarEstiloDoElo(estilo);
    }

    /** O catálogo inteiro com o que já foi ganho e o progresso; com a gamificação desligada, vazio. */
    public List<EmblemaDto> emblemas(UUID alunoId) {
        Aluno aluno = aluno(alunoId);
        if (!consultoria().isGamificacaoAtiva()) {
            return List.of();
        }
        estado(alunoId);
        Map<Emblema, Instant> ganhos = ganhos(alunoId);
        Instant agora = relogio.agora();
        LocalDate hoje = LeitorDeFatos.dia(agora);
        Temporada atual = relogio.atual(agora);
        Calculo.Resultado resultado = Calculo.calcular(leitor.ler(aluno, hoje), hoje);
        List<EmblemaDto> lista = new ArrayList<>();
        for (Emblema e : Emblema.values()) {
            Instant quando = ganhos.get(e);
            lista.add(quando == null && e.familia() == Familia.SECRETO ? EmblemaDto.oculto(e, xpDo(e, atual))
                    : EmblemaDto.de(e, xpDo(e, atual), quando, resultado.progresso(e)));
        }
        return lista;
    }

    /** O que o treinador vê na ficha. A família Diário (dieta e água) só com a permissão de dado sensível. */
    public DoAluno doAluno(UUID alunoId, boolean sensivel) {
        List<EmblemaDto> emblemas = emblemas(alunoId).stream()
                .filter(e -> sensivel || !Familia.DIARIO.name().equals(e.familia())).toList();
        return new DoAluno(resumo(alunoId), emblemas, temporadas(alunoId));
    }

    /** O histórico do aluno; com a gamificação desligada, vazio. */
    public Historico temporadas(UUID alunoId) {
        aluno(alunoId);
        if (!consultoria().isGamificacaoAtiva()) {
            return new Historico(null, List.of());
        }
        estado(alunoId);
        Instant agora = relogio.agora();
        Temporada atual = relogio.atual(agora);
        List<TemporadaDoHistorico> todas = temporadas.findByAlunoIdOrderByTemporadaDesc(alunoId).stream()
                .map(l -> historico(l, agora)).toList();
        // Empate de patente e divisão (a I vale mais que a III): fica a mais nova.
        Comparator<TemporadaDoHistorico> porRank = Comparator
                .comparing((TemporadaDoHistorico t) -> Patente.valueOf(t.rank().codigo()))
                .thenComparingInt(t -> t.rank().divisao() == null ? 0 : -t.rank().divisao());
        return new Historico(todas.stream().max(porRank).orElse(null),
                todas.stream().filter(t -> t.codigo() != atual.codigo()).toList());
    }

    /** A tela de fim de temporada: devolve só à chamada que a marcou como vista (dois aparelhos entram em fila). */
    public ComemoracaoDeTemporada comemorarTemporada(UUID alunoId) {
        travar(alunoId);
        GamificacaoAluno estado = consultoria().isGamificacaoAtiva() ? estados.findById(alunoId).orElse(null) : null;
        FimDeTemporada fim = estado == null ? null : fimDeTemporada(estado, relogio.agora());
        if (fim != null) {
            estado.verTemporada(fim.encerrada().codigo());
        }
        return new ComemoracaoDeTemporada(fim);
    }

    public void usarMolduraDaTemporada(UUID alunoId, boolean usar) {
        aluno(alunoId);
        GamificacaoAluno estado = estado(alunoId);
        Instant agora = relogio.agora();
        if (usar && (!consultoria().isGamificacaoAtiva() || moldura(estado, relogio.atual(agora), agora) == null)) {
            throw new ValidacaoException("A moldura é a do elo da temporada anterior.", "MOLDURA_INDISPONIVEL",
                    List.of(new ApiError.FieldError("usar", "Ainda não há temporada anterior encerrada.")));
        }
        estado.usarMolduraDeTemporada(usar);
    }

    /** O que os colegas veem, sem XP. Quem chama já decidiu que o perfil é visível e que a gamificação está ligada. */
    @Transactional(readOnly = true)
    public DoColega doColega(UUID alunoId) {
        Instant agora = relogio.agora();
        Temporada atual = relogio.atual(agora);
        List<TemporadaDoColega> lista = temporadas.findByAlunoIdOrderByTemporadaDesc(alunoId).stream()
                .filter(l -> l.getTemporada() != atual.codigo())
                .map(l -> new TemporadaDoColega(l.getTemporada(), Temporada.de(l.getTemporada()).nome(), rank(l)))
                .toList();
        MolduraDoColega moldura = estados.findById(alunoId).map(e -> moldura(e, atual, agora))
                .filter(MolduraDaTemporada::emUso).map(m -> new MolduraDoColega(m.temporada(), m.rank())).orElse(null);
        return new DoColega(lista.isEmpty() ? null : lista, moldura);
    }

    public PaginaDoExtrato extrato(UUID alunoId, int pagina) {
        aluno(alunoId);
        if (!consultoria().isGamificacaoAtiva()) {
            return new PaginaDoExtrato(List.of(), false);
        }
        // Nas temporadas, o extrato é o da atual: o que veio antes está no histórico.
        Temporada atual = relogio.atual(relogio.agora());
        var fatia = extrato.findByAlunoIdAndDataGreaterThanEqualOrderByDataDescChaveAsc(alunoId,
                atual.ehPre() ? LocalDate.EPOCH : atual.inicio(), PageRequest.of(Math.max(0, pagina), POR_PAGINA));
        return new PaginaDoExtrato(fatia.getContent().stream().map(GamificacaoService::lancamento).toList(), fatia.hasNext());
    }

    public Novidades novidades(UUID alunoId) {
        aluno(alunoId);
        if (!consultoria().isGamificacaoAtiva()) {
            return new Novidades(List.of(), List.of(), false, null, null);
        }
        GamificacaoAluno estado = estado(alunoId);
        Instant agora = relogio.agora();
        Temporada atual = relogio.atual(agora);
        List<EmblemaDto> novos = conquistas.findByAlunoIdOrderByConquistadaEmDesc(alunoId).stream()
                .filter(c -> c.getVistoEm() == null)
                .flatMap(c -> Emblema.de(c.getTipo())
                        .map(e -> EmblemaDto.de(e, xpDo(e, atual), c.getConquistadaEm(), e.alvo())).stream())
                .toList();
        List<Lancamento> hoje = extrato.findByAlunoIdAndData(alunoId, LeitorDeFatos.dia(agora)).stream()
                .map(GamificacaoService::lancamento).toList();
        return new Novidades(novos, hoje, estado.isConquistasAtualizadas(), patenteNova(estado, atual),
                fimDeTemporada(estado, agora));
    }

    public void marcarVistas(UUID alunoId) {
        aluno(alunoId);
        Instant agora = Instant.now();
        conquistas.findByAlunoIdOrderByConquistadaEmDesc(alunoId).stream().filter(c -> c.getVistoEm() == null)
                .forEach(c -> c.ver(agora));
        estados.findById(alunoId).ifPresent(e -> e.marcarConquistasAtualizadas(false));
    }

    /**
     * Reserva a comemoração da patente antes de o app mostrá-la: devolve a patente só à chamada que subiu o visto, do mesmo XP
     * que marcou. Trava o aluno como o motor, então dois aparelhos entram em fila.
     */
    public Comemoracao comemorarPatente(UUID alunoId) {
        travar(alunoId);
        GamificacaoAluno estado = consultoria().isGamificacaoAtiva() ? estados.findById(alunoId).orElse(null) : null;
        Temporada atual = relogio.atual(relogio.agora());
        PatenteNova nova = estado == null ? null : patenteNova(estado, atual);
        if (nova != null) {
            estado.verPatente(estado.xpEm(atual), atual);
        }
        return new Comemoracao(nova);
    }

    private void travar(UUID alunoId) {
        var unused = alunos.buscarParaAlterar(alunoId).filter(a -> !a.isAnonimizado())
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private static PatenteNova patenteNova(GamificacaoAluno estado, Temporada atual) {
        long xp = estado.xpEm(atual);
        Long vista = estado.vistaEm(atual);
        PatenteDto para = PatenteDto.de(xp, atual.escala());
        if (vista == null || para.inicio() <= vista) {
            return null;
        }
        return new PatenteNova(PatenteDto.de(vista, atual.escala()), para,
                para.proximo() == null ? null : PatenteDto.de(para.proximo(), atual.escala()), xp);
    }

    /** O fim da temporada encerrada mais nova em que o aluno treinou, se ainda não visto. */
    private FimDeTemporada fimDeTemporada(GamificacaoAluno estado, Instant agora) {
        LocalDate hoje = LeitorDeFatos.dia(agora);
        Temporada atual = relogio.atual(agora);
        if (atual.ehPre()) {
            return null;
        }
        int vista = estado.getTemporadaVista() == null ? 0 : estado.getTemporadaVista();
        return temporadas.findByAlunoIdOrderByTemporadaDesc(estado.getAlunoId()).stream()
                .filter(l -> Temporada.de(l.getTemporada()).encerrada(agora))
                .findFirst()
                .filter(l -> l.getTemporada() > vista)
                .map(l -> new FimDeTemporada(historico(l, agora), TemporadaDto.de(atual, hoje)))
                .orElse(null);
    }

    private MolduraDaTemporada moldura(GamificacaoAluno estado, Temporada atual, Instant agora) {
        Temporada anterior = atual.anterior();
        if (anterior == null || !anterior.encerrada(agora)) {
            return null;
        }
        return temporadas.findByAlunoIdAndTemporada(estado.getAlunoId(), anterior.codigo())
                .map(l -> new MolduraDaTemporada(anterior.nome(), rank(l), estado.isMolduraDeTemporada()))
                .orElse(null);
    }

    private static Rank rank(TemporadaAluno l) {
        return Rank.de(l.getPatente(), l.getDivisao());
    }

    private static TemporadaDoHistorico historico(TemporadaAluno l, Instant agora) {
        Temporada t = Temporada.de(l.getTemporada());
        return new TemporadaDoHistorico(t.codigo(), t.nome(), t.inicio(), t.fim(), rank(l), l.getXp(), l.getSemanasCumpridas(),
                l.getTreinos(), l.getRecordes(), t.encerrada(agora));
    }

    public Ranking ranking(UUID alunoId, String pedido, String mes) {
        Aluno aluno = aluno(alunoId);
        Instant agora = relogio.agora();
        LocalDate hoje = LeitorDeFatos.dia(agora);
        Temporada atual = relogio.atual(agora);
        Periodo periodo = periodo(pedido);
        YearMonth doMes = mes(mes, hoje);
        String rotulo = periodo == Periodo.TEMPORADA ? null : doMes.toString();
        Consultoria consultoria = consultoria();
        boolean ativo = consultoria.isGamificacaoAtiva() && consultoria.isRankingAtivo();
        boolean pode = podeParticipar(aluno);
        boolean participa = participa(aluno);
        ImpedimentoDoRanking impedimento = impedimento(aluno.getDataNascimento(), aluno.getPerfilReservado());
        if (!ativo || !participa) {
            return new Ranking(rotulo, ativo, participa, pode, List.of(), null, periodo, impedimento, atual.ehPre());
        }
        List<Colocado> classificados = classificacao(periodo, atual, doMes, alunoId);
        List<Colocado> mostrados = new ArrayList<>(classificados.subList(0, Math.min(PRIMEIROS, classificados.size())));
        classificados.stream().skip(PRIMEIROS).filter(c -> c.aluno().alunoId().equals(alunoId)).forEach(mostrados::add);
        List<UUID> ids = mostrados.stream().map(c -> c.aluno().alunoId()).toList();
        Map<UUID, PatenteDto> elos = patentesDe(ids);
        Map<UUID, EstiloDoElo> estilos = estilosDe(ids);
        List<Posicao> linhas = mostrados.stream().map(c -> {
            var p = c.aluno();
            PatenteDto elo = elos.get(p.alunoId());
            return new Posicao(c.posicao(), NomeExibido.paraColegas(p.exibicaoDoNome(), p.nome(), p.apelido()), p.pontos(),
                    p.alunoId().equals(alunoId), p.usuarioId(), new Rank(elo.codigo(), elo.nome(), elo.divisao()),
                    estilos.get(p.alunoId()));
        }).toList();
        return new Ranking(rotulo, true, true, true, linhas.subList(0, Math.min(PRIMEIROS, linhas.size())),
                linhas.stream().filter(Posicao::ehVoce).findFirst().orElse(null), periodo, null, atual.ehPre());
    }

    /**
     * O XP e a posição do dono do perfil no ranking da temporada (ou da Pré-temporada), pela mesma conta
     * do ranking. Nulo com o ranking desligado, se o dono não participa ou se quem olha (e não é o dono) não participa; ao
     * colega, nulo também enquanto o dono não viu o aviso.
     */
    @Transactional(readOnly = true)
    public RankingNoPerfil noRankingDoPerfil(UUID donoId, UUID quemOlhaId) {
        Consultoria consultoria = consultoria();
        if (!consultoria.isGamificacaoAtiva() || !consultoria.isRankingAtivo() || !participa(aluno(donoId))
                || (!donoId.equals(quemOlhaId) && (!avisadoDoRanking(donoId) || !participa(aluno(quemOlhaId))))) {
            return null;
        }
        Instant agora = relogio.agora();
        Temporada atual = relogio.atual(agora);
        return classificacao(Periodo.TEMPORADA, atual, YearMonth.from(LeitorDeFatos.dia(agora)), quemOlhaId).stream()
                .filter(c -> c.aluno().alunoId().equals(donoId)).findFirst()
                .map(c -> new RankingNoPerfil(Periodo.TEMPORADA, c.aluno().pontos(), c.posicao(), atual.ehPre()))
                .orElse(new RankingNoPerfil(Periodo.TEMPORADA, 0, null, atual.ehPre()));
    }

    /** O aluno já viu o aviso do ranking: só então os colegas o veem no ranking e no perfil completo. */
    @Transactional(readOnly = true)
    public boolean avisadoDoRanking(UUID alunoId) {
        return estados.findById(alunoId).map(e -> e.getRankingAvisadoEm() != null).orElse(false);
    }

    /** Viu o aviso e não saiu do ranking: só então o colega recebe o que o perfil ganhou com ele. Quem recusa volta ao de antes. */
    @Transactional(readOnly = true)
    public boolean aceitouORanking(UUID alunoId) {
        return estados.findById(alunoId).map(e -> e.getRankingAvisadoEm() != null && !e.isForaDoRanking()).orElse(false);
    }

    /** As semanas seguidas já gravadas; sem linha, zero. Só leitura (não recalcula). */
    @Transactional(readOnly = true)
    public int semanasSeguidas(UUID alunoId) {
        return estados.findById(alunoId).map(GamificacaoAluno::getSequenciaAtual).orElse(0);
    }

    private record Colocado(GamificacaoAlunoRepository.NoPeriodo aluno, int posicao) {
    }

    /** Como {@code quemOlhaId} vê: os colegas que já viram o aviso e ele mesmo. O filtro vem antes da numeração, sem buraco. */
    private List<Colocado> classificacao(Periodo periodo, Temporada atual, YearMonth doMes, UUID quemOlhaId) {
        boolean daTemporada = periodo == Periodo.TEMPORADA;
        // A Pré-temporada não tem começo: soma tudo, como o elo.
        LocalDate de = daTemporada ? atual.ehPre() ? LocalDate.EPOCH : atual.inicio() : doMes.atDay(1);
        LocalDate ate = daTemporada ? atual.fim() : doMes.atEndOfMonth();
        // No mês em que as temporadas começam não se somam as duas regras.
        if (!atual.ehPre() && de.isBefore(Temporada.INICIO) && !ate.isBefore(Temporada.INICIO)) {
            de = Temporada.INICIO;
        }
        Set<UUID> semAcesso = fora.porPrazoOuContrato();
        var elegiveis = estados.rankingDoPeriodo(de, ate, quemOlhaId).stream()
                .filter(p -> !semAcesso.contains(p.alunoId()) && impedimento(p.dataNascimento(), p.perfilReservado()) == null)
                .sorted(Comparator.comparing(GamificacaoAlunoRepository.NoPeriodo::pontos).reversed()
                        .thenComparing(p -> p.alunoId()))
                .toList();
        List<Colocado> classificados = new ArrayList<>(elegiveis.size());
        int posicao = 0;
        for (int i = 0; i < elegiveis.size(); i++) {
            // Empate divide a posição: só muda quando os pontos mudam.
            if (i == 0 || !elegiveis.get(i).pontos().equals(elegiveis.get(i - 1).pontos())) {
                posicao = i + 1;
            }
            classificados.add(new Colocado(elegiveis.get(i), posicao));
        }
        return classificados;
    }

    /** Menor de idade (ou sem data de nascimento) e perfil reservado nunca participam. A escolha não conta como aviso visto. */
    public void participar(UUID alunoId, boolean participa) {
        Aluno aluno = aluno(alunoId);
        if (participa && !podeParticipar(aluno)) {
            throw new ValidacaoException("O ranking é só para maiores de idade com o perfil visível.", "RANKING_INDISPONIVEL",
                    List.of(new ApiError.FieldError("participa", "O ranking é só para maiores de idade com o perfil visível.")));
        }
        estado(alunoId).participar(participa);
    }

    /**
     * O único lugar que grava o aviso visto: o app chama quando a tela do aviso aparece para o próprio aluno. Só grava com o
     * aviso pendente: quem ainda não é elegível continua por avisar. Repetir não muda nada.
     */
    public void verAvisoDoRanking(UUID alunoId) {
        if (resumo(alunoId).avisoDoRanking()) {
            estado(alunoId).verAvisoDoRanking(Instant.now());
        }
    }

    public void avisar(UUID alunoId, boolean avisar) {
        aluno(alunoId);
        estado(alunoId).avisar(avisar);
    }

    @Transactional(readOnly = true)
    public Configuracao configuracao() {
        Consultoria c = consultoria();
        return configuracao(c);
    }

    public Configuracao alterarConfiguracao(Configuracao pedido) {
        Consultoria c = consultoria();
        boolean outrosEstilos = pedido.estilosDoElo() != null
                && !c.getElosDesligados().equals(Set.copyOf(EstiloDoElo.desligados(pedido.estilosDoElo())));
        if (c.isGamificacaoAtiva() != pedido.gamificacaoAtiva() || c.isRankingAtivo() != pedido.rankingAtivo() || outrosEstilos) {
            c.alterarGamificacao(pedido.gamificacaoAtiva(), pedido.rankingAtivo());
            if (outrosEstilos) {
                c.liberarEstilosDoElo(pedido.estilosDoElo());
            }
            auditoria.registrarEvento("GAMIFICACAO_CONFIGURACAO_ALTERADA", "CONSULTORIA", c.getId(),
                    "Chaves da gamificação alteradas");
        }
        return configuracao(c);
    }

    private static Configuracao configuracao(Consultoria c) {
        return new Configuracao(c.isGamificacaoAtiva(), c.isRankingAtivo(), EstiloDoElo.liberados(c.getElosDesligados()));
    }

    /**
     * As regras para a equipe, com as contagens dos alunos ativos da consultoria (com a trava "só os próprios alunos", dos
     * próprios). Vale com a gamificação desligada. Sem a permissão de ver aluno, os nomes não vão.
     * {@code semDataDeNascimento}: quantos deles ficam fora do ranking por falta da data.
     */
    @Transactional(readOnly = true)
    public Regras regrasDaEquipe(boolean veAlunos) {
        Instant agora = relogio.agora();
        LocalDate hoje = LeitorDeFatos.dia(agora);
        Temporada atual = relogio.atual(agora);
        List<NaExplicacao> todos = estados.alunosNaExplicacao();
        Set<UUID> alcance = escopo.alcancaveis(todos.stream().map(NaExplicacao::alunoId).toList());
        List<NaExplicacao> meus = todos.stream().filter(a -> alcance.contains(a.alunoId())).toList();
        Map<String, Long> ganharam = conquistas.quantosGanharam(alcance).stream()
                .collect(Collectors.toMap(Ganharam::tipo, Ganharam::alunos));
        Map<Patente, List<AlunoNaPatente>> porPatente = porPatente(meus, atual);
        Set<UUID> semAcesso = fora.porPrazoOuContrato();
        // Os que aparecem no ranking: elegíveis, não saíram e já viram o aviso.
        int participantes = (int) meus.stream().filter(a -> a.usuarioId() != null && a.rankingAvisadoEm() != null
                && !a.foraDoRanking() && !semAcesso.contains(a.alunoId()) && a.acessoDesativado() == null
                && impedimento(a.dataNascimento(), a.perfilReservado()) == null).count();
        List<PatenteDasRegras> patentes = Arrays.stream(Patente.values()).map(p -> {
            List<AlunoNaPatente> nela = porPatente.getOrDefault(p, List.of());
            return patente(p, atual, nela.size(), veAlunos ? nela : null);
        }).toList();
        List<EmblemaDasRegras> emblemas = Arrays.stream(Emblema.values())
                .map(e -> emblema(e, atual,
                        e.familia() == Familia.DIARIO ? null : ganharam.getOrDefault(e.name(), 0L).intValue()))
                .toList();
        return regras(atual, hoje, patentes, emblemas, participantes,
                (int) meus.stream().filter(a -> a.dataNascimento() == null).count());
    }

    /**
     * As regras para o aluno: sem secretos; da consultoria só quantos alunos ativos há em cada patente, sem nomes. Desligada,
     * sem patentes nem emblemas.
     */
    @Transactional(readOnly = true)
    public Regras regrasDoAluno(UUID alunoId) {
        aluno(alunoId);
        Instant agora = relogio.agora();
        LocalDate hoje = LeitorDeFatos.dia(agora);
        Temporada atual = relogio.atual(agora);
        if (!consultoria().isGamificacaoAtiva()) {
            return regras(atual, hoje, List.of(), List.of(), null, null);
        }
        Map<Patente, List<AlunoNaPatente>> porPatente = porPatente(estados.alunosNaExplicacao(), atual);
        return regras(atual, hoje, Arrays.stream(Patente.values())
                        .map(p -> patente(p, atual, porPatente.getOrDefault(p, List.of()).size(), null)).toList(),
                Arrays.stream(Emblema.values()).filter(e -> e.familia() != Familia.SECRETO)
                        .map(e -> emblema(e, atual, null)).toList(),
                null, null);
    }

    /** Quem ainda não foi calculado na temporada atual está no começo dela. */
    private static Map<Patente, List<AlunoNaPatente>> porPatente(List<NaExplicacao> alunos, Temporada atual) {
        return alunos.stream()
                .map(a -> new AlunoNaPatente(a.alunoId(), a.nome(),
                        atual.ehPre() || Integer.valueOf(atual.codigo()).equals(a.temporada()) ? a.xp() : 0))
                .collect(Collectors.groupingBy(a -> Patente.de(a.xp(), atual.escala()).patente()));
    }

    private static Regras regras(Temporada atual, LocalDate hoje, List<PatenteDasRegras> patentes, List<EmblemaDasRegras> emblemas,
                                 Integer participantes, Integer semDataDeNascimento) {
        Map<Raridade, Integer> porRaridade = new EnumMap<>(Raridade.class);
        for (Raridade r : Raridade.values()) {
            porRaridade.put(r, atual.ehPre() ? r.xp() : 0);
        }
        XpDasRegras xp = atual.ehPre()
                ? new XpDasRegras(Calculo.XP_TREINO_COMPLETO, Calculo.XP_TREINO_PARCIAL, Calculo.XP_SEMANA_CUMPRIDA,
                        Calculo.XP_RECORDE, Calculo.RECORDES_COM_XP_POR_DIA, porRaridade, null, null, null)
                : new XpDasRegras(null, null, Calculo.XP_SEMANA_CUMPRIDA, Calculo.XP_RECORDE_NA_TEMPORADA, null, porRaridade,
                        Calculo.XP_TREINOS_NA_SEMANA, Calculo.RECORDES_COM_XP_POR_SEMANA, Calculo.XP_MAXIMO_NA_SEMANA);
        return new Regras(patentes, xp,
                new SequenciaDasRegras(Calculo.TETO_DE_DIAS_SEM_DIA_FIXO, Calculo.SEMANAS_POR_FOLGA, Calculo.MAXIMO_DE_FOLGAS),
                emblemas,
                new RankingDasRegras(PRIMEIROS, atual.ehPre() && XP_DE_EMBLEMA_CONTA_NO_RANKING, participantes),
                modo(atual), TemporadaDto.de(atual, hoje), semDataDeNascimento);
    }

    private static PatenteDasRegras patente(Patente p, Temporada atual, Integer total, List<AlunoNaPatente> nela) {
        List<Patente.Degrau> degraus = p.degraus(atual.escala());
        int semanas = (int) Math.ceilDiv(degraus.getFirst().xp(),
                atual.ehPre() ? Calculo.XP_DA_SEMANA_DE_EXEMPLO : Calculo.XP_DA_SEMANA_DE_EXEMPLO_NA_TEMPORADA);
        return new PatenteDasRegras(p.name(), p.nome(), degraus, semanas, total, nela);
    }

    private static EmblemaDasRegras emblema(Emblema e, Temporada atual, Integer ganharam) {
        return new EmblemaDasRegras(e.name(), e.titulo(), e.descricao(), e.familia().name(), e.familia().nome(), e.grau(),
                e.raridade().name(), e.raridade().nome(), xpDo(e, atual), e.familia() == Familia.SECRETO,
                e.familia() == Familia.DIARIO, ganharam);
    }

    /** Patente atual de cada aluno numa consulta só (lista de colegas); quem ainda não tem linha está no começo. */
    @Transactional(readOnly = true)
    public Map<UUID, PatenteDto> patentesDe(List<UUID> alunoIds) {
        Temporada atual = relogio.atual(relogio.agora());
        Map<UUID, Long> xp = new java.util.HashMap<>();
        estados.findByAlunoIdIn(alunoIds).forEach(e -> xp.put(e.getAlunoId(), e.xpEm(atual)));
        return alunoIds.stream().distinct().collect(Collectors.toMap(id -> id,
                id -> PatenteDto.de(xp.getOrDefault(id, 0L), atual.escala())));
    }

    /** O estilo que cada aluno mostra, numa consulta só; quem não tem linha está no Lapidado. */
    @Transactional(readOnly = true)
    public Map<UUID, EstiloDoElo> estilosDe(List<UUID> alunoIds) {
        Set<EstiloDoElo> desligados = consultoria().getElosDesligados();
        Map<UUID, EstiloDoElo> escolhidos = estados.findByAlunoIdIn(alunoIds).stream()
                .collect(Collectors.toMap(GamificacaoAluno::getAlunoId, GamificacaoAluno::getEstiloDoElo));
        return alunoIds.stream().distinct().collect(Collectors.toMap(id -> id,
                id -> EstiloDoElo.efetivo(escolhidos.get(id), desligados)));
    }

    @Transactional(readOnly = true)
    public Exportacao exportar(UUID alunoId) {
        GamificacaoAluno e = estados.findById(alunoId).orElse(null);
        List<Lancamento> linhas = extrato.findByAlunoId(alunoId).stream()
                .sorted(Comparator.comparing(XpLancamento::getData).thenComparing(XpLancamento::getChave))
                .map(GamificacaoService::lancamento).toList();
        Instant agora = relogio.agora();
        List<TemporadaDoHistorico> historico = temporadas.findByAlunoIdOrderByTemporadaDesc(alunoId).stream()
                .map(l -> historico(l, agora)).toList();
        // Sem o aluno(id): anonimizado também exporta. A participação é a mesma regra do resumo.
        boolean participa = alunos.findById(alunoId).map(this::participa).orElse(false);
        return e == null ? new Exportacao(0, new SequenciaDto(0, 0, 0), participa, false, true, linhas, false, historico, null,
                        EstiloDoElo.LAPIDADO)
                : new Exportacao(e.getXpTotal(), new SequenciaDto(e.getSequenciaAtual(), e.getSequenciaMaior(), e.getFolgas()),
                        participa, e.isForaDoRanking(), e.isAvisarEmblemas(), linhas, e.isMolduraDeTemporada(), historico,
                        e.getRankingAvisadoEm(), e.getEstiloDoElo());
    }

    private static ImpedimentoDoRanking impedimento(LocalDate nascimento, Boolean perfilReservado) {
        return RegrasDoPerfil.impedimentoDoRanking(perfilReservado, nascimento, LocalDate.now(Fuso.BRASILIA));
    }

    /** Elegível ao ranking: com acesso ao app, maior, com o perfil visível e não fora ({@link ForaDaComunidade}). */
    private boolean podeParticipar(Aluno aluno) {
        return aluno.getUsuarioId() != null && impedimento(aluno.getDataNascimento(), aluno.getPerfilReservado()) == null
                && !fora.fora(aluno);
    }

    /** Elegível e não saiu. */
    private boolean participa(Aluno aluno) {
        return podeParticipar(aluno) && !estados.findById(aluno.getId()).map(GamificacaoAluno::isForaDoRanking).orElse(false);
    }

    private Map<Emblema, Instant> ganhos(UUID alunoId) {
        Map<Emblema, Instant> ganhos = new EnumMap<>(Emblema.class);
        conquistas.findByAlunoIdOrderByConquistadaEmDesc(alunoId)
                .forEach(c -> Emblema.de(c.getTipo()).ifPresent(e -> ganhos.put(e, c.getConquistadaEm())));
        return ganhos;
    }

    /** A linha do aluno; se ainda não existe ou não foi calculada na temporada atual, calcula (em silêncio) agora. */
    private GamificacaoAluno estado(UUID alunoId) {
        Temporada atual = relogio.atual(relogio.agora());
        boolean emDia = atual.ehPre() ? estados.existsById(alunoId) : estados.existsByAlunoIdAndTemporada(alunoId, atual.codigo());
        if (!emDia) {
            motor.reconciliar(alunoId, MotorDeGamificacao.Modo.REPARO);
        }
        return estados.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private static GamificacaoDtos.Modo modo(Temporada atual) {
        return atual.ehPre() ? GamificacaoDtos.Modo.PERMANENTE : GamificacaoDtos.Modo.TEMPORADA;
    }

    private static int xpDo(Emblema e, Temporada atual) {
        return atual.ehPre() ? e.xp() : 0;
    }

    private static Periodo periodo(String pedido) {
        if (pedido == null || pedido.isBlank() || "MES".equals(pedido)) {
            return Periodo.MES;
        }
        if ("TEMPORADA".equals(pedido)) {
            return Periodo.TEMPORADA;
        }
        throw new ValidacaoException("Período inválido.", "PERIODO_INVALIDO",
                List.of(new ApiError.FieldError("periodo", "Use TEMPORADA ou MES.")));
    }

    private Aluno aluno(UUID alunoId) {
        return alunos.findById(alunoId).filter(a -> !a.isAnonimizado())
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private Consultoria consultoria() {
        return consultorias.findById(TenantContext.get()).orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
    }

    private static Lancamento lancamento(XpLancamento l) {
        String emblema = "EMBLEMA".equals(l.getOrigem())
                ? Emblema.de(l.getChave().substring(l.getChave().indexOf(':') + 1)).map(Emblema::titulo).orElse(null) : null;
        return new Lancamento(l.getOrigem(), l.getPontos(), l.getData(), emblema);
    }

    private static YearMonth mes(String mes, LocalDate hoje) {
        if (mes == null || mes.isBlank()) {
            return YearMonth.from(hoje);
        }
        try {
            YearMonth periodo = YearMonth.parse(mes);
            // O parse aceita anos com sinal que o banco não representa.
            if (periodo.getYear() >= 1 && periodo.getYear() <= 9999) {
                return periodo;
            }
        } catch (DateTimeParseException e) {
            // cai na recusa abaixo
        }
        throw new ValidacaoException("Mês inválido.", "MES_INVALIDO",
                List.of(new ApiError.FieldError("mes", "Use o formato ano-mês.")));
    }
}
