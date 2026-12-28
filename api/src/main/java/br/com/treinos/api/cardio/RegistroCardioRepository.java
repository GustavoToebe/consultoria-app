package br.com.treinos.api.cardio;

import br.com.treinos.api.execucao.ExecucaoSerieRepository.UltimoRegistro;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * As consultas públicas são o cardio por conta própria como registro do "sem registro" (28/12), no formato das de
 * {@code ExecucaoSerieRepository}. Nunca entram em XP, semana nem ranking; o do plano já conta pelo ✓.
 */
public interface RegistroCardioRepository extends JpaRepository<RegistroCardio, UUID> {

    List<RegistroCardio> findByAlunoIdAndRemovidoFalseAndDataBetweenOrderByDataDescAlteradoNoAparelhoEmDesc(UUID alunoId,
                                                                                                          LocalDate de, LocalDate ate);

    List<RegistroCardio> findByAlunoIdOrderByDataDescAlteradoNoAparelhoEmDesc(UUID alunoId);

    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$UltimoRegistro(c.alunoId, max(c.data)) "
            + "from RegistroCardio c where c.alunoId in :alunoIds and c.serieUid is null and c.removido = false group by c.alunoId")
    List<UltimoRegistro> ultimoAvulso(Collection<UUID> alunoIds);

    @Query("select new br.com.treinos.api.execucao.ExecucaoSerieRepository$UltimoRegistro(c.alunoId, max(c.data)) "
            + "from RegistroCardio c where c.alunoId in :alunoIds and c.serieUid is null and c.removido = false "
            + "and c.data < :antes group by c.alunoId")
    List<UltimoRegistro> ultimoAvulsoAntes(Collection<UUID> alunoIds, LocalDate antes);

    @Query("select distinct new br.com.treinos.api.execucao.ExecucaoSerieRepository$UltimoRegistro(c.alunoId, c.data) "
            + "from RegistroCardio c where c.alunoId in :alunoIds and c.serieUid is null and c.removido = false "
            + "and c.data >= :desde")
    List<UltimoRegistro> diasComAvulso(Collection<UUID> alunoIds, LocalDate desde);
}
