package br.com.treinos.api.posts;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.posts.PostDtos.ConsumoResponse;
import br.com.treinos.api.posts.PostDtos.GerarRequest;
import br.com.treinos.api.posts.PostDtos.GerarResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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
    public ConsumoResponse consumo() {
        return geracao.consumo();
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')")
    @PostMapping("/posts/{id}/gerar")
    public GerarResponse gerar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id, @RequestBody GerarRequest request) {
        return geracao.gerar(eu, id, request);
    }
}
