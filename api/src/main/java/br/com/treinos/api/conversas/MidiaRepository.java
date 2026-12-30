package br.com.treinos.api.conversas;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Filtradas pela consultoria da sessão ({@code @TenantId}); quem chama já conferiu que pode ver a conversa da mensagem. */
interface MidiaRepository extends JpaRepository<MidiaDoWhatsApp, UUID> {

    Optional<MidiaDoWhatsApp> findByMensagemId(UUID mensagemId);

    List<MidiaDoWhatsApp> findByMensagemIdIn(Collection<UUID> mensagens);
}
