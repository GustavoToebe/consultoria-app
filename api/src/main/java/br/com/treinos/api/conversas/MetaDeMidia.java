package br.com.treinos.api.conversas;

import br.com.treinos.api.whatsapp.MetaCliente;
import br.com.treinos.api.whatsapp.WhatsAppProperties;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;

/**
 * O binário da Meta (baixar e subir mídia), SEMPRE fora de transação. O token só vai para a própria Graph API ou para os
 * endereços de mídia da Meta, sem redirecionamento e com a resposta limitada. Nada do endereço nem da resposta vai a log ou erro.
 */
@Component
public class MetaDeMidia {

    /** A mesma do {@code MetaCliente} (um teste cobra): o envio do arquivo é multipart, que o {@code graph} dele não faz. */
    public static final String VERSAO_DA_API = "v23.0";

    private static final Pattern SERVIDORES_DE_MIDIA = Pattern.compile("(.+\\.)?(fbsbx\\.com|facebook\\.com|fbcdn\\.net|whatsapp\\.net)");
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,100}");

    /** {@code definitiva}: não adianta tentar de novo. */
    static final class Falha extends RuntimeException {
        private static final long serialVersionUID = 1L;

        private final boolean definitiva;

        private Falha(String codigo, boolean definitiva) {
            super(codigo, null, false, false);
            this.definitiva = definitiva;
        }

        String codigo() {
            return getMessage();
        }

        boolean definitiva() {
            return definitiva;
        }
    }

    record Endereco(String url, long bytes) {
        @Override
        public String toString() {
            return "Endereco[...]";
        }
    }

    private final WhatsAppProperties aplicativo;
    private final MetaCliente meta;
    private final HttpClient http;
    private final JsonMapper json = new JsonMapper();

    MetaDeMidia(WhatsAppProperties aplicativo, MetaCliente meta) {
        this.aplicativo = aplicativo;
        this.meta = meta;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(aplicativo.timeoutSegundos()))
                .followRedirects(HttpClient.Redirect.NEVER).build();
    }

    static boolean idValido(String id) {
        return ID.matcher(id).matches();
    }

    /** O endereço de 5 minutos do arquivo. Lança {@link MetaCliente.FalhaNaMeta}. */
    Endereco endereco(String token, String idDaMidia, String phoneNumberId) {
        JsonNode r = meta.graph(token, "/" + idDaMidia + "?phone_number_id=" + phoneNumberId, null);
        return new Endereco(r.path("url").asString(""), r.path("file_size").asLong(0));
    }

    byte[] baixar(String token, String url, long limite) {
        URI destino = daMeta(url);
        return chamar(HttpRequest.newBuilder(destino).header("Authorization", "Bearer " + token).GET(), limite);
    }

    /** Sobe o arquivo para o número e devolve o id da mídia na Meta. O nome enviado é genérico: o da pessoa vai só na mensagem. */
    String subir(String token, String phoneNumberId, byte[] bytes, String mime) {
        String limite = "----overtraining" + UUID.randomUUID();
        ByteArrayOutputStream corpo = new ByteArrayOutputStream(bytes.length + 512);
        escrever(corpo, "--" + limite + "\r\nContent-Disposition: form-data; name=\"messaging_product\"\r\n\r\nwhatsapp\r\n");
        escrever(corpo, "--" + limite + "\r\nContent-Disposition: form-data; name=\"type\"\r\n\r\n" + mime + "\r\n");
        escrever(corpo, "--" + limite + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"arquivo."
                + TiposDeMidia.extensao(mime) + "\"\r\nContent-Type: " + mime + "\r\n\r\n");
        corpo.writeBytes(bytes);
        escrever(corpo, "\r\n--" + limite + "--\r\n");
        byte[] resposta = chamar(HttpRequest.newBuilder(URI.create(aplicativo.metaUrl() + "/" + VERSAO_DA_API + "/" + phoneNumberId + "/media"))
                .header("Authorization", "Bearer " + token).header("Content-Type", "multipart/form-data; boundary=" + limite)
                .POST(HttpRequest.BodyPublishers.ofByteArray(corpo.toByteArray())), 64 * 1024);
        String id;
        try {
            id = json.readTree(resposta).path("id").asString("");
        } catch (RuntimeException e) {
            id = "";
        }
        if (!idValido(id)) {
            throw new Falha("RESPOSTA_INVALIDA", false);
        }
        return id;
    }

    /** A própria Graph API configurada ou, por https, um servidor de mídia da Meta. */
    private URI daMeta(String url) {
        URI u;
        try {
            u = URI.create(url);
        } catch (IllegalArgumentException e) {
            throw new Falha("ENDERECO_RECUSADO", true);
        }
        URI graph = URI.create(aplicativo.metaUrl());
        boolean aMesma = graph.getScheme().equals(u.getScheme()) && graph.getRawAuthority().equals(u.getRawAuthority());
        boolean deMidia = "https".equals(u.getScheme()) && u.getRawUserInfo() == null && u.getHost() != null
                && SERVIDORES_DE_MIDIA.matcher(u.getHost()).matches();
        if (!aMesma && !deMidia) {
            throw new Falha("ENDERECO_RECUSADO", true);
        }
        return u;
    }

    private byte[] chamar(HttpRequest.Builder pedido, long limite) {
        Duration prazo = Duration.ofSeconds(aplicativo.timeoutSegundos() * 6L);
        var futuro = http.sendAsync(pedido.timeout(prazo).build(),
                HttpResponse.BodyHandlers.limiting(HttpResponse.BodyHandlers.ofByteArray(), limite));
        HttpResponse<byte[]> resposta;
        try {
            resposta = futuro.get(prazo.toSeconds(), TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            futuro.cancel(true);
            throw new Falha("HttpTimeoutException", false);
        } catch (ExecutionException e) {
            throw new Falha(e.getCause().getClass().getSimpleName(), false);
        } catch (InterruptedException e) {
            futuro.cancel(true);
            Thread.currentThread().interrupt();
            throw new Falha("InterruptedException", false);
        }
        int status = resposta.statusCode();
        if (status / 100 != 2) {
            throw new Falha("HTTP_" + status, status / 100 == 4 && status != 429 && status != 408);
        }
        return resposta.body();
    }

    private static void escrever(ByteArrayOutputStream saida, String texto) {
        saida.writeBytes(texto.getBytes(StandardCharsets.UTF_8));
    }
}
