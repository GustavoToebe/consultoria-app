package br.com.treinos.api.inscricoes;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** As inscrições de um e-mail já confirmado, da mais nova para a mais antiga (filtradas pelo {@code @TenantId}). */
public interface ContatoDaReservaRepository extends Repository<Inscricao, UUID> {

    @Query("select i from Inscricao i where lower(i.email) = lower(:email) order by i.criadaEm desc, i.id")
    List<Inscricao> doEmail(String email);

    @Query("select i from Inscricao i where i.whatsapp = :whatsapp and i.situacao in :situacoes "
            + "and (i.email is null or i.email = '') order by i.criadaEm desc, i.id")
    List<Inscricao> semEmail(String whatsapp, Collection<SituacaoInscricao> situacoes);

    @Query("select count(i) from Inscricao i where i.origemLink = :origem and i.criadaEm > :desde")
    long criadasDesde(String origem, Instant desde);
}
