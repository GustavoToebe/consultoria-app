package br.com.treinos.api.vitrine;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.LinkDeRetiradaPedido;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.LinkDeRetiradaRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.RetiradaPorLinkRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Retirada da avaliação sem login, para quem está sem acesso. Fora das chaves da vitrine de propósito: retirar consentimento vale
 * sempre. Só POST: abrir o link não apaga nada. O token e o e-mail vão no corpo, nunca no caminho.
 */
@RestController
@RequestMapping("/publico/retirada-de-avaliacao")
public class RetiradaPorLinkController {

    static final String PEDIDO = "Se houver uma avaliação com este e-mail numa conta sem acesso ao app, enviamos o link para retirar.";

    private final RetiradaPorLinkService retirada;
    private final LimiteTentativas limite;

    public RetiradaPorLinkController(RetiradaPorLinkService retirada, LimiteTentativas limite) {
        this.retirada = retirada;
        this.limite = limite;
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/link")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public LinkDeRetiradaPedido pedir(@RequestBody @Valid LinkDeRetiradaRequest request, HttpServletRequest http) {
        limite.retiradaDeAvaliacao(http.getRemoteAddr());
        retirada.pedirLink(request.email());
        return new LinkDeRetiradaPedido(PEDIDO);
    }

    @PreAuthorize("permitAll()")
    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void retirar(@RequestBody @Valid RetiradaPorLinkRequest request, HttpServletRequest http) {
        limite.retiradaDeAvaliacao(http.getRemoteAddr());
        retirada.retirar(request.codigo());
    }
}
