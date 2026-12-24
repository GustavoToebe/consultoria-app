package br.com.treinos.api.execucao;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.DiaDeTreino;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.EtapaRegistrada;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ExercicioFeito;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ProgressoPonto;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.SerieFeita;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.MontagemDoAparelho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.SessaoFeita;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.UltimaCarga;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

/**
 * Leituras dos registros: histórico agrupado (data → sessão → exercício → séries, na ordem do plano), progresso por
 * exercício (maior carga do dia entre as séries que contam como trabalho: papel {@code TRABALHO} na metodologia da
 * versão, com técnica ou em percentual inclusive) e a última carga de trabalho de cada exercício, que vira a sugestão do
 * aluno (só carga de trabalho: uma série em 80% não vira base). Só mostra o que foi registrado: nada é estimado; série
 * com etapas de cargas diferentes fica sem carga comum e não entra no progresso.
 */
@Service
public class HistoricoService {

    private static final int PERIODO_MAXIMO_DIAS = 366;

    private final ExecucaoSerieRepository execucoes;
    private final IndicesDeVersao indices;
    private final AlunoRepository alunos;
    private final ExercicioRepository biblioteca;
    private final JsonMapper json;

    public HistoricoService(ExecucaoSerieRepository execucoes, IndicesDeVersao indices, AlunoRepository alunos,
                            ExercicioRepository biblioteca, JsonMapper json) {
        this.biblioteca = biblioteca;
        this.json = json;
        this.execucoes = execucoes;
        this.indices = indices;
        this.alunos = alunos;
    }

    /**
     * Treinador: confere que o aluno é da consultoria (404 se não for). A observação da série é dado sensível: sem
     * {@code ALUNO_SENSIVEL_LER} ela sai nula (o aluno continua vendo a própria, por {@link #historico}).
     */
    @Transactional(readOnly = true)
    public List<DiaDeTreino> doAluno(UUID alunoId, LocalDate de, LocalDate ate) {
        exigirAluno(alunoId);
        return montar(alunoId, de, ate, AcessoAtual.pode("ALUNO_SENSIVEL_LER"));
    }

