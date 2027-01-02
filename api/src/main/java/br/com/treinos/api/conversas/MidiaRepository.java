package br.com.treinos.api.conversas;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Filtradas pela consultoria da sessão ({@code @TenantId}); quem chama já conferiu que pode ver a conversa da mensagem. */
interface MidiaRepository extends JpaRepository<MidiaDoWhatsApp, UUID> {

    Optional<MidiaDoWhatsApp> findByMensagemId(UUID mensagemId);

    List<MidiaDoWhatsApp> findByMensagemIdIn(Collection<UUID> mensagens);

    @Query("select count(x) from MidiaDoWhatsApp x, Mensagem m where m.id = x.mensagemId and m.autorId = :autor "
            + "and x.situacao = :midia and m.situacao = :mensagem")
    long esperandoArquivo(@Param("autor") UUID autor, @Param("midia") MidiaDoWhatsApp.Situacao midia,
                          @Param("mensagem") ConversasDtos.SituacaoDaMensagem mensagem);
}
