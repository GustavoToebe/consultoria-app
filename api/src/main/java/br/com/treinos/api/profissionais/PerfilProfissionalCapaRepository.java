package br.com.treinos.api.profissionais;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Capas da consultoria da sessão ({@code @TenantId}). */
interface PerfilProfissionalCapaRepository extends JpaRepository<PerfilProfissionalCapa, UUID> {

    record ComCapa(UUID perfilId, Instant atualizadaEm) {
    }

    @Query("select new br.com.treinos.api.profissionais.PerfilProfissionalCapaRepository$ComCapa(c.perfilId, c.atualizadaEm) "
            + "from PerfilProfissionalCapa c where c.perfilId in :ids")
    List<ComCapa> quaisTemCapa(List<UUID> ids);

    /** Se o perfil tem capa e desde quando, sem carregar os bytes. */
    @Query("select c.atualizadaEm from PerfilProfissionalCapa c where c.perfilId = :id")
    Optional<Instant> atualizadaEm(UUID id);
}
