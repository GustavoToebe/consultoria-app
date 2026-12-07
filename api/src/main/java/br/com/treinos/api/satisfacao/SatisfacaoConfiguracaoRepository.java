package br.com.treinos.api.satisfacao;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}): no máximo uma linha. */
public interface SatisfacaoConfiguracaoRepository extends JpaRepository<SatisfacaoConfiguracao, UUID> {

    @Query("select c from SatisfacaoConfiguracao c")
    Optional<SatisfacaoConfiguracao> daConsultoria();
}
