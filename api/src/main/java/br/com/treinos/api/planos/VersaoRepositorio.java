package br.com.treinos.api.planos;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.NoRepositoryBean;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Versões publicadas (treino ou dieta). Já filtradas pela consultoria ({@code @TenantId}). */
@NoRepositoryBean
public interface VersaoRepositorio<V extends VersaoBase> extends JpaRepository<V, UUID> {

    List<V> findByPlanoIdOrderByNumeroAsc(UUID planoId);

    Optional<V> findByPlanoIdAndNumero(UUID planoId, int numero);

    List<V> findByIdIn(Collection<UUID> ids);

    /** A versão mais nova de cada plano já publicado. */
    @Query("select v from #{#entityName} v where v.numero = (select max(x.numero) from #{#entityName} x where x.planoId = v.planoId)")
    List<V> ultimasDeCadaPlano();

    /** A versão mais nova do plano até o número dado e publicada até {@code ate} (a prescrição da época da atualização). */
    Optional<V> findFirstByPlanoIdAndNumeroLessThanEqualAndPublicadoEmLessThanEqualOrderByNumeroDesc(UUID planoId, int numero, Instant ate);
}
