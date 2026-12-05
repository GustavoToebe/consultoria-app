package br.com.treinos.api.listadeespera;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.VerificacaoHumana;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.Map;

/**
 * Lista de espera da landing de pré-lançamento ({@code www.overtraining.app}, outro site): sem login e sem cookie, com CORS só para
 * a landing ({@code SecurityConfig}). O contrato é o que o {@code site/lp/js/site.js} lê, não o formato de erro do app: 201
 * {@code {"ok":true,"comunidade":"<link do grupo de avisos no WhatsApp>"}} (também para e-mail repetido; sem o link configurado, só
 * {@code {"ok":true}}), a isca preenchida recebe só {@code {"ok":true}} e não grava nada (o link não sai sem o Turnstile),
 * 400 {@code {"erros":{campo: mensagem}}}, 403 se o Turnstile recusar, 413 acima de 4 KB, 415 sem JSON e 429 com {@code Retry-After}.
 *
 * <p>Ordem: limite por IP (todo envio conta), corpo, isca, validação, Turnstile (hostname do www e action {@code lista_espera}),
 * limite por e-mail (só depois do Turnstile, para tokens falsos não travarem o e-mail de outra pessoa) e gravação. O IP é o
 * {@code getRemoteAddr()}, que no perfil docker o Tomcat tira do X-Forwarded-For do Caddy (o mesmo do limite de login).
 */
@RestController
public class ListaDeEsperaController {

    public static final String CAMINHO = "/publico/lista-de-espera";
    public static final String ORIGEM = "https://www.overtraining.app";
    static final String HOSTNAME = "www.overtraining.app";
    static final String ACTION = "lista_espera";
    static final int CORPO_MAXIMO = 4096;

    private static final Map<String, Object> OK = Map.of("ok", true);

    private final ListaDeEspera listaDeEspera;
    private final LimiteTentativas limite;
    private final VerificacaoHumana verificacao;
    private final JsonMapper json;

    public ListaDeEsperaController(ListaDeEspera listaDeEspera, LimiteTentativas limite, VerificacaoHumana verificacao,
                                   JsonMapper json) {
        this.listaDeEspera = listaDeEspera;
        this.limite = limite;
        this.verificacao = verificacao;
        this.json = json;
    }

    @PostMapping(path = CAMINHO, consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("permitAll()")
    public ResponseEntity<Map<String, Object>> inscrever(InputStream entrada, HttpServletRequest http) throws IOException {
        String ip = http.getRemoteAddr();
        limite.listaDeEspera(ip);
        // Lido com teto: um corpo sem Content-Length (em partes) também para em 4 KB.
        byte[] corpo = http.getContentLengthLong() > CORPO_MAXIMO ? null : entrada.readNBytes(CORPO_MAXIMO + 1);
        if (corpo == null || corpo.length > CORPO_MAXIMO) {
            return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE).body(Map.of("erros", Map.of("corpo", "O envio passou do tamanho máximo.")));
        }
        JsonNode raiz;
        try {
            raiz = json.readTree(corpo);
        } catch (JacksonException e) {
            raiz = null;
        }
        if (raiz == null || !raiz.isObject()) {
            return erros(Map.of("corpo", "Não foi possível ler o formulário. Tente de novo."));
        }
        if (!raiz.path("site").asString("").isBlank()) {
            return ResponseEntity.status(HttpStatus.CREATED).body(OK); // isca: robô preencheu o campo escondido
        }
        ListaDeEspera.Validacao validacao = ListaDeEspera.validar(raiz);
        if (!validacao.erros().isEmpty()) {
            return erros(validacao.erros());
        }
        JsonNode token = raiz.path("turnstileToken");
        verificacao.exigirDoSite(token.isString() ? token.stringValue() : null, ip, HOSTNAME, ACTION);
        limite.listaDeEsperaPorEmail(validacao.inscrito().email());
        listaDeEspera.gravar(validacao.inscrito());
        String comunidade = listaDeEspera.comunidadeUrl();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(comunidade.isEmpty() ? OK : Map.<String, Object>of("ok", true, "comunidade", comunidade));
    }

    private static ResponseEntity<Map<String, Object>> erros(Map<String, String> erros) {
        return ResponseEntity.badRequest().body(Map.of("erros", erros));
    }
}
