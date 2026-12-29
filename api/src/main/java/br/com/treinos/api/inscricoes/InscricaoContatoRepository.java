package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.Crm.ResultadoDoContato;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Contatos da consultoria da sessão ({@code @TenantId}). */
public interface InscricaoContatoRepository extends JpaRepository<InscricaoContato, UUID> {

    java.util.Optional<InscricaoContato> findByPedidoId(UUID pedidoId);

    /** Quais destas têm contato registrado no ciclo atual. */
    @Query("select c.inscricaoId from InscricaoContato c join Inscricao i on i.id = c.inscricaoId "
            + "and i.consultoriaId = c.consultoriaId where i.id in :ids and c.ciclo = i.ciclo")
    List<UUID> comContatoNoCiclo(Collection<UUID> ids);

    /** Os mais recentes primeiro (o detalhe junta com os eventos). */
    List<InscricaoContato> findByInscricaoIdOrderByCriadoEmDesc(UUID inscricaoId, Pageable limite);

    /** Os das inscrições da página, do mais antigo ao mais novo (tentativas sem resposta). */
    List<InscricaoContato> findByInscricaoIdInOrderByCriadoEmAsc(Collection<UUID> inscricaoIds);

    @Query("select count(c) from InscricaoContato c where c.criadoEm >= :inicio and c.criadoEm < :fim")
    long registrados(Instant inicio, Instant fim);

    @Query("select count(c) from InscricaoContato c where c.criadoEm >= :inicio and c.criadoEm < :fim and c.resultado = :resultado")
    long comResultado(Instant inicio, Instant fim, ResultadoDoContato resultado);
}
