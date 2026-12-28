package br.com.treinos.api.avaliacoes;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.avaliacoes.ColetaDtos.AcessoRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.CodigoRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.Convite;
import br.com.treinos.api.avaliacoes.ColetaDtos.EnvioPublicoRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.FormularioExterno;
import br.com.treinos.api.avaliacoes.ColetaDtos.FotoCriada;
import br.com.treinos.api.fotos.VistaDaFoto;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Coleta por convite externo (sem login). O código ({@code APP_URL/coleta-de-avaliacao#codigo=...}) e a confirmação vão só no
 * corpo, nunca no caminho nem na query. Tudo {@code no-store}; limite por IP (os mesmos baldes do link da anamnese).
 */
@RestController
@RequestMapping("/publico/coletas-de-avaliacao")
public class ColetaPublicaController {

    private final ColetaPublicaService coletas;
    private final LimiteTentativas limite;

    public ColetaPublicaController(ColetaPublicaService coletas, LimiteTentativas limite) {
        this.coletas = coletas;
        this.limite = limite;
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/consultar")
    public ResponseEntity<Convite> consultar(@RequestBody @Valid CodigoRequest r, HttpServletRequest http) {
        limite.anamnesePublicaConsulta(http.getRemoteAddr());
        return semCache(coletas.consultar(r.codigo()));
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/abrir")
    public ResponseEntity<FormularioExterno> abrir(@RequestBody @Valid AcessoRequest r, HttpServletRequest http) {
        limite.anamnesePublicaEnvio(http.getRemoteAddr());
        return semCache(coletas.abrir(r.codigo(), r.confirmacao()));
    }

    @PreAuthorize("permitAll()")
    @PostMapping(value = "/fotos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<FotoCriada> subirFoto(@RequestPart("codigo") String codigo, @RequestPart("confirmacao") String confirmacao,
                                                @RequestPart("vista") String vista, @RequestPart("arquivo") MultipartFile arquivo,
                                                HttpServletRequest http) {
        limite.anamnesePublicaFoto(http.getRemoteAddr());
        VistaDaFoto qual = java.util.Arrays.stream(VistaDaFoto.values()).filter(v -> v.name().equals(vista)).findFirst()
                .orElseThrow(ColetaPublicaAcoes::linkInvalido);
        return semCache(new FotoCriada(coletas.subirFoto(codigo, confirmacao, qual, ColetaController.bytes(arquivo))));
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/enviar")
    public ResponseEntity<Void> enviar(@RequestBody @Valid EnvioPublicoRequest r, HttpServletRequest http) {
        limite.anamnesePublicaEnvio(http.getRemoteAddr());
        coletas.enviar(r);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    private static <T> ResponseEntity<T> semCache(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
