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

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.util.concurrent.Semaphore;

/**
 * Rotas públicas que a Meta chama (webhook). A autoridade não é um login: o {@code GET} confere o verify token e o {@code POST}
 * a assinatura do corpo cru, ambos no serviço. O corpo é lido à mão, cru e com teto próprio de 3 MiB ({@code @RequestBody} o
 * reinterpretaria antes da assinatura), no lugar do teto geral de 1 MiB ({@code LimiteDoWebhookDaMeta}). É a exceção ao
 * {@link ExigeWhatsApp}: o webhook também serve as conversas, então responde 503 só com as duas chaves
 * desligadas ({@link WhatsAppWebhookService#exigirLigado}).
 * Como é anônima, só {@value #CORPOS_AO_MESMO_TEMPO} corpos são tratados por vez, e só {@value #CORPOS_GRANDES_AO_MESMO_TEMPO} grandes
 * ficam na memória: sem vaga, 503 e a Meta reentrega.
 */
@RestController
public class WhatsAppWebhookController {

    static final int CORPOS_AO_MESMO_TEMPO = 8;
    static final int CORPOS_GRANDES_AO_MESMO_TEMPO = 8;
    /** Até aqui o corpo é lido sem vaga: o aviso comum da Meta é pequeno e não pode depender de quem manda devagar. */
    private static final int CORPO_COMUM = 64 * 1024;

    Duration prazoDaLeitura = Duration.ofSeconds(10);

    private final WhatsAppWebhookService webhook;
    private final Semaphore vagas = new Semaphore(CORPOS_AO_MESMO_TEMPO);
    private final Semaphore grandes = new Semaphore(CORPOS_GRANDES_AO_MESMO_TEMPO);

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
        int maximo = WhatsAppWebhookService.MAXIMO_DO_CORPO;
        if (http.getContentLengthLong() > maximo) {
            throw new CorpoExcedidoException();
        }
        boolean grande = false;
        try (InputStream entrada = http.getInputStream()) {
            byte[] corpo = entrada.readNBytes(CORPO_COMUM + 1);
            if (corpo.length > CORPO_COMUM) {
                grande = grandes.tryAcquire();
                if (!grande) {
                    throw new WhatsAppIndisponivelException();
                }
                // Um byte a mais que o teto basta para saber que passou; o resto não é lido.
                corpo = lerOResto(entrada, corpo, maximo + 1);
            }
            if (!vagas.tryAcquire()) {
                throw new WhatsAppIndisponivelException();
            }
            try {
                webhook.conferir(corpo, assinatura);
                webhook.receber(corpo);
            } finally {
                vagas.release();
            }
        } finally {
            if (grande) {
                grandes.release();
            }
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).build();
    }

    /**
     * Com prazo total: quem pinga o corpo grande não fica com a vaga.
     * shortcut: o prazo é visto a cada pedaço que chega; quem se cala de vez só cai no tempo de conexão do Tomcat.
     */
    private byte[] lerOResto(InputStream entrada, byte[] inicio, int teto) throws IOException {
        long fim = System.nanoTime() + prazoDaLeitura.toNanos();
        ByteArrayOutputStream corpo = new ByteArrayOutputStream();
        corpo.writeBytes(inicio);
        byte[] pedaco = new byte[8192];
        int lidos;
        while (corpo.size() < teto && (lidos = entrada.read(pedaco, 0, Math.min(pedaco.length, teto - corpo.size()))) != -1) {
            if (System.nanoTime() - fim >= 0) {
                throw new WhatsAppIndisponivelException();
            }
            corpo.write(pedaco, 0, lidos);
        }
        return corpo.toByteArray();
    }
}
