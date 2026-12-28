package br.com.treinos.api.relatorio;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.auditoria.AuditoriaRepository;
import br.com.treinos.api.auditoria.AuditoriaRepository.Marco;
import br.com.treinos.api.avaliacoes.AvaliacaoFisicaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.HistoricoService;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.execucao.PesoService;
import br.com.treinos.api.recordes.RecordesDaSemanaService;
import br.com.treinos.api.relatorio.ProgramacaoNoPeriodo.MudancaDeAcesso;
import br.com.treinos.api.relatorio.ProgramacaoNoPeriodo.Vigencia;
import br.com.treinos.api.relatorio.RelatorioDtos.MedidasDoDia;
import br.com.treinos.api.relatorio.RelatorioDtos.PausaDeAcesso;
import br.com.treinos.api.relatorio.RelatorioDtos.PesoDoDia;
import br.com.treinos.api.relatorio.RelatorioDtos.RecordeDoPeriodo;
import br.com.treinos.api.relatorio.RelatorioDtos.Relatorio;
import br.com.treinos.api.relatorio.RelatorioDtos.SessaoPrescrita;
import br.com.treinos.api.relatorio.RelatorioDtos.TrechoDoPlano;
import br.com.treinos.api.relatorio.RelatorioDtos.TreinoFeito;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluida;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoVersao;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * Relatório da ficha: junta, numa leitura só, o que estava publicado em cada dia, o que o aluno registrou, os recordes e (com permissão)
 * as medidas. As contas (adesão, evolução, o que faltou) são do app ({@code dominio/relatorioDoAluno.ts}); a prévia e o PDF usam a mesma
 * resposta. Só leitura; nada de dado do aluno em log.
 */
@Service
public class RelatorioDoAlunoService {

    /** Período mais longo aceito (10 anos). */
    static final int MAXIMO_DE_DIAS = 3660;
    private static final Set<String> PAUSOU = Set.of("ALUNO_ACESSO_DESATIVADO", "ALUNO_ACESSO_PAUSADO", "ALUNO_ACESSO_PAUSADO_AUTOMATICAMENTE");
    private static final Set<String> VOLTOU = Set.of("ALUNO_ACESSO_REATIVADO", "ALUNO_ACESSO_REATIVADO_AUTOMATICAMENTE");
    private static final String SITUACAO = "ALUNO_SITUACAO";
    private static final String PRAZO = "ALUNO_ACESSO_PRAZO_ALTERADO";
    private static final Set<String> LIBEROU = Set.of("PLANO_LIBERADO", "PLANO_LIBERADO_AGORA");

    private final AlunoRepository alunos;
    private final PlanoTreinoRepository planos;
    private final PlanoTreinoVersaoRepository versoes;
    private final AuditoriaRepository auditoria;
    private final ExecucaoSerieRepository execucoes;
    private final HistoricoService historico;
    private final IndicesDeVersao indices;
    private final PoliticaDeAcesso prazos;
    private final SessaoConcluidaRepository conclusoes;
    private final RecordesDaSemanaService recordes;
    private final AvaliacaoFisicaService avaliacoes;
    private final PesoService pesos;
    private final JsonMapper json;

    public RelatorioDoAlunoService(AlunoRepository alunos, PlanoTreinoRepository planos, PlanoTreinoVersaoRepository versoes,
                                   AuditoriaRepository auditoria, ExecucaoSerieRepository execucoes, HistoricoService historico,
                                   IndicesDeVersao indices, PoliticaDeAcesso prazos,
                                   SessaoConcluidaRepository conclusoes, RecordesDaSemanaService recordes,
                                   AvaliacaoFisicaService avaliacoes, PesoService pesos, JsonMapper json) {
        this.alunos = alunos;
        this.planos = planos;
        this.versoes = versoes;
        this.auditoria = auditoria;
        this.execucoes = execucoes;
        this.historico = historico;
        this.indices = indices;
        this.prazos = prazos;
        this.conclusoes = conclusoes;
        this.recordes = recordes;
        this.avaliacoes = avaliacoes;
        this.pesos = pesos;
        this.json = json;
    }

