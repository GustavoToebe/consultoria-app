package br.com.treinos.api.pagamentos;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

/** Toda consulta sai filtrada pela consultoria da sessão ({@code @TenantId}). */
public interface CredencialPagamentoRepository extends JpaRepository<CredencialPagamento, UUID> {

    Optional<CredencialPagamento> findByProvedor(String provedor);

    /** Gravar um link pré-aceite e trocar ou remover a credencial ficam em série: nenhum link nasce com a conta antiga. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CredencialPagamento c where c.provedor = :provedor")
    Optional<CredencialPagamento> buscarParaAlterar(String provedor);

    boolean existsByProvedor(String provedor);
}
