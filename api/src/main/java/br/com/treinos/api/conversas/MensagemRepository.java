package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.Origem;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoDaMensagem;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Filtradas pela consultoria da sessão ({@code @TenantId}); quem chama já conferiu que pode ver a conversa. */
interface MensagemRepository extends JpaRepository<Mensagem, UUID> {

    Optional<Mensagem> findByIdMeta(String idMeta);

    Optional<Mensagem> findByIdAparelho(UUID idAparelho);

    Optional<Mensagem> findByIdAndConversaId(UUID id, UUID conversaId);

    List<Mensagem> findByIdMetaIn(Collection<String> idsMeta);

    @Query("select m from Mensagem m where m.conversaId = :conversa "
            + "and (m.enviadaEm < :antesDe or (m.enviadaEm = :antesDe and m.id < :antesDoId)) order by m.enviadaEm desc, m.id desc")
    List<Mensagem> antes(@Param("conversa") UUID conversa, @Param("antesDe") Instant antesDe, @Param("antesDoId") UUID antesDoId,
                         Limit limite);

    @Query("select m from Mensagem m where m.conversaId = :conversa and m.atualizadoEm >= :desde order by m.atualizadoEm, m.id")
    List<Mensagem> mudadas(@Param("conversa") UUID conversa, @Param("desde") Instant desde, Limit limite);

    /** A última de cada conversa (a prévia da lista), sem reações. */
    @Query("select m from Mensagem m where m.conversaId in :conversas and m.tipo <> br.com.treinos.api.conversas.ConversasDtos.Tipo.REACAO "
            + "and m.enviadaEm = (select max(u.enviadaEm) from Mensagem u where u.conversaId = m.conversaId "
            + "and u.tipo <> br.com.treinos.api.conversas.ConversasDtos.Tipo.REACAO)")
    List<Mensagem> ultimas(@Param("conversas") Collection<UUID> conversas);

    List<Mensagem> findByConversaIdInOrderByEnviadaEmAsc(Collection<UUID> conversas, Limit limite);

    @Query("select count(m) from Mensagem m, Conversa c where c.id = m.conversaId and c.phoneNumberId = :numero "
            + "and m.origem = :origem and m.situacao in :situacoes and m.enviadaEm >= :desde "
            + "and m.tipo <> br.com.treinos.api.conversas.ConversasDtos.Tipo.MODELO")
    long enviadas(@Param("numero") String phoneNumberId, @Param("origem") Origem origem,
                  @Param("situacoes") Collection<SituacaoDaMensagem> situacoes, @Param("desde") Instant desde);
}