    /** {@code de} nulo = desde o primeiro treino publicado ou registrado; {@code ate} nulo = hoje (Brasília), e nunca depois de hoje. */
    @Transactional(readOnly = true)
    public Relatorio gerar(UUID alunoId, LocalDate de, LocalDate ate) {
        Aluno aluno = alunos.findById(alunoId).filter(AlunosDoEscopo::alcanca)
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate fim = ate == null ? hoje : ate;
        if (fim.isAfter(hoje) || (de != null && (de.isAfter(fim) || ChronoUnit.DAYS.between(de, fim) > MAXIMO_DE_DIAS))) {
            throw new BadRequestException("Período inválido: até 10 anos, terminando no máximo hoje.");
        }
        boolean comTreino = AcessoAtual.pode("TREINO_LER");
        boolean comSensivel = AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        Map<UUID, PlanoTreinoVersao> publicadas = new LinkedHashMap<>();
        List<Vigencia> vigencias = comTreino ? vigencias(alunoId, publicadas) : List.of();
        LocalDate inicio = de != null ? de : inicioDeTudo(aluno, vigencias, fim);
        // "Desde o início": a medida tirada antes do primeiro treino é a base da comparação, então entra (com a data dela à vista).
        LocalDate inicioDasMedidas = de != null ? de : LocalDate.MIN;

        Pausas pausas = comTreino ? pausas(aluno, hoje, inicio, fim) : new Pausas(null, hoje.minusYears(1));
        return new Relatorio(inicio, fim, Instant.now(),
                comTreino ? programacao(vigencias, publicadas, inicio, fim) : null,
                pausas.lista(), pausas.conhecidasDesde(),
                historico.doRelatorio(alunoId, inicio, fim),
                feitos(alunoId, inicio, fim),
                recordes.doPeriodo(aluno, inicio, fim).stream()
                        .map(r -> new RecordeDoPeriodo(r.data(), r.exercicioId(), r.exercicioNome(), r.recordes())).toList(),
                comSensivel ? avaliacoes.listar(alunoId).stream().filter(a -> dentro(a.data(), inicioDasMedidas, fim))
                        .map(a -> new MedidasDoDia(a.data(), a.medidas(), a.unidade(), a.origem())).toList() : null,
                comSensivel ? pesos.listar(alunoId).stream().filter(p -> dentro(p.data(), inicioDasMedidas, fim))
                        .map(p -> new PesoDoDia(p.data(), p.pesoKg())).toList() : null);
    }

    /** Um por dia e sessão, com o nome da versão executada; a trava do aluno e o período já foram conferidos. */
    private List<TreinoFeito> feitos(UUID alunoId, LocalDate de, LocalDate ate) {
        List<ExecucaoSerieRepository.SerieFeita> series = execucoes.seriesFeitasPorSessao(List.of(alunoId), de, ate);
        List<SessaoConcluida> soGuia = conclusoes.findByAlunoIdAndSituacaoAndDataBetweenOrderByDataDescIdAsc(alunoId, "ACEITO", de, ate)
                .stream().filter(s -> s.isConcluida() && s.isSoGuia()).toList();
        Map<UUID, IndiceVersao> porVersao = indices.carregar(Stream.concat(series.stream().map(ExecucaoSerieRepository.SerieFeita::planoVersaoId),
                soGuia.stream().map(SessaoConcluida::getPlanoVersaoId)).distinct().toList());
        record Chave(LocalDate data, UUID sessaoUid) {
        }
        Map<Chave, TreinoFeito> feitos = new LinkedHashMap<>();
        Stream.concat(series.stream().filter(s -> IndiceVersao.contaComoTreino(porVersao.get(s.planoVersaoId()), s.serieUid()))
                                .map(s -> new TreinoFeito(s.data(), s.planoVersaoId(), s.sessaoUid(), null)),
                        soGuia.stream().map(s -> new TreinoFeito(s.getData(), s.getPlanoVersaoId(), s.getSessaoUid(), null)))
                .filter(t -> IndiceVersao.sessaoDeTreino(porVersao.get(t.planoVersaoId()), t.sessaoUid()))
                .forEach(t -> feitos.computeIfAbsent(new Chave(t.data(), t.sessaoUid()), c -> {
                    IndiceVersao indice = porVersao.get(t.planoVersaoId());
                    return new TreinoFeito(t.data(), t.planoVersaoId(), t.sessaoUid(), indice == null ? null : indice.nomeSessao(t.sessaoUid()));
                }));
        return feitos.values().stream().sorted(Comparator.comparing(TreinoFeito::data)).toList();
    }

