package br.com.treinos.api.profissionais;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Fotos da consultoria da sessão ({@code @TenantId}). */
interface PerfilProfissionalFotoRepository extends JpaRepository<PerfilProfissionalFoto, UUID> {

    /** Que perfil tem foto e desde quando, sem carregar os bytes. */
    record ComFoto(UUID perfilId, Instant atualizadaEm) {
    }

    @Query("select new br.com.treinos.api.profissionais.PerfilProfissionalFotoRepository$ComFoto(f.perfilId, f.atualizadaEm) "
            + "from PerfilProfissionalFoto f where f.perfilId in :ids")
    List<ComFoto> quaisTemFoto(List<UUID> ids);
}
