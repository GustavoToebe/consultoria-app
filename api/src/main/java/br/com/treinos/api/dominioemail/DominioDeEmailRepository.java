package br.com.treinos.api.dominioemail;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

interface DominioDeEmailRepository extends JpaRepository<DominioDeEmail, UUID> {

    /** A da consultoria da requisição ({@code @TenantId}). */
    Optional<DominioDeEmail> findFirstBy();
}
