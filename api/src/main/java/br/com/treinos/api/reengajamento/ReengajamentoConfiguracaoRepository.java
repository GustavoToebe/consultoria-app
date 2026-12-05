package br.com.treinos.api.reengajamento;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}): no máximo uma linha. */
public interface ReengajamentoConfiguracaoRepository extends JpaRepository<ReengajamentoConfiguracao, UUID> {

    @Query("select c from ReengajamentoConfiguracao c")
    Optional<ReengajamentoConfiguracao> daConsultoria();
}
