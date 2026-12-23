package br.com.treinos.api.dominioemail;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** A API de domínios do Resend de mentira (servidor do JDK, sem rede). Nunca fala com o Resend real. */
final class ResendDeMentira {

    record Chamada(String metodo, String caminho, String corpo, String autorizacao) {
    }

    private final HttpServer servidor;
    final List<Chamada> chamadas = new CopyOnWriteArrayList<>();
    /** id → nome do domínio. */
    final Map<String, String> dominios = new ConcurrentHashMap<>();
    /** A situação que o {@code GET} devolve. */
    volatile String status = "not_started";
    /** Com true, toda chamada responde 500. */
    volatile boolean foraDoAr;
    /** Roda dentro do tratador do {@code POST /domains}, antes de responder (para a corrida entre consultorias). */
    volatile Runnable aoCriar = () -> { };

    ResendDeMentira() {
        try {
            servidor = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        servidor.createContext("/", this::tratar);
        servidor.start();
    }

    String url() {
        return "http://127.0.0.1:" + servidor.getAddress().getPort();
    }

    void zerar() {
        chamadas.clear();
        dominios.clear();
        status = "not_started";
        foraDoAr = false;
        aoCriar = () -> { };
    }

    long chamadas(String metodo) {
        return chamadas.stream().filter(c -> c.metodo().equals(metodo)).count();
    }

    private void tratar(HttpExchange troca) throws IOException {
        String corpo = new String(troca.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        String metodo = troca.getRequestMethod();
        String caminho = troca.getRequestURI().getPath();
        chamadas.add(new Chamada(metodo, caminho, corpo, troca.getRequestHeaders().getFirst("Authorization")));
        String id = caminho.replaceFirst("^/domains/?", "").replace("/verify", "");
        int codigo = 200;
        String resposta;
        if (foraDoAr) {
            codigo = 500;
            resposta = "{\"name\":\"internal_server_error\",\"message\":\"fora\"}";
        } else if (metodo.equals("POST") && caminho.equals("/domains")) {
            Matcher m = Pattern.compile("\"name\":\"([^\"]+)\"").matcher(corpo);
            String nome = m.find() ? m.group(1) : "";
            if (dominios.containsValue(nome)) {
                codigo = 403;
                resposta = "{\"name\":\"validation_error\",\"message\":\"The " + nome + " domain has been registered already.\"}";
            } else {
                String novo = UUID.randomUUID().toString();
                dominios.put(novo, nome);
                aoCriar.run();
                resposta = dominio(novo);
            }
        } else if (!dominios.containsKey(id)) {
            codigo = 404;
            resposta = "{\"name\":\"not_found\",\"message\":\"Domain not found\"}";
        } else if (metodo.equals("DELETE")) {
            dominios.remove(id);
            resposta = "{\"object\":\"domain\",\"id\":\"" + id + "\",\"deleted\":true}";
        } else if (caminho.endsWith("/verify")) {
            resposta = "{\"object\":\"domain\",\"id\":\"" + id + "\"}";
        } else {
            resposta = dominio(id);
        }
        byte[] bytes = resposta.getBytes(StandardCharsets.UTF_8);
        troca.getResponseHeaders().add("Content-Type", "application/json");
        troca.sendResponseHeaders(codigo, bytes.length);
        troca.getResponseBody().write(bytes);
        troca.close();
    }

    private String dominio(String id) {
        String situacaoDoRegistro = status.equals("verified") ? "verified" : "pending";
        return "{\"object\":\"domain\",\"id\":\"" + id + "\",\"name\":\"" + dominios.get(id) + "\",\"status\":\"" + status
                + "\",\"records\":[{\"record\":\"SPF\",\"name\":\"send\",\"type\":\"MX\",\"ttl\":\"Auto\",\"status\":\""
                + situacaoDoRegistro + "\",\"value\":\"feedback-smtp.exemplo.invalid\",\"priority\":10},"
                + "{\"record\":\"DKIM\",\"name\":\"resend._domainkey\",\"type\":\"TXT\",\"ttl\":\"Auto\",\"status\":\""
                + situacaoDoRegistro + "\",\"value\":\"p=CHAVE-PUBLICA-FICTICIA\"}]}";
    }
}
