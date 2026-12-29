package br.com.treinos.api.posts;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.posts.PostDtos.PrevisaoDaReferencia;
import br.com.treinos.api.posts.PostDtos.ReferenciaResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/** "Trazer um link ou print": gasta créditos do assistente, então pede as duas permissões. 503 com o assistente desligado. */
@RestController
@ExigeAgente
public class ReferenciaController {

    private final ReferenciaService referencias;

    public ReferenciaController(ReferenciaService referencias) {
        this.referencias = referencias;
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')")
    @GetMapping("/posts/referencia")
    public PrevisaoDaReferencia previsao() {
        return referencias.previsao();
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')")
    @PostMapping(value = "/posts/referencia", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ReferenciaResponse ler(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestParam(required = false) String link,
                                  @RequestPart(name = "arquivo", required = false) MultipartFile arquivo) throws IOException {
        return referencias.ler(eu, link, arquivo == null ? null : arquivo.getBytes());
    }
}
