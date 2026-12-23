package br.com.treinos.api.importacao.assistida;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.conta.IndisponivelNoTeste;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Leitura de texto colado pelo assistente de IA. Gasta créditos ({@code AGENTE_USAR}), exige o assistente ligado
 * ({@link ExigeAgente}) e, como toda leitura da importação, fica fechada no teste grátis. A permissão de editar treino ou
 * dieta é do serviço (depende do tipo). Nada é gravado.
 */
@ExigeAgente
@IndisponivelNoTeste
@RestController
public class InterpretacaoDeTextoController {

    private final InterpretacaoDeTextoService service;

    public InterpretacaoDeTextoController(InterpretacaoDeTextoService service) {
        this.service = service;
    }

    @PreAuthorize("hasRole('TREINADOR') and hasAuthority('PERM_AGENTE_USAR')")
    @PostMapping("/agente/interpretar-texto")
    public ResponseEntity<InterpretacaoDeTextoService.TextoInterpretado> interpretar(
            @AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid InterpretacaoDeTextoService.Pedido pedido) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.interpretar(pedido, eu.usuarioId()));
    }
}
