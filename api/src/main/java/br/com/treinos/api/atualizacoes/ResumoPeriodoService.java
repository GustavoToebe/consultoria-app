package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.execucao.ExecucaoSerie;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.execucao.RegistroPesoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** Só descreve os registros da própria consultoria e do aluno; não interpreta os números. */
@Service
public class ResumoPeriodoService {
    public record Resumo(long diasComTreino, Double mediaDiasPorSemana, BigDecimal pesoAnterior) { }
    private final ExecucaoSerieRepository execucoes;
    private final RegistroPesoRepository pesos;
    private final IndicesDeVersao indices;
    public ResumoPeriodoService(ExecucaoSerieRepository execucoes, RegistroPesoRepository pesos, IndicesDeVersao indices) {
        this.indices = indices;
        this.execucoes = execucoes;
        this.pesos = pesos;
    }
    /** A janela dos dias com treino de uma ocorrência; {@code chave} é o que o chamador usa para achar a resposta. */
    public record Janela(UUID chave, UUID alunoId, LocalDate de, LocalDate ate) { }

    /**
     * Dias com treino de várias ocorrências (a lista de atualizações): uma leitura só para todos os alunos da página, no menor
     * período que cobre as janelas, e a contagem de cada janela em memória. Mesma conta de {@link #calcular}: dias distintos com série concluída (só aquecimento ou feeder anotado não faz o dia).
     */
    @Transactional(readOnly = true)
    public Map<UUID, Long> diasComTreino(List<Janela> janelas) {
        if (janelas.isEmpty()) return Map.of();
        LocalDate de = janelas.stream().map(Janela::de).min(LocalDate::compareTo).orElseThrow();
        LocalDate ate = janelas.stream().map(Janela::ate).max(LocalDate::compareTo).orElseThrow();
        List<ExecucaoSerieRepository.DiaComTreino> feitas = execucoes.diasComTreino(janelas.stream().map(Janela::alunoId).distinct().toList(), de, ate);
        Map<UUID, IndiceVersao> versoes = indices.carregar(feitas.stream().map(ExecucaoSerieRepository.DiaComTreino::planoVersaoId).distinct().toList());
        Map<UUID, Set<LocalDate>> porAluno = feitas.stream()
                .filter(f -> IndiceVersao.contaComoTreino(versoes.get(f.planoVersaoId()), f.serieUid()))
                .collect(Collectors.groupingBy(ExecucaoSerieRepository.DiaComTreino::alunoId, Collectors.mapping(ExecucaoSerieRepository.DiaComTreino::data, Collectors.toSet())));
        Map<UUID, Long> dias = new HashMap<>();
        for (Janela j : janelas) {
            dias.put(j.chave(), porAluno.getOrDefault(j.alunoId(), Set.of()).stream().filter(d -> !d.isBefore(j.de()) && !d.isAfter(j.ate())).count());
        }
        return dias;
    }

    @Transactional(readOnly = true)
    public Resumo calcular(UUID alunoId, LocalDate inicio, LocalDate fim) {
        List<ExecucaoSerie> feitas = inicio == null || fim == null ? List.of()
                : execucoes.findByAlunoIdAndDataBetweenOrderByDataDesc(alunoId, inicio, fim).stream().filter(ExecucaoSerie::isConcluida).toList();
        Map<UUID, IndiceVersao> versoes = indices.carregar(feitas.stream().map(ExecucaoSerie::getPlanoVersaoId).distinct().toList());
        long dias = feitas.stream().filter(e -> IndiceVersao.contaComoTreino(versoes.get(e.getPlanoVersaoId()), e.getSerieUid()))
                .map(ExecucaoSerie::getData).distinct().count();
        Double media = inicio == null || fim == null || fim.isBefore(inicio) ? null
                : dias * 7.0 / (ChronoUnit.DAYS.between(inicio, fim) + 1);
        BigDecimal peso = pesos.findByAlunoIdOrderByDataAsc(alunoId).stream()
                .filter(p -> fim != null && p.getData().isBefore(fim))
                .reduce((anterior, atual) -> atual).map(p -> p.getPesoKg()).orElse(null);
        return new Resumo(dias, media, peso);
    }
}
