package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.MensagemResponse;
import br.com.treinos.api.conversas.MidiaDtos.EnviarMidiaRequest;
import br.com.treinos.api.conversas.MidiaDtos.EnvioIniciado;
import br.com.treinos.api.conversas.MidiaDtos.LinkDeMidia;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Os arquivos de uma conversa. Nada de nome ou legenda no endereço; nada em cache. */
@RestController
@ExigeConversas
public class MidiaDasConversasController {

    private static final String VER = "hasAuthority('PERM_WHATSAPP_CONVERSAS_VER')";
    private static final String RESPONDER = "hasAuthority('PERM_WHATSAPP_CONVERSAS_RESPONDER')";

    private final MidiaDasConversas servico;

    public MidiaDasConversasController(MidiaDasConversas servico) {
        this.servico = servico;
    }

    @PreAuthorize(VER)
    @GetMapping("/whatsapp/conversas/{id}/mensagens/{mensagemId}/midia")
    public ResponseEntity<LinkDeMidia> link(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                            @PathVariable UUID mensagemId) {
        return semCache(servico.link(eu.usuarioId(), id, mensagemId));
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/whatsapp/conversas/{id}/midias")
    public ResponseEntity<EnvioIniciado> iniciar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                 @Valid @RequestBody EnviarMidiaRequest r) {
        return semCache(servico.iniciar(eu.usuarioId(), id, r));
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/whatsapp/conversas/{id}/midias/{mensagemId}/concluir")
    public ResponseEntity<MensagemResponse> concluir(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                     @PathVariable UUID mensagemId) {
        return semCache(servico.concluir(eu.usuarioId(), id, mensagemId));
    }

    private static <T> ResponseEntity<T> semCache(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
