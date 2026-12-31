package br.com.treinos.api.conversas;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

/** Toda consulta sai filtrada pela consultoria da sessão ({@code @TenantId}); há no máximo uma conexão por consultoria. */
public interface ConexaoDeConversasRepository extends JpaRepository<ConexaoDeConversas, UUID> {

    Optional<ConexaoDeConversas> findFirstBy();
}
