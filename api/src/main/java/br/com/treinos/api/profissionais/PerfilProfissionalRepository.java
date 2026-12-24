package br.com.treinos.api.profissionais;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Perfis da consultoria da sessão ({@code @TenantId}). */
interface PerfilProfissionalRepository extends JpaRepository<PerfilProfissional, UUID> {

    Optional<PerfilProfissional> findByUsuarioId(UUID usuarioId);

    List<PerfilProfissional> findAllByOrderByNomePublicoAscIdAsc();

    List<PerfilProfissional> findByPublicadoTrue();
}
