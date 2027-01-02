package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.MensagemResponse;
import br.com.treinos.api.conversas.RespostasEModelosDtos.EnviarModeloRequest;
import br.com.treinos.api.conversas.RespostasEModelosDtos.ModeloResponse;
import br.com.treinos.api.conversas.RespostasEModelosDtos.RespostaProntaRequest;
import br.com.treinos.api.conversas.RespostasEModelosDtos.RespostaProntaResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Respostas prontas e modelos aprovados: de quem responde. */
@RestController
@ExigeConversas
public class RespostasEModelosController {

    private static final String RESPONDER = "hasAuthority('PERM_WHATSAPP_CONVERSAS_RESPONDER')";

    private final RespostasProntasService respostas;
    private final ModelosDasConversas modelos;

    public RespostasEModelosController(RespostasProntasService respostas, ModelosDasConversas modelos) {
        this.respostas = respostas;
        this.modelos = modelos;
    }

    @PreAuthorize(RESPONDER)
    @GetMapping("/whatsapp/conversas/respostas")
    public ResponseEntity<List<RespostaProntaResponse>> listar() {
        return semCache(respostas.listar());
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/whatsapp/conversas/respostas")
    public ResponseEntity<RespostaProntaResponse> criar(@Valid @RequestBody RespostaProntaRequest r) {
        return semCache(respostas.criar(r));
    }

    @PreAuthorize(RESPONDER)
    @PutMapping("/whatsapp/conversas/respostas/{respostaId}")
    public ResponseEntity<RespostaProntaResponse> alterar(@PathVariable UUID respostaId, @Valid @RequestBody RespostaProntaRequest r) {
        return semCache(respostas.alterar(respostaId, r));
    }

    @PreAuthorize(RESPONDER)
    @DeleteMapping("/whatsapp/conversas/respostas/{respostaId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void apagar(@PathVariable UUID respostaId) {
        respostas.apagar(respostaId);
    }

    @PreAuthorize(RESPONDER)
    @GetMapping("/whatsapp/conversas/modelos")
    public ResponseEntity<List<ModeloResponse>> modelos() {
        return semCache(modelos.listar());
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/whatsapp/conversas/{id}/modelos")
    public ResponseEntity<MensagemResponse> enviarModelo(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                         @Valid @RequestBody EnviarModeloRequest r) {
        return semCache(modelos.enviar(eu.usuarioId(), id, r));
    }

    private static <T> ResponseEntity<T> semCache(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
