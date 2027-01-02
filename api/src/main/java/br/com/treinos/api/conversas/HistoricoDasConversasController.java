package br.com.treinos.api.conversas;

import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.conversas.ConversasDtos.HistoricoResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** O andamento das conversas antigas; pedir é só do perfil Administrador. */
@RestController
@ExigeConversas
public class HistoricoDasConversasController {

    private final SincronizacaoDasConversas servico;
    private final MarcaService marcas;

    public HistoricoDasConversasController(SincronizacaoDasConversas servico, MarcaService marcas) {
        this.servico = servico;
        this.marcas = marcas;
    }

    @PreAuthorize("hasAuthority('PERM_WHATSAPP_CONVERSAS_VER')")
    @GetMapping("/whatsapp/conversas/historico")
    public ResponseEntity<HistoricoResponse> estado() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servico.estado());
    }

    @PreAuthorize("hasAuthority('PERM_WHATSAPP_ALTERAR')")
    @PostMapping("/whatsapp/conversas/historico")
    public ResponseEntity<HistoricoResponse> pedir(@AuthenticationPrincipal UsuarioAutenticado eu) {
        marcas.exigirAdministrador(eu.usuarioId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servico.pedir());
    }
}
