package br.com.treinos.api.whatsapp;

import br.com.plataforma.comum.web.CorpoExcedidoException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.Semaphore;

/**
 * Rotas públicas que a Meta chama (webhook). A autoridade não é um login: o {@code GET} confere o verify token e o {@code POST}
 * a assinatura do corpo cru, ambos no serviço. O corpo é lido à mão, cru e com teto ({@code @RequestBody} o
 * reinterpretaria antes da assinatura): 64 KiB só com os avisos e 3 MiB com as conversas, fora do limite geral de 1 MiB
 * ({@code LimiteDoWebhookDaMeta}). É a exceção ao {@link ExigeWhatsApp}: o webhook também serve as
 * conversas, então responde 503 só com as duas chaves desligadas ({@link WhatsAppWebhookService#exigirLigado}).
 * Como é anônima e o corpo é grande, só {@value #CORPOS_AO_MESMO_TEMPO} são lidos e tratados por vez: sem vaga, 503 e a Meta reentrega.
 */
@RestController
public class WhatsAppWebhookController {

    static final int CORPOS_AO_MESMO_TEMPO = 8;

    private final WhatsAppWebhookService webhook;
    private final Semaphore vagas = new Semaphore(CORPOS_AO_MESMO_TEMPO);

    public WhatsAppWebhookController(WhatsAppWebhookService webhook) {
        this.webhook = webhook;
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/publico/whatsapp/meta")
    public ResponseEntity<String> verificar(@RequestParam(name = "hub.mode", required = false) String modo,
                                            @RequestParam(name = "hub.verify_token", required = false) String verifyToken,
                                            @RequestParam(name = "hub.challenge", required = false) String desafio) {
        webhook.exigirLigado();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.TEXT_PLAIN)
                .body(webhook.verificar(modo, verifyToken, desafio));
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/publico/whatsapp/meta")
    public ResponseEntity<Void> receber(@RequestHeader(name = "X-Hub-Signature-256", required = false) String assinatura,
                                        HttpServletRequest http) throws IOException {
        webhook.exigirLigado();
        webhook.exigirCaraDeAssinatura(assinatura);
        int maximo = webhook.maximoDoCorpo();
        if (http.getContentLengthLong() > maximo) {
            throw new CorpoExcedidoException();
        }
        if (!vagas.tryAcquire()) {
            throw new WhatsAppIndisponivelException();
        }
        try {
            byte[] corpo;
            try (InputStream entrada = http.getInputStream()) {
                // Um byte a mais que o teto basta para saber que passou; o resto não é lido.
                corpo = entrada.readNBytes(maximo + 1);
            }
            webhook.conferir(corpo, assinatura);
            webhook.receber(corpo);
        } finally {
            vagas.release();
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).build();
    }
}
