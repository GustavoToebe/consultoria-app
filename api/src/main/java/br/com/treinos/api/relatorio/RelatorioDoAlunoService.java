package br.com.treinos.api.relatorio;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.AuditoriaRepository;
import br.com.treinos.api.auditoria.AuditoriaRepository.Marco;
import br.com.treinos.api.avaliacoes.AvaliacaoFisicaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.HistoricoService;
import br.com.treinos.api.execucao.PesoService;
import br.com.treinos.api.recordes.RecordesDaSemanaService;
import br.com.treinos.api.relatorio.ProgramacaoNoPeriodo.MudancaDeAcesso;
import br.com.treinos.api.relatorio.ProgramacaoNoPeriodo.Vigencia;
import br.com.treinos.api.relatorio.RelatorioDtos.Conclusao;
import br.com.treinos.api.relatorio.RelatorioDtos.MedidasDoDia;
import br.com.treinos.api.relatorio.RelatorioDtos.PausaDeAcesso;
import br.com.treinos.api.relatorio.RelatorioDtos.PesoDoDia;
import br.com.treinos.api.relatorio.RelatorioDtos.RecordeDoPeriodo;
import br.com.treinos.api.relatorio.RelatorioDtos.Relatorio;
import br.com.treinos.api.relatorio.RelatorioDtos.SessaoPrescrita;
import br.com.treinos.api.relatorio.RelatorioDtos.TrechoDoPlano;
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
import java.util.HashMap;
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

    private final AlunoRepository alunos;
    private final PlanoTreinoRepository planos;
    private final PlanoTreinoVersaoRepository versoes;
    private final AuditoriaRepository auditoria;
    private final ExecucaoSerieRepository execucoes;
    private final HistoricoService historico;
    private final SessaoConcluidaRepository conclusoes;
    private final RecordesDaSemanaService recordes;
    private final AvaliacaoFisicaService avaliacoes;
    private final PesoService pesos;
    private final JsonMapper json;

    public RelatorioDoAlunoService(AlunoRepository alunos, PlanoTreinoRepository planos, PlanoTreinoVersaoRepository versoes,
                                   AuditoriaRepository auditoria, ExecucaoSerieRepository execucoes, HistoricoService historico,
                                   SessaoConcluidaRepository conclusoes, RecordesDaSemanaService recordes,
                                   AvaliacaoFisicaService avaliacoes, PesoService pesos, JsonMapper json) {
        this.alunos = alunos;
        this.planos = planos;
        this.versoes = versoes;
        this.auditoria = auditoria;
        this.execucoes = execucoes;
        this.historico = historico;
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
        List<PlanoTreino> doAluno = planos.findByAlunoIdOrderByCriadoEmDesc(alunoId);
        List<PlanoTreinoVersao> publicadas = doAluno.stream()
                .flatMap(p -> versoes.findByPlanoIdOrderByNumeroAsc(p.getId()).stream().filter(v -> v.getNumero() <= p.getVersaoLiberada()))
                .toList();
        List<Vigencia> vigencias = vigencias(doAluno, publicadas);
        LocalDate inicio = de != null ? de : inicioDeTudo(aluno, vigencias, fim);
        // "Desde o início": a medida tirada antes do primeiro treino é a base da comparação, então entra (com a data dela à vista).
        LocalDate inicioDasMedidas = de != null ? de : LocalDate.MIN;

        boolean comTreino = AcessoAtual.pode("TREINO_LER");
        boolean comSensivel = AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        LocalDate auditadoDesde = hoje.minusYears(1);
        return new Relatorio(inicio, fim, Instant.now(),
                comTreino ? programacao(vigencias, publicadas, inicio, fim) : null,
                comTreino ? pausas(aluno, auditadoDesde, inicio, fim) : null,
                auditadoDesde,
                historico.doRelatorio(alunoId, inicio, fim),
                conclusoes.findByAlunoIdAndSituacaoAndDataBetweenOrderByDataDescIdAsc(alunoId, "ACEITO", inicio, fim).stream()
                        .filter(s -> s.isConcluida())
                        .map(s -> new Conclusao(s.getData(), s.getPlanoVersaoId(), s.getSessaoUid(), s.isSoGuia())).toList(),
                recordes.doPeriodo(aluno, inicio, fim).stream()
                        .map(r -> new RecordeDoPeriodo(r.data(), r.exercicioId(), r.exercicioNome(), r.recordes())).toList(),
                comSensivel ? avaliacoes.listar(alunoId).stream().filter(a -> dentro(a.data(), inicioDasMedidas, fim))
                        .map(a -> new MedidasDoDia(a.data(), a.medidas())).toList() : null,
                comSensivel ? pesos.listar(alunoId).stream().filter(p -> dentro(p.data(), inicioDasMedidas, fim))
                        .map(p -> new PesoDoDia(p.data(), p.pesoKg())).toList() : null);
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
     * Cada versão vale do dia em que foi publicada (ou do início do plano, se for depois) até o fim dela ou a exclusão do plano.
     * shortcut: a rotina que libera o plano agendado não grava o dia, então a versão agendada conta da publicação ou do início do
     * plano; gravar {@code liberado_em} na versão se a diferença aparecer para algum treinador.
     */
    private List<Vigencia> vigencias(List<PlanoTreino> doAluno, List<PlanoTreinoVersao> publicadas) {
        Map<UUID, LocalDate> excluidos = new HashMap<>();
        List<UUID> arquivados = doAluno.stream().filter(PlanoTreino::isArquivado).map(PlanoTreino::getId).toList();
        if (!arquivados.isEmpty()) {
            auditoria.marcos("PLANO", arquivados, Set.of("PLANO_EXCLUIDO")).forEach(m -> excluidos.put(m.entidadeId(), dia(m.quando())));
        }
        List<Vigencia> lista = new ArrayList<>();
        for (PlanoTreinoVersao v : publicadas) {
            LocalDate publicada = dia(v.getPublicadoEm());
            LocalDate desde = v.getInicio() != null && v.getInicio().isAfter(publicada) ? v.getInicio() : publicada;
            LocalDate excluido = excluidos.get(v.getPlanoId());
            LocalDate ate = excluido == null || (v.getFim() != null && v.getFim().isBefore(excluido)) ? v.getFim() : excluido;
            lista.add(new Vigencia(v.getId(), desde, ate, v.getPublicadoEm().toEpochMilli(),
                    arquivados.contains(v.getPlanoId()) && excluido == null));
        }
        return lista;
    }

    /** As semanas inteiras que tocam o período: a conta do previsto é por semana (segunda a domingo). */
    private List<TrechoDoPlano> programacao(List<Vigencia> vigencias, List<PlanoTreinoVersao> publicadas, LocalDate de, LocalDate ate) {
        Map<UUID, PlanoTreinoVersao> porId = new HashMap<>();
        publicadas.forEach(v -> porId.put(v.getId(), v));
        Map<UUID, List<List<SessaoPrescrita>>> semanas = new HashMap<>();
        return ProgramacaoNoPeriodo.trechos(vigencias, de.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)),
                ate.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY))).stream().map(t -> {
            PlanoTreinoVersao v = t.versaoId() == null ? null : porId.get(t.versaoId());
            return v == null ? new TrechoDoPlano(t.de(), t.ate(), null, null, null, null, List.of())
                    : new TrechoDoPlano(t.de(), t.ate(), v.getId(), v.getTitulo(), v.getNumero(),
                    v.getInicio() == null ? dia(v.getPublicadoEm()) : v.getInicio(), semanas.computeIfAbsent(v.getId(), id -> semanas(v)));
        }).toList();
    }

    private List<List<SessaoPrescrita>> semanas(PlanoTreinoVersao v) {
        ConteudoTreino c = json.readValue(v.getConteudo(), ConteudoTreino.class);
        List<List<ConteudoTreino.Sessao>> semanas = c.temSemanas()
                ? c.semanasOuVazio().stream().map(ConteudoTreino.Semana::sessoesOuVazio).toList() : List.of(c.sessoesOuVazio());
        return semanas.stream().map(s -> s.stream()
                .map(x -> new SessaoPrescrita(x.uid(), x.nome(), x.tipo(), x.diaSemana(), x.frequenciaSemanal())).toList()).toList();
    }

    private List<PausaDeAcesso> pausas(Aluno aluno, LocalDate auditadoDesde, LocalDate de, LocalDate ate) {
        List<Marco> marcos = auditoria.marcos("ALUNO", List.of(aluno.getId()), Stream.concat(PAUSOU.stream(), VOLTOU.stream()).toList());
        List<MudancaDeAcesso> mudancas = marcos.stream().map(m -> new MudancaDeAcesso(dia(m.quando()), PAUSOU.contains(m.acao()))).toList();
        LocalDate desativado = aluno.getAcessoDesativadoEm() == null ? null : dia(aluno.getAcessoDesativadoEm());
        return ProgramacaoNoPeriodo.pausas(mudancas, desativado, auditadoDesde).stream()
                .filter(p -> !p.de().isAfter(ate) && (p.ate() == null || !p.ate().isBefore(de)))
                .map(p -> new PausaDeAcesso(p.de(), p.ate())).toList();
    }

    private static LocalDate dia(Instant quando) {
        return LocalDate.ofInstant(quando, Fuso.BRASILIA);
    }
}
