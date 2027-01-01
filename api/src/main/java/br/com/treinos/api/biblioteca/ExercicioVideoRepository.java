package br.com.treinos.api.biblioteca;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Já filtrado pela consultoria da sessão ({@code @TenantId}). */
public interface ExercicioVideoRepository extends JpaRepository<ExercicioVideo, UUID> {

    List<ExercicioVideo> findByExercicioId(UUID exercicioId);

    Optional<ExercicioVideo> findByExercicioIdAndSituacao(UUID exercicioId, String situacao);

    @Query("select v from ExercicioVideo v where v.situacao = 'OK' and v.exercicioId in :ids")
    List<ExercicioVideo> prontos(Collection<UUID> ids);

    /**
     * Bytes que contam no limite da consultoria, fora os do exercício {@code exceto}: os vídeos prontos e os envios ainda dentro do
     * prazo (o envio mais velho que {@code enviosDesde} foi abandonado e a fila já apagou o que chegou).
     */
    @Query("select coalesce(sum(v.tamanho), 0L) from ExercicioVideo v "
            + "where (v.situacao = 'OK' or v.criadoEm > :enviosDesde) and v.exercicioId <> :exceto")
    long bytesUsados(Instant enviosDesde, UUID exceto);
}
