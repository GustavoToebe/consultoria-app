package br.com.treinos.api.pagamentos;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Toda consulta sai filtrada pela consultoria da sessão; os {@code update} em massa repetem a consultoria no filtro. */
public interface CategoriaFinanceiraRepository extends JpaRepository<CategoriaFinanceira, UUID> {

    List<CategoriaFinanceira> findAllByOrderByNomeAscIdAsc();

    Optional<CategoriaFinanceira> findByGrupoAndChave(GrupoDeCategoria grupo, String chave);

    @Query("select k.id from CategoriaFinanceira k where exists (select 1 from LancamentoFinanceiro l where l.categoriaId = k.id) "
            + "or exists (select 1 from SerieDeLancamento s where s.categoriaId = k.id)")
    List<UUID> usadas();

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update LancamentoFinanceiro l set l.categoria = :nome where l.consultoriaId = :consultoriaId and l.categoriaId = :id")
    void renomearNosLancamentos(UUID consultoriaId, UUID id, String nome);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update SerieDeLancamento s set s.categoria = :nome where s.consultoriaId = :consultoriaId and s.categoriaId = :id")
    void renomearNasSeries(UUID consultoriaId, UUID id, String nome);
}
