package br.com.treinos.api.automacoes;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

/** Filtrado pela consultoria da sessão ({@code @TenantId}). */
public interface RegraDeAutomacaoRepository extends JpaRepository<RegraDeAutomacao, UUID> {

    @Query("select r from RegraDeAutomacao r order by r.criadaEm, r.id")
    List<RegraDeAutomacao> emOrdem();

    @Query("select r from RegraDeAutomacao r where r.ativa = true order by r.criadaEm, r.id")
    List<RegraDeAutomacao> ativas();
}
