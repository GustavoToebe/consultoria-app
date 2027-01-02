package br.com.treinos.api.profissionais;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.profissionais.ProfissionaisDtos.EnderecoPublico;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PerfilPublico;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.vitrine.ExigeMarketplace;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.HtmlUtils;

import java.nio.charset.StandardCharsets;
import java.util.Optional;

/**
 * O link com nome ({@code /t/nome}), sem login, com a mesma visibilidade e o mesmo limite por IP da busca de profissionais.
 * {@code /previa} é o HTML que o proxy entrega no lugar do app ao robô que monta a prévia no WhatsApp e no Instagram (ele não
 * executa JavaScript). Só vai o que a página pública já mostra, e todo texto sai escapado.
 */
@ExigeMarketplace
@RestController
@RequestMapping("/publico/enderecos")
public class EnderecoPublicoController {

    private static final MediaType HTML = new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8);
    private static final String NAO_ENCONTRADA = "Página não encontrada.";

    private final ProfissionaisBusca busca;
    private final PerfilProfissionalService perfis;
    private final LimiteTentativas limite;
    private final String appUrl;

    public EnderecoPublicoController(ProfissionaisBusca busca, PerfilProfissionalService perfis, LimiteTentativas limite,
                                     @Value("${treinos.app-url}") String appUrl) {
        this.busca = busca;
        this.perfis = perfis;
        this.limite = limite;
        this.appUrl = appUrl.replaceAll("/+$", "");
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{nome}")
    public EnderecoPublico resolver(@PathVariable String nome, HttpServletRequest http) {
        limite.marketplace(http.getRemoteAddr());
        return perfil(nome).map(p -> new EnderecoPublico(p.codigo(), p.endereco()))
                .orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADA));
    }

    /** O 404 também é HTML: quem pede é um robô ou navegador, e o corpo JSON do erro não serviria. */
    @PreAuthorize("permitAll()")
    @GetMapping("/{nome}/previa")
    public ResponseEntity<String> previa(@PathVariable String nome, HttpServletRequest http) {
        limite.marketplace(http.getRemoteAddr());
        return perfil(nome).map(p -> ResponseEntity.ok().contentType(HTML).body(html(p)))
                .orElseGet(() -> ResponseEntity.status(404).contentType(HTML)
                        .body("<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\"><title>" + NAO_ENCONTRADA
                                + "</title></head><body>" + NAO_ENCONTRADA + "</body></html>"));
    }

    private Optional<PerfilPublico> perfil(String bruto) {
        return busca.porEndereco(EnderecoDoPerfil.normalizar(bruto))
                .map(alvo -> TenantContext.executarComo(alvo.consultoriaId(), () -> perfis.publicoDe(alvo.perfilId())));
    }

    private String html(PerfilPublico p) {
        String pagina = appUrl + "/t/" + p.endereco();
        String consultoria = p.marca().nome();
        String descricao = p.especialidades() == null ? consultoria : p.especialidades() + " · " + consultoria;
        // A logo da consultoria; sem ela a foto do profissional, e por último o ícone do app. Liberados no robots.txt.
        String imagem = appUrl + (p.marca().logoUrl() != null ? "/api" + p.marca().logoUrl()
                : p.temFoto() ? "/api/publico/profissionais/" + p.codigo() + "/foto?largura=800&v=" + p.fotoAtualizadaEm().getEpochSecond()
                : "/icon-512.png");
        return """
                <!doctype html>
                <html lang="pt-BR">
                <head>
                <meta charset="utf-8">
                <title>%1$s</title>
                <meta name="description" content="%2$s">
                <link rel="canonical" href="%3$s">
                <meta property="og:type" content="profile">
                <meta property="og:site_name" content="Overtraining">
                <meta property="og:locale" content="pt_BR">
                <meta property="og:title" content="%1$s">
                <meta property="og:description" content="%2$s">
                <meta property="og:url" content="%3$s">
                <meta property="og:image" content="%4$s">
                <meta name="twitter:card" content="summary">
                </head>
                <body>
                <a href="%3$s">%1$s</a>
                <p>%2$s</p>
                </body>
                </html>
                """.formatted(escapar(p.nome()), escapar(descricao), escapar(pagina), escapar(imagem));
    }

    private static String escapar(String texto) {
        return HtmlUtils.htmlEscape(texto, StandardCharsets.UTF_8.name());
    }
}