    private static boolean dentro(LocalDate data, LocalDate de, LocalDate ate) {
        return !data.isBefore(de) && !data.isAfter(ate);
    }

    private LocalDate inicioDeTudo(Aluno aluno, List<Vigencia> vigencias, LocalDate fim) {
        LocalDate primeiro = Stream.concat(vigencias.stream().map(Vigencia::desde),
                        Stream.of(execucoes.primeiroDia(aluno.getId()), conclusoes.primeiroDia(aluno.getId())))
                .filter(Objects::nonNull).min(LocalDate::compareTo).orElseGet(() -> dia(aluno.getCriadoEm()));
        LocalDate limite = fim.minusDays(MAXIMO_DE_DIAS);
        return primeiro.isAfter(fim) ? fim : primeiro.isBefore(limite) ? limite : primeiro;
    }

    /**
     * Cada versão vale do dia em que o aluno passou a vê-la (ou do início do plano, se for depois) até o fim dela ou a exclusão do
     * plano; a que foi trocada antes da liberação não entra. As que valeram ficam em {@code publicadas}, por id.
     */
    private List<Vigencia> vigencias(UUID alunoId, Map<UUID, PlanoTreinoVersao> publicadas) {
        List<PlanoTreino> doAluno = planos.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream().filter(p -> p.getVersaoLiberada() > 0).toList();
        if (doAluno.isEmpty()) {
            return List.of();
        }
        List<Marco> marcos = auditoria.marcos("PLANO", doAluno.stream().map(PlanoTreino::getId).toList(),
                Stream.concat(LIBEROU.stream(), Stream.of("PLANO_AGENDADO", "PLANO_EXCLUIDO")).toList());
        List<Vigencia> lista = new ArrayList<>();
        for (PlanoTreino p : doAluno) {
            List<PlanoTreinoVersao> dele = versoes.findByPlanoIdOrderByNumeroAsc(p.getId());
            List<Instant> agendamentos = quando(marcos, p, Set.of("PLANO_AGENDADO"));
            List<Instant> liberacoes = quando(marcos, p, LIBEROU);
            LocalDate excluido = !p.isArquivado() ? null
                    : quando(marcos, p, Set.of("PLANO_EXCLUIDO")).stream().max(Comparator.naturalOrder()).map(RelatorioDoAlunoService::dia).orElse(null);
            for (int i = 0; i < dele.size() && dele.get(i).getNumero() <= p.getVersaoLiberada(); i++) {
                PlanoTreinoVersao v = dele.get(i);
                Instant vista = ProgramacaoNoPeriodo.visivelDesde(v.getPublicadoEm(),
                        i + 1 < dele.size() ? dele.get(i + 1).getPublicadoEm() : null, agendamentos, liberacoes);
                if (vista == null) {
                    continue;
                }
                LocalDate desde = v.getInicio() != null && v.getInicio().isAfter(dia(vista)) ? v.getInicio() : dia(vista);
                LocalDate ate = excluido == null || (v.getFim() != null && v.getFim().isBefore(excluido)) ? v.getFim() : excluido;
                publicadas.put(v.getId(), v);
                lista.add(new Vigencia(v.getId(), desde, ate, vista.toEpochMilli(), p.isArquivado() && excluido == null));
            }
        }
        return lista;
    }

    private static List<Instant> quando(List<Marco> marcos, PlanoTreino plano, Collection<String> acoes) {
        return marcos.stream().filter(m -> plano.getId().equals(m.entidadeId()) && acoes.contains(m.acao())).map(Marco::quando).toList();
    }

