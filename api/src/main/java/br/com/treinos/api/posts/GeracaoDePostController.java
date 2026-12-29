package br.com.treinos.api.posts;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.posts.PostDtos.ConsumoResponse;
import br.com.treinos.api.posts.PostDtos.GerarRequest;
import br.com.treinos.api.posts.PostDtos.PostResponse;
import br.com.treinos.api.posts.PostDtos.RefazerRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Texto do post escrito com IA: gasta créditos do assistente, então pede as duas permissões. 503 com o assistente desligado. */
@RestController
@ExigeAgente
public class GeracaoDePostController {

    private final GeracaoDePostService geracao;

    public GeracaoDePostController(GeracaoDePostService geracao) {
        this.geracao = geracao;
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')")
    @GetMapping("/posts/geracao/consumo")
    public ConsumoResponse consumo(@RequestParam(defaultValue = "1") int paginas, @RequestParam(required = false) String forca) {
        return geracao.consumo(paginas, forca);
    }

    /** Responde na hora, com o post em {@code GERANDO}: a tela acompanha pelo {@code GET /posts/{id}}. */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')")
    @PostMapping("/posts/{id}/gerar")
    public PostResponse gerar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id, @RequestBody GerarRequest request) {
        return geracao.gerar(eu, id, request);
    }

    /** {@code pagina}: índice a partir de 0. */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')")
    @PostMapping("/posts/{id}/paginas/{pagina}/refazer")
    public PostResponse refazer(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id, @PathVariable int pagina,
                                @RequestBody RefazerRequest request) {
        return geracao.refazer(eu, id, pagina, request);
    }
}