    /** Exportação de dados: todos os dias registrados, sem o limite de período das telas. Quem chama confere as permissões. */
    @Transactional(readOnly = true)
    public List<DiaDeTreino> completoDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        return carregar(alunoId, LocalDate.of(2000, 1, 1), LocalDate.now(Fuso.BRASILIA).plusDays(366), true);
    }

    /** Relatório do período: como {@link #doAluno}, sem o limite de 1 ano. Quem chama confere o aluno, o período e o escopo. */
    @Transactional(readOnly = true)
    public List<DiaDeTreino> doRelatorio(UUID alunoId, LocalDate de, LocalDate ate) {
        return carregar(alunoId, de, ate, AcessoAtual.pode("ALUNO_SENSIVEL_LER"));
    }

    @Transactional(readOnly = true)
    public List<DiaDeTreino> historico(UUID alunoId, LocalDate de, LocalDate ate) {
        return montar(alunoId, de, ate, true);
    }

    private List<DiaDeTreino> montar(UUID alunoId, LocalDate de, LocalDate ate, boolean comObservacao) {
        LocalDate fim = ate == null ? LocalDate.now(Fuso.BRASILIA) : ate;
        LocalDate inicio = de == null ? fim.minusDays(13) : de;
        if (inicio.isAfter(fim) || ChronoUnit.DAYS.between(inicio, fim) > PERIODO_MAXIMO_DIAS) {
            throw new BadRequestException("Período inválido (até 1 ano).");
        }
        return carregar(alunoId, inicio, fim, comObservacao);
    }

    private List<DiaDeTreino> carregar(UUID alunoId, LocalDate inicio, LocalDate fim, boolean comObservacao) {
        List<ExecucaoSerie> lista = execucoes.findByAlunoIdAndDataBetweenOrderByDataDesc(alunoId, inicio, fim);
        // Biblioteca filtrada pela consultoria da sessão (@TenantId).
        Map<UUID, String> grupos = new HashMap<>();
        Map<UUID, String> nomes = new HashMap<>();
        biblioteca.findAllById(lista.stream().map(ExecucaoSerie::getExercicioId).filter(java.util.Objects::nonNull).distinct().toList())
                .forEach(e -> {
                    nomes.put(e.getId(), e.getNome());
                    if (e.getGrupoMuscular() != null) grupos.put(e.getId(), e.getGrupoMuscular());
                });
        return agrupar(lista, indices.carregar(lista.stream().map(ExecucaoSerie::getPlanoVersaoId).distinct().toList()), grupos,
                nomes, comObservacao, this::lerEtapas, this::lerMontagem);
    }

    /** Treinador: como {@link #progresso}; o nome da posição só com {@code ALUNO_SENSIVEL_LER}. */
    @Transactional(readOnly = true)
    public List<ProgressoPonto> progressoDoAluno(UUID alunoId, UUID exercicioId) {
        return pontos(alunoId, exercicioId, AcessoAtual.pode("ALUNO_SENSIVEL_LER"));
    }

    @Transactional(readOnly = true)
    public List<ProgressoPonto> progresso(UUID alunoId, UUID exercicioId) {
        return pontos(alunoId, exercicioId, true);
    }

    private List<ProgressoPonto> pontos(UUID alunoId, UUID exercicioId, boolean comTexto) {
        exigirAluno(alunoId);
        // Um ponto por data e posição do seletor: cargas de posições diferentes não se comparam.
        Map<String, ProgressoPonto> porDia = new LinkedHashMap<>();
        for (ExecucaoSerie e : execucoes
                .findByAlunoIdAndExercicioIdAndContaNoProgressoTrueAndCargaNotNullOrderByDataAsc(alunoId, exercicioId)) {
            String chave = e.getData() + "|" + e.getPerfilId();
            ProgressoPonto atual = porDia.get(chave);
            if (atual == null || e.getCarga().compareTo(atual.maiorCargaTrabalho()) > 0) {
                porDia.put(chave, new ProgressoPonto(e.getData(), e.getCarga(), e.getRepeticoes(), e.getPerfilId(),
                        comTexto ? nomeDaPosicao(lerMontagem(e.getMontagem())) : null));
            }
        }
        return new ArrayList<>(porDia.values());
    }

    /** No mesmo dia: a maior carga prevalece; no empate, a que teve mais repetições. */
    private static boolean prevaleceNoMesmoDia(ExecucaoSerie e, UltimaCarga atual) {
        int cmp = e.getCarga().compareTo(atual.carga());
        if (cmp > 0) {
            return true;
        }
        if (cmp < 0) {
            return false;
        }
        Integer reps = e.getRepeticoes();
        return reps != null && (atual.repeticoes() == null || reps > atual.repeticoes());
    }

    /** Sem corte de data (o Postgres não aceita {@code LocalDate.MAX}). */
    private static final LocalDate SEM_CORTE = LocalDate.of(9999, 12, 31);

    /** Última carga de trabalho de cada exercício: maior carga do dia mais recente; no empate, mais repetições. Sem histórico, o exercício fica de fora. */
    @Transactional(readOnly = true)
    public Map<UUID, UltimaCarga> ultimasCargas(UUID alunoId, Collection<UUID> exercicioIds) {
        return ultimasCargas(alunoId, exercicioIds, SEM_CORTE);
    }

    /** Como {@link #ultimasCargas(UUID, Collection)}, só com o que veio antes de {@code antes}: o "antes" de um treino já feito. */
    @Transactional(readOnly = true)
    public Map<UUID, UltimaCarga> ultimasCargas(UUID alunoId, Collection<UUID> exercicioIds, LocalDate antes) {
        Map<UUID, UltimaCarga> mapa = new HashMap<>();
        if (exercicioIds.isEmpty()) {
            return mapa;
        }
        // Primeiro a data mais recente de cada exercício, depois só as séries dessas datas (não o histórico inteiro).
        Map<UUID, LocalDate> ultimaData = new HashMap<>();
        execucoes.ultimaDataDeTrabalho(alunoId, exercicioIds, antes).forEach(u -> ultimaData.put(u.exercicioId(), u.data()));
        if (ultimaData.isEmpty()) {
            return mapa;
        }
        for (ExecucaoSerie e : execucoes.findByAlunoIdAndExercicioIdInAndSerieTrabalhoTrueAndCargaNotNullAndDataIn(
                alunoId, ultimaData.keySet(), new HashSet<>(ultimaData.values()))) {
            if (!e.getData().equals(ultimaData.get(e.getExercicioId()))) {
                continue;
            }
            UltimaCarga atual = mapa.get(e.getExercicioId());
            if (atual == null || prevaleceNoMesmoDia(e, atual)) {
                mapa.put(e.getExercicioId(), new UltimaCarga(e.getCarga(), e.getRepeticoes(), e.getData(),
                        e.getPlacas(), e.getPesoDaPlacaKg(), e.getCargaExtra(), e.getPerfilId()));
            }
        }
        return mapa;
    }

    /** Como {@link #ultimasCargas}, para exercício livre: a chave do mapa é o {@code exercicioUid} do plano. */
    @Transactional(readOnly = true)
    public Map<UUID, UltimaCarga> ultimasCargasPorUid(UUID alunoId, Collection<UUID> exercicioUids) {
        return ultimasCargasPorUid(alunoId, exercicioUids, SEM_CORTE);
    }

    @Transactional(readOnly = true)
    public Map<UUID, UltimaCarga> ultimasCargasPorUid(UUID alunoId, Collection<UUID> exercicioUids, LocalDate antes) {
        Map<UUID, UltimaCarga> mapa = new HashMap<>();
        if (exercicioUids.isEmpty()) {
            return mapa;
        }
        Map<UUID, LocalDate> ultimaData = new HashMap<>();
        execucoes.ultimaDataDeTrabalhoPorUid(alunoId, exercicioUids, antes).forEach(u -> ultimaData.put(u.exercicioId(), u.data()));
        if (ultimaData.isEmpty()) {
            return mapa;
        }
        for (ExecucaoSerie e : execucoes.findByAlunoIdAndExercicioUidInAndSerieTrabalhoTrueAndCargaNotNullAndDataIn(
                alunoId, ultimaData.keySet(), new HashSet<>(ultimaData.values()))) {
            if (!e.getData().equals(ultimaData.get(e.getExercicioUid()))) {
                continue;
            }
            UltimaCarga atual = mapa.get(e.getExercicioUid());
            if (atual == null || prevaleceNoMesmoDia(e, atual)) {
                mapa.put(e.getExercicioUid(), new UltimaCarga(e.getCarga(), e.getRepeticoes(), e.getData(),
                        e.getPlacas(), e.getPesoDaPlacaKg(), e.getCargaExtra(), e.getPerfilId()));
            }
        }
        return mapa;
    }

    /** {@code nomes}: nomes da biblioteca, para a troca livre (exercício fora da versão, que o índice não conhece). */
    static List<DiaDeTreino> agrupar(List<ExecucaoSerie> lista, Map<UUID, IndiceVersao> indices, Map<UUID, String> grupos,
                                     Map<UUID, String> nomes, boolean comObservacao,
                                     Function<String, List<EtapaRegistrada>> lerEtapas,
                                     Function<String, MontagemDoAparelho> lerMontagem) {
        Map<LocalDate, Map<UUID, List<ExecucaoSerie>>> porDia = new LinkedHashMap<>();
        for (ExecucaoSerie e : lista) {
            porDia.computeIfAbsent(e.getData(), d -> new LinkedHashMap<>())
                    .computeIfAbsent(e.getSessaoUid(), s -> new ArrayList<>()).add(e);
        }
        List<DiaDeTreino> dias = new ArrayList<>();
        porDia.forEach((data, sessoes) -> {
            List<SessaoFeita> feitas = new ArrayList<>();
            sessoes.forEach((sessaoUid, series) -> {
                IndiceVersao indice = indices.get(series.get(0).getPlanoVersaoId());
                series.sort(Comparator.comparingInt(e -> ordem(indice, e)));
                Map<UUID, List<SerieFeita>> porExercicio = new LinkedHashMap<>();
                Map<UUID, UUID> exercicioIds = new HashMap<>();
                for (ExecucaoSerie e : series) {
                    exercicioIds.put(e.getExercicioUid(), e.getExercicioId());
                    String tipo = indice == null ? null : indice.serie(e.getSerieUid())
                            .map(IndiceVersao.LocalSerie::tipo).orElse(null);
                    porExercicio.computeIfAbsent(e.getExercicioUid(), x -> new ArrayList<>())
                            .add(new SerieFeita(e.getId(), e.getSerieUid(), tipo, e.isSerieTrabalho(), e.getCarga(),
                                    e.getUnidade(), e.getRepeticoes(), e.isConcluida(), comObservacao ? e.getObservacao() : null,
                                    lerEtapas.apply(e.getEtapas()), e.getReferenciaCarga(), e.getReferenciaOrigem(),
                                    indice == null ? null : indice.papel(e.getSerieUid()), e.getPlacas(),
                                    e.getPesoDaPlacaKg(), e.getCargaExtra(), comObservacao ? lerMontagem.apply(e.getMontagem()) : null,
                                    e.getPerfilId()));
                }
                List<ExercicioFeito> exercicios = new ArrayList<>();
                porExercicio.forEach((exercicioUid, feitas2) -> exercicios.add(new ExercicioFeito(exercicioUid,
                        exercicioIds.get(exercicioUid), nomeFeito(indice, exercicioUid, exercicioIds.get(exercicioUid), nomes),
                        grupos.get(exercicioIds.get(exercicioUid)), feitas2)));
                feitas.add(new SessaoFeita(sessaoUid, indice == null ? "Sessão" : indice.nomeSessao(sessaoUid),
                        series.get(0).getPlanoVersaoId(), exercicios));
            });
            dias.add(new DiaDeTreino(data, feitas));
        });
        return dias;
    }

    private static String nomeFeito(IndiceVersao indice, UUID exercicioUid, UUID exercicioId, Map<UUID, String> nomes) {
        if (indice == null) {
            return nomes.getOrDefault(exercicioId, "Exercício");
        }
        return indice.foraDaVersao(exercicioUid, exercicioId)
                ? nomes.getOrDefault(exercicioId, indice.nomeExercicio(exercicioUid))
                : indice.nomeExercicio(exercicioUid, exercicioId);
    }

    private static String nomeDaPosicao(MontagemDoAparelho m) {
        return m == null ? null : m.perfil() == null ? m.apelido() : m.apelido() + " · Perfil " + m.perfil().rotulo();
    }

    private MontagemDoAparelho lerMontagem(String montagem) {
        return montagem == null ? null : json.readValue(montagem, MontagemDoAparelho.class);
    }

    private List<EtapaRegistrada> lerEtapas(String etapas) {
        return etapas == null ? null : List.of(json.readValue(etapas, EtapaRegistrada[].class));
    }

    private static int ordem(IndiceVersao indice, ExecucaoSerie e) {
        return indice == null ? 0 : indice.serie(e.getSerieUid()).map(IndiceVersao.LocalSerie::ordem).orElse(0);
    }

    private void exigirAluno(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
    }
}
