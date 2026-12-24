package br.com.treinos.api.gamificacao;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.comunidade.NomeExibido;
import br.com.treinos.api.comunidade.RegrasDoPerfil;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.gamificacao.ConquistaAlunoRepository.Ganharam;
import br.com.treinos.api.gamificacao.GamificacaoAlunoRepository.NaExplicacao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.AlunoNaPatente;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Comemoracao;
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
import br.com.treinos.api.gamificacao.GamificacaoDtos.Regras;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Resumo;
import br.com.treinos.api.gamificacao.GamificacaoDtos.SequenciaDasRegras;
import br.com.treinos.api.gamificacao.GamificacaoDtos.SequenciaDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.XpDasRegras;
import br.com.treinos.api.gamificacao.regras.Calculo;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.Familia;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.gamificacao.regras.Raridade;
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

    public GamificacaoService(AlunoRepository alunos, ConsultoriaRepository consultorias, MotorDeGamificacao motor,
                              LeitorDeFatos leitor, GamificacaoAlunoRepository estados, ConquistaAlunoRepository conquistas,
                              XpLancamentoRepository extrato, Auditoria auditoria, AlunosDoEscopo escopo) {
        this.alunos = alunos;
        this.consultorias = consultorias;
        this.motor = motor;
        this.leitor = leitor;
        this.estados = estados;
        this.conquistas = conquistas;
        this.extrato = extrato;
        this.auditoria = auditoria;
        this.escopo = escopo;
    }

    public Resumo resumo(UUID alunoId) {
        Aluno aluno = aluno(alunoId);
        Consultoria consultoria = consultoria();
        GamificacaoAluno estado = estado(alunoId);
        long xp = estado.getXpTotal();
        PatenteDto patente = PatenteDto.de(xp);
        boolean pode = podeParticipar(aluno.getDataNascimento(), aluno.getPerfilReservado());
        return new Resumo(consultoria.isGamificacaoAtiva(), consultoria.isGamificacaoAtiva() && consultoria.isRankingAtivo(), xp,
                patente, patente.proximo() == null ? null : PatenteDto.de(patente.proximo()),
                new SequenciaDto(estado.getSequenciaAtual(), estado.getSequenciaMaior(), estado.getFolgas()),
                estado.isParticipaDoRanking() && pode, pode, estado.isAvisarEmblemas());
    }

    /** O catálogo inteiro com o que já foi ganho e o progresso; com a gamificação desligada, vazio. */
    public List<EmblemaDto> emblemas(UUID alunoId) {
        Aluno aluno = aluno(alunoId);
        if (!consultoria().isGamificacaoAtiva()) {
            return List.of();
        }
        estado(alunoId);
        Map<Emblema, Instant> ganhos = ganhos(alunoId);
        Calculo.Resultado resultado = Calculo.calcular(leitor.ler(aluno), LocalDate.now(Fuso.BRASILIA));
        List<EmblemaDto> lista = new ArrayList<>();
        for (Emblema e : Emblema.values()) {
            Instant quando = ganhos.get(e);
            lista.add(quando == null && e.familia() == Familia.SECRETO ? EmblemaDto.oculto(e)
                    : EmblemaDto.de(e, quando, resultado.progresso(e)));
        }
        return lista;
    }

    /** O que o treinador vê na ficha. A família Diário (dieta e água) só com a permissão de dado sensível. */
    public DoAluno doAluno(UUID alunoId, boolean sensivel) {
        List<EmblemaDto> emblemas = emblemas(alunoId).stream()
                .filter(e -> sensivel || !Familia.DIARIO.name().equals(e.familia())).toList();
        return new DoAluno(resumo(alunoId), emblemas);
    }

    public PaginaDoExtrato extrato(UUID alunoId, int pagina) {
        aluno(alunoId);
        if (!consultoria().isGamificacaoAtiva()) {
            return new PaginaDoExtrato(List.of(), false);
        }
        var fatia = extrato.findByAlunoIdOrderByDataDescChaveAsc(alunoId, PageRequest.of(Math.max(0, pagina), POR_PAGINA));
        return new PaginaDoExtrato(fatia.getContent().stream().map(GamificacaoService::lancamento).toList(), fatia.hasNext());
    }

    public Novidades novidades(UUID alunoId) {
        aluno(alunoId);
        if (!consultoria().isGamificacaoAtiva()) {
            return new Novidades(List.of(), List.of(), false, null);
        }
        GamificacaoAluno estado = estado(alunoId);
        List<EmblemaDto> novos = conquistas.findByAlunoIdOrderByConquistadaEmDesc(alunoId).stream()
                .filter(c -> c.getVistoEm() == null)
                .flatMap(c -> Emblema.de(c.getTipo()).map(e -> EmblemaDto.de(e, c.getConquistadaEm(), e.alvo())).stream())
                .toList();
        List<Lancamento> hoje = extrato.findByAlunoIdAndData(alunoId, LocalDate.now(Fuso.BRASILIA)).stream()
                .map(GamificacaoService::lancamento).toList();
        return new Novidades(novos, hoje, estado.isConquistasAtualizadas(), patenteNova(estado));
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
        var unused = alunos.buscarParaAlterar(alunoId).filter(a -> !a.isAnonimizado())
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        GamificacaoAluno estado = consultoria().isGamificacaoAtiva() ? estados.findById(alunoId).orElse(null) : null;
        PatenteNova nova = estado == null ? null : patenteNova(estado);
        if (nova != null) {
            estado.verPatente(estado.getXpTotal());
        }
        return new Comemoracao(nova);
    }

    private static PatenteNova patenteNova(GamificacaoAluno estado) {
        long xp = estado.getXpTotal();
        Long vista = estado.getPatenteVistaXp();
        PatenteDto para = PatenteDto.de(xp);
        if (vista == null || para.inicio() <= vista) {
            return null;
        }
        return new PatenteNova(PatenteDto.de(vista), para, para.proximo() == null ? null : PatenteDto.de(para.proximo()), xp);
    }

    public Ranking ranking(UUID alunoId, String mes) {
        Aluno aluno = aluno(alunoId);
        YearMonth periodo = mes(mes);
        Consultoria consultoria = consultoria();
        boolean ativo = consultoria.isGamificacaoAtiva() && consultoria.isRankingAtivo();
        boolean pode = podeParticipar(aluno.getDataNascimento(), aluno.getPerfilReservado());
        boolean participa = pode && estados.findById(alunoId).map(GamificacaoAluno::isParticipaDoRanking).orElse(false);
        if (!ativo || !participa) {
            return new Ranking(periodo.toString(), ativo, participa, pode, List.of(), null);
        }
        var elegiveis = estados.rankingDoPeriodo(periodo.atDay(1), periodo.atEndOfMonth()).stream()
                .filter(p -> podeParticipar(p.dataNascimento(), p.perfilReservado()))
                .sorted(Comparator.comparing(GamificacaoAlunoRepository.NoPeriodo::pontos).reversed()
                        .thenComparing(p -> p.alunoId()))
                .toList();
        List<Posicao> primeiros = new ArrayList<>();
        Posicao voce = null;
        int posicao = 0;
        for (int i = 0; i < elegiveis.size(); i++) {
            var p = elegiveis.get(i);
            // Empate divide a posição: só muda quando os pontos mudam.
            if (i == 0 || !p.pontos().equals(elegiveis.get(i - 1).pontos())) {
                posicao = i + 1;
            }
            Posicao linha = new Posicao(posicao, NomeExibido.paraColegas(p.exibicaoDoNome(), p.nome(), p.apelido()), p.pontos(),
                    p.alunoId().equals(alunoId));
            if (i < PRIMEIROS) {
                primeiros.add(linha);
            }
            if (linha.ehVoce()) {
                voce = linha;
            }
        }
        return new Ranking(periodo.toString(), true, true, true, primeiros, voce);
    }

    /** Menor de idade (ou sem data de nascimento) e perfil reservado nunca participam. */
    public void participar(UUID alunoId, boolean participa) {
        Aluno aluno = aluno(alunoId);
        if (participa && !podeParticipar(aluno.getDataNascimento(), aluno.getPerfilReservado())) {
            throw new ValidacaoException("O ranking é só para maiores de idade com o perfil visível.", "RANKING_INDISPONIVEL",
                    List.of(new ApiError.FieldError("participa", "O ranking é só para maiores de idade com o perfil visível.")));
        }
        estado(alunoId).participar(participa);
    }

    public void avisar(UUID alunoId, boolean avisar) {
        aluno(alunoId);
        estado(alunoId).avisar(avisar);
    }

    @Transactional(readOnly = true)
    public Configuracao configuracao() {
        Consultoria c = consultoria();
        return new Configuracao(c.isGamificacaoAtiva(), c.isRankingAtivo());
    }

    public Configuracao alterarConfiguracao(Configuracao pedido) {
        Consultoria c = consultoria();
        if (c.isGamificacaoAtiva() != pedido.gamificacaoAtiva() || c.isRankingAtivo() != pedido.rankingAtivo()) {
            c.alterarGamificacao(pedido.gamificacaoAtiva(), pedido.rankingAtivo());
            auditoria.registrarEvento("GAMIFICACAO_CONFIGURACAO_ALTERADA", "CONSULTORIA", c.getId(),
                    "Chaves da gamificação alteradas");
        }
        return new Configuracao(c.isGamificacaoAtiva(), c.isRankingAtivo());
    }

    /**
     * As regras para a equipe, com as contagens dos alunos ativos da consultoria (com a trava "só os próprios alunos", dos
     * próprios). Vale com a gamificação desligada. Sem a permissão de ver aluno, os nomes não vão.
     */
    @Transactional(readOnly = true)
    public Regras regrasDaEquipe(boolean veAlunos) {
        List<NaExplicacao> todos = estados.alunosNaExplicacao();
        Set<UUID> alcance = escopo.alcancaveis(todos.stream().map(NaExplicacao::alunoId).toList());
        List<NaExplicacao> meus = todos.stream().filter(a -> alcance.contains(a.alunoId())).toList();
        Map<String, Long> ganharam = conquistas.quantosGanharam(alcance).stream()
                .collect(Collectors.toMap(Ganharam::tipo, Ganharam::alunos));
        Map<Patente, List<AlunoNaPatente>> porPatente = meus.stream().collect(Collectors.groupingBy(a -> Patente.de(a.xp()).patente(),
                Collectors.mapping(a -> new AlunoNaPatente(a.alunoId(), a.nome(), a.xp()), Collectors.toList())));
        int participantes = (int) meus.stream()
                .filter(a -> a.participaDoRanking() && podeParticipar(a.dataNascimento(), a.perfilReservado())).count();
        List<PatenteDasRegras> patentes = Arrays.stream(Patente.values()).map(p -> {
            List<AlunoNaPatente> nela = porPatente.getOrDefault(p, List.of());
            return patente(p, nela.size(), veAlunos ? nela : null);
        }).toList();
        List<EmblemaDasRegras> emblemas = Arrays.stream(Emblema.values())
                .map(e -> emblema(e, e.familia() == Familia.DIARIO ? null : ganharam.getOrDefault(e.name(), 0L).intValue()))
                .toList();
        return regras(patentes, emblemas, participantes);
    }

    /** As regras para o aluno: sem secretos e sem contagem da consultoria; desligada, sem patentes nem emblemas. */
    @Transactional(readOnly = true)
    public Regras regrasDoAluno(UUID alunoId) {
        aluno(alunoId);
        if (!consultoria().isGamificacaoAtiva()) {
            return regras(List.of(), List.of(), null);
        }
        return regras(Arrays.stream(Patente.values()).map(p -> patente(p, null, null)).toList(),
                Arrays.stream(Emblema.values()).filter(e -> e.familia() != Familia.SECRETO).map(e -> emblema(e, null)).toList(),
                null);
    }

    private static Regras regras(List<PatenteDasRegras> patentes, List<EmblemaDasRegras> emblemas, Integer participantes) {
        Map<Raridade, Integer> porRaridade = new EnumMap<>(Raridade.class);
        for (Raridade r : Raridade.values()) {
            porRaridade.put(r, r.xp());
        }
        return new Regras(patentes,
                new XpDasRegras(Calculo.XP_TREINO_COMPLETO, Calculo.XP_TREINO_PARCIAL, Calculo.XP_SEMANA_CUMPRIDA, Calculo.XP_RECORDE,
                        Calculo.RECORDES_COM_XP_POR_DIA, porRaridade),
                new SequenciaDasRegras(Calculo.TETO_DE_DIAS_SEM_DIA_FIXO, Calculo.SEMANAS_POR_FOLGA, Calculo.MAXIMO_DE_FOLGAS),
                emblemas, new RankingDasRegras(PRIMEIROS, XP_DE_EMBLEMA_CONTA_NO_RANKING, participantes));
    }

    private static PatenteDasRegras patente(Patente p, Integer total, List<AlunoNaPatente> nela) {
        List<Patente.Degrau> degraus = p.degraus();
        int semanas = (int) Math.ceilDiv(degraus.getFirst().xp(), Calculo.XP_DA_SEMANA_DE_EXEMPLO);
        return new PatenteDasRegras(p.name(), p.nome(), degraus, semanas, total, nela);
    }

    private static EmblemaDasRegras emblema(Emblema e, Integer ganharam) {
        return new EmblemaDasRegras(e.name(), e.titulo(), e.descricao(), e.familia().name(), e.familia().nome(), e.grau(),
                e.raridade().name(), e.raridade().nome(), e.xp(), e.familia() == Familia.SECRETO, e.familia() == Familia.DIARIO,
                ganharam);
    }

    /** Patente de cada aluno numa consulta só (lista de colegas); quem ainda não tem linha está no começo. */
    @Transactional(readOnly = true)
    public Map<UUID, Long> xpDe(List<UUID> alunoIds) {
        Map<UUID, Long> xp = new java.util.HashMap<>();
        estados.findByAlunoIdIn(alunoIds).forEach(e -> xp.put(e.getAlunoId(), e.getXpTotal()));
        return xp;
    }

    @Transactional(readOnly = true)
    public Exportacao exportar(UUID alunoId) {
        GamificacaoAluno e = estados.findById(alunoId).orElse(null);
        List<Lancamento> linhas = extrato.findByAlunoId(alunoId).stream()
                .sorted(Comparator.comparing(XpLancamento::getData).thenComparing(XpLancamento::getChave))
                .map(GamificacaoService::lancamento).toList();
        return e == null ? new Exportacao(0, new SequenciaDto(0, 0, 0), false, true, linhas)
                : new Exportacao(e.getXpTotal(), new SequenciaDto(e.getSequenciaAtual(), e.getSequenciaMaior(), e.getFolgas()),
                        e.isParticipaDoRanking(), e.isAvisarEmblemas(), linhas);
    }

    private static boolean podeParticipar(LocalDate nascimento, Boolean perfilReservado) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        return RegrasDoPerfil.maiorDeIdade(nascimento, hoje)
                && !RegrasDoPerfil.reservadoEfetivo(perfilReservado, nascimento, hoje);
    }

    private Map<Emblema, Instant> ganhos(UUID alunoId) {
        Map<Emblema, Instant> ganhos = new EnumMap<>(Emblema.class);
        conquistas.findByAlunoIdOrderByConquistadaEmDesc(alunoId)
                .forEach(c -> Emblema.de(c.getTipo()).ifPresent(e -> ganhos.put(e, c.getConquistadaEm())));
        return ganhos;
    }

    /** A linha do aluno; se ainda não existe, faz a carga inicial (silenciosa) agora. */
    private GamificacaoAluno estado(UUID alunoId) {
        return estados.findById(alunoId).orElseGet(() -> {
            motor.reconciliar(alunoId, MotorDeGamificacao.Modo.REPARO);
            return estados.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        });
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

    private static YearMonth mes(String mes) {
        if (mes == null || mes.isBlank()) {
            return YearMonth.now(Fuso.BRASILIA);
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