    /** As semanas inteiras que tocam o período: a conta do previsto é por semana (segunda a domingo). */
    private List<TrechoDoPlano> programacao(List<Vigencia> vigencias, Map<UUID, PlanoTreinoVersao> publicadas, LocalDate de, LocalDate ate) {
        Map<UUID, List<List<SessaoPrescrita>>> semanas = new HashMap<>();
        return ProgramacaoNoPeriodo.trechos(vigencias, de.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)),
                ate.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY))).stream().map(t -> {
            PlanoTreinoVersao v = t.versaoId() == null ? null : publicadas.get(t.versaoId());
            return v == null ? new TrechoDoPlano(t.de(), t.ate(), null, null, null, null, List.of())
                    : new TrechoDoPlano(t.de(), t.ate(), v.getId(), v.getTitulo(), v.getNumero(), v.getInicio(),
                    semanas.computeIfAbsent(v.getId(), id -> semanas(v)));
        }).toList();
    }

    private List<List<SessaoPrescrita>> semanas(PlanoTreinoVersao v) {
        ConteudoTreino c = json.readValue(v.getConteudo(), ConteudoTreino.class);
        List<List<ConteudoTreino.Sessao>> semanas = c.temSemanas()
                ? c.semanasOuVazio().stream().map(ConteudoTreino.Semana::sessoesOuVazio).toList() : List.of(c.sessoesOuVazio());
        return semanas.stream().map(s -> s.stream()
                .map(x -> new SessaoPrescrita(x.uid(), x.nome(), x.tipo(), x.diaSemana(), x.frequenciaSemanal())).toList()).toList();
    }

    private record Pausas(List<PausaDeAcesso> lista, LocalDate conhecidasDesde) {
    }

    /** Acesso pausado ou desativado, aluno inativo e prazo encerrado, juntos e sem dizer qual; as faixas podem se sobrepor. */
    private Pausas pausas(Aluno aluno, LocalDate hoje, LocalDate de, LocalDate ate) {
        LocalDate auditadoDesde = hoje.minusYears(1);
        List<Marco> marcos = auditoria.marcos("ALUNO", List.of(aluno.getId()),
                Stream.of(PAUSOU, VOLTOU, Set.of(SITUACAO, PRAZO)).flatMap(Set::stream).toList());
        List<Marco> situacao = marcos.stream().filter(m -> SITUACAO.equals(m.acao())).toList();
        LocalDate inativado = aluno.isAtivo() ? null : dia(aluno.getInativadoEm());
        // Evento sem o sentido (até 24/12/2026): do dia dele em diante a situação é conhecida pelo que veio depois; antes, não.
        List<LocalDate> semSentido = situacao.stream().filter(m -> inativou(m) == null).map(m -> dia(m.quando())).toList();

        List<ProgramacaoNoPeriodo.Pausa> todas = new ArrayList<>(ProgramacaoNoPeriodo.pausas(
                marcos.stream().filter(m -> PAUSOU.contains(m.acao()) || VOLTOU.contains(m.acao()))
                        .map(m -> new MudancaDeAcesso(dia(m.quando()), PAUSOU.contains(m.acao()))).toList(),
                dia(aluno.getAcessoDesativadoEm()), auditadoDesde));
        // Cadastrado já inativo (importação) não tem evento de saída: a primeira volta conta do cadastro, nunca de antes dele.
        LocalDate situacaoDesde = ultimo(Stream.concat(semSentido.stream(), Stream.of(dia(aluno.getCriadoEm()))), auditadoDesde);
        todas.addAll(ProgramacaoNoPeriodo.pausas(situacao.stream().filter(m -> inativou(m) != null)
                .map(m -> new MudancaDeAcesso(dia(m.quando()), inativou(m))).toList(), inativado, situacaoDesde));
        prazos.encerramento(aluno.getConsultoriaId(), aluno.getId())
                .ifPresent(e -> todas.add(new ProgramacaoNoPeriodo.Pausa(e.de(), e.ate())));

        return new Pausas(todas.stream().filter(p -> !p.de().isAfter(ate) && (p.ate() == null || !p.ate().isBefore(de)))
                .map(p -> new PausaDeAcesso(p.de(), p.ate())).toList(),
                ultimo(Stream.concat(semSentido.stream().filter(d -> !d.equals(inativado)),
                        marcos.stream().filter(m -> PRAZO.equals(m.acao())).map(m -> dia(m.quando()))), auditadoDesde));
    }

    /** O sentido da mudança de situação; nulo no evento antigo, que não o dizia. */
    private static Boolean inativou(Marco m) {
        return AlunoService.RESUMO_INATIVOU.equals(m.resumo()) ? Boolean.TRUE : AlunoService.RESUMO_REATIVOU.equals(m.resumo()) ? Boolean.FALSE : null;
    }

    private static LocalDate ultimo(Stream<LocalDate> dias, LocalDate minimo) {
        return dias.filter(d -> d.isAfter(minimo)).max(Comparator.naturalOrder()).orElse(minimo);
    }

    private static LocalDate dia(Instant quando) {
        return quando == null ? null : LocalDate.ofInstant(quando, Fuso.BRASILIA);
    }
}
