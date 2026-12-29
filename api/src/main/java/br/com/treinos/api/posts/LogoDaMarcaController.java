package br.com.treinos.api.posts;

import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** "Criar a minha logo", nos Materiais dos Posts. POST porque o nome vai no corpo e o arquivo conta no limite. */
@RestController
public class LogoDaMarcaController {

    public record PreviasRequest(String nome) {
    }

    /** Sem {@code variante}, o ZIP com os quatro arquivos; com ela, um PNG. */
    public record ArquivoRequest(String nome, ArteDaLogo.Modelo modelo, ArteDaLogo.Variante variante) {
    }

    private final LogoDaMarcaService logos;

    public LogoDaMarcaController(LogoDaMarcaService logos) {
        this.logos = logos;
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping("/posts/logos/previas")
    public List<LogoDaMarcaService.Previa> previas(@RequestBody PreviasRequest request) {
        return logos.previas(request.nome());
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping("/posts/logos/arquivo")
    public ResponseEntity<byte[]> arquivo(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody ArquivoRequest request) {
        if (request.modelo() == null) {
            throw PostException.nomeDaLogo("Escolha um dos cinco modelos.");
        }
        boolean zip = request.variante() == null;
        byte[] bytes = zip ? logos.zip(eu, request.modelo(), request.nome())
                : logos.png(eu, request.modelo(), request.variante(), request.nome());
        return ResponseEntity.ok()
                .contentType(zip ? MediaType.parseMediaType("application/zip") : MediaType.IMAGE_PNG)
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + (zip ? "logo.zip" : "logo.png") + "\"")
                .body(bytes);
    }
}
