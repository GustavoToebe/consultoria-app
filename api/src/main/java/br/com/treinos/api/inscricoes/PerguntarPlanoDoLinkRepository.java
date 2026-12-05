package br.com.treinos.api.inscricoes;

import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Consultas dirigidas da coluna {@code questionario.perguntar_plano} (ver {@link PerguntarPlanoDoLink}). Todas saem
 * filtradas pela consultoria da sessão (ou do link público, dentro do {@code TenantContext}); retornam escalares, então nada
 * fica na sessão do Hibernate e a leitura depois do update nunca vê valor velho.
 */
interface PerguntarPlanoDoLinkRepository extends Repository<PerguntarPlanoDoLink, UUID> {

    /** Vazio se o questionário não existe nesta consultoria. */
    @Query("select p.perguntarPlano from PerguntarPlanoDoLink p where p.id = :id")
    Optional<Boolean> doLink(UUID id);

    /** Os questionários da consultoria que NÃO perguntam o plano (o padrão da coluna é perguntar). */
    @Query("select p.id from PerguntarPlanoDoLink p where p.perguntarPlano = false")
    Set<UUID> semPerguntar();

    /** Chamar depois de gravar e dar flush no questionário. */
    @Modifying
    @Query("update PerguntarPlanoDoLink p set p.perguntarPlano = :valor where p.id = :id")
    int gravar(UUID id, boolean valor);
}
