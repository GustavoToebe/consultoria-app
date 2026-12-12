package br.com.treinos.api.atualizacoes;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Itens da lista de atualizações; o {@code @TenantId} vale em todas as consultas. */
public interface AtualizacaoItemRepository extends JpaRepository<AtualizacaoItem, UUID> {

    /** Os itens vivos da pasta, na ordem em que foram criados. */
    @Query("select i from AtualizacaoItem i where i.pastaId = :pastaId and i.removidoEm is null order by i.criadoEm, i.id")
    List<AtualizacaoItem> vivosDaPasta(UUID pastaId);

    /** Os itens vivos de várias pastas (a lista de pastas do aluno), numa consulta. */
    @Query("select i from AtualizacaoItem i where i.pastaId in :pastaIds and i.removidoEm is null order by i.criadoEm, i.id")
    List<AtualizacaoItem> vivosDasPastas(Collection<UUID> pastaIds);

    /** A lista padrão da consultoria (sem pasta). */
    @Query("select i from AtualizacaoItem i where i.pastaId is null order by i.criadoEm, i.id")
    List<AtualizacaoItem> padrao();
}
