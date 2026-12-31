package br.com.treinos.api.posts;

import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** "Papel de parede", nos Materiais dos Posts. O arquivo é POST porque desenha a imagem e conta no limite. */
@RestController
public class PapelDeParedeController {

    public record ArquivoRequest(ArteDaLogo.Modelo modelo, ArteDoPapelDeParede.Tela formato) {
    }

    private final PapelDeParedeService papeis;

    public PapelDeParedeController(PapelDeParedeService papeis) {
        this.papeis = papeis;
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/papeis-de-parede")
    public List<PapelDeParedeService.Previa> previas() {
        return papeis.previas();
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping("/posts/papeis-de-parede/arquivo")
    public ResponseEntity<byte[]> arquivo(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody ArquivoRequest request) {
        if (request.modelo() == null || request.formato() == null) {
            throw PostException.papelDeParede();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_PNG)
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"papel-de-parede.png\"")
                .body(papeis.png(eu, request.modelo(), request.formato()));
    }
}
