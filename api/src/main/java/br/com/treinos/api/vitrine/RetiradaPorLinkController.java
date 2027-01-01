package br.com.treinos.api.vitrine;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.VerificacaoHumana;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.LinkDeRetiradaPedido;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.LinkDeRetiradaRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.LinkRecebidoRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.OQueRetirar;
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
 * Retirada da avaliação e das fotos sem login, para quem está sem acesso. Fora das chaves da vitrine de propósito: retirar consentimento vale
 * sempre. Só POST: abrir o link não apaga nada. O token e o e-mail vão no corpo, nunca no caminho.
 */
@RestController
@RequestMapping("/publico/retirada-de-avaliacao")
public class RetiradaPorLinkController {

    static final String PEDIDO = "Se houver avaliação ou fotos com este e-mail numa conta sem acesso ao app, enviamos o link para retirar.";

    private final RetiradaPorLinkService retirada;
    private final LimiteTentativas limite;

    private final VerificacaoHumana verificacao;

    public RetiradaPorLinkController(RetiradaPorLinkService retirada, LimiteTentativas limite, VerificacaoHumana verificacao) {
        this.retirada = retirada;
        this.limite = limite;
        this.verificacao = verificacao;
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/link")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public LinkDeRetiradaPedido pedir(@RequestBody @Valid LinkDeRetiradaRequest request, HttpServletRequest http) {
        verificacao.exigir(request.turnstileToken(), http.getRemoteAddr());
        limite.retiradaDeAvaliacao(http.getRemoteAddr());
        retirada.pedirLink(request.email());
        return new LinkDeRetiradaPedido(PEDIDO);
    }

    /** Só lê (o que a página oferece): não apaga nem gasta o link. */
    @PreAuthorize("permitAll()")
    @PostMapping("/consulta")
    public OQueRetirar consultar(@RequestBody @Valid LinkRecebidoRequest request, HttpServletRequest http) {
        limite.retiradaDeAvaliacao(http.getRemoteAddr());
        return retirada.consultar(request.codigo());
    }

    @PreAuthorize("permitAll()")
    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void retirar(@RequestBody @Valid RetiradaPorLinkRequest request, HttpServletRequest http) {
        limite.retiradaDeAvaliacao(http.getRemoteAddr());
        retirada.retirar(request.codigo(), Boolean.TRUE.equals(request.avaliacao()), Boolean.TRUE.equals(request.fotos()));
    }
}
