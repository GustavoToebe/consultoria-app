package br.com.treinos.api.pagamentos;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ContaPadraoRepository extends JpaRepository<ContaPadraoDoRecebimento, UUID> {

    Optional<ContaPadraoDoRecebimento> findByOrigem(OrigemDoRecebimento origem);

    List<ContaPadraoDoRecebimento> findByContaId(UUID contaId);
}
