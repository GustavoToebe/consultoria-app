package br.com.treinos.api.pagamentos;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface TransferenciaRepository extends JpaRepository<TransferenciaFinanceira, UUID> {

    Optional<TransferenciaFinanceira> findByPedidoId(UUID pedidoId);

    Page<TransferenciaFinanceira> findAllByOrderByDataDescIdDesc(Pageable pagina);
}
