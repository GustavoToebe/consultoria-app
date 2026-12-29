package br.com.treinos.api.googleagenda;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

/** Os pedaços do Google que a API chama (token, revogação e Calendar v3), num servidor local. Nada sai da máquina. */
final class GoogleDeMentira {

    record Chamada(String metodo, String caminho, String consulta, String corpo) { }

    final List<Chamada> chamadas = new CopyOnWriteArrayList<>();
    /** Eventos que existem, como {@code agendaId/eventoId}. */
    final Set<String> eventos = ConcurrentHashMap.newKeySet();
    volatile String escopo;
    volatile boolean fora;
    volatile boolean acessoRetirado;
    volatile boolean agendaSumiu;
    /** Token e revogação respondem; só o Calendar dá erro. */
    volatile boolean calendarioFora;

    private final AtomicInteger sequencia = new AtomicInteger();
    private final HttpServer servidor;

    GoogleDeMentira() {
        try {
            servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        servidor.createContext("/", this::atender);
        servidor.start();
        zerar();
    }

    void zerar() {
        chamadas.clear();
        eventos.clear();
        escopo = GoogleCliente.ESCOPO;
        fora = false;
        acessoRetirado = false;
        agendaSumiu = false;
        calendarioFora = false;
    }

    String endereco(String caminho) {
        return "http://127.0.0.1:" + servidor.getAddress().getPort() + caminho;
    }

    List<Chamada> chamadas(String metodo, String trecho) {
        return chamadas.stream().filter(c -> c.metodo().equals(metodo) && c.caminho().contains(trecho)).toList();
    }

    private void atender(HttpExchange troca) throws IOException {
        String metodo = troca.getRequestMethod();
        String caminho = URLDecoder.decode(troca.getRequestURI().getRawPath(), StandardCharsets.UTF_8);
        String corpo = new String(troca.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        chamadas.add(new Chamada(metodo, caminho, troca.getRequestURI().getRawQuery(), corpo));
        if (fora || (calendarioFora && caminho.startsWith("/calendar/"))) {
            responder(troca, 500, "{}");
        } else if (caminho.equals("/token")) {
            token(troca, corpo);
        } else if (caminho.equals("/revoke")) {
            responder(troca, 200, "{}");
        } else if (caminho.equals("/calendar/v3/calendars")) {
            responder(troca, 200, "{\"id\":\"agenda-" + sequencia.incrementAndGet() + "@group.calendar.google.com\"}");
        } else {
            calendario(troca, metodo, caminho.substring("/calendar/v3/calendars/".length()), corpo);
        }
    }

    private void token(HttpExchange troca, String corpo) throws IOException {
        if (acessoRetirado && corpo.contains("grant_type=refresh_token")) {
            responder(troca, 400, "{\"error\":\"invalid_grant\"}");
            return;
        }
        int n = sequencia.incrementAndGet();
        responder(troca, 200, "{\"access_token\":\"acesso-ficticio-" + n + "\",\"refresh_token\":\"renovacao-ficticia-" + n
                + "\",\"scope\":\"" + escopo + "\"}");
    }

    /** {@code resto} = {@code agendaId}, {@code agendaId/events} ou {@code agendaId/events/eventoId}. */
    private void calendario(HttpExchange troca, String metodo, String resto, String corpo) throws IOException {
        String[] partes = resto.split("/");
        if (agendaSumiu) {
            responder(troca, 404, "{}");
        } else if (partes.length == 1 && metodo.equals("GET")) {
            responder(troca, 200, "{}");
        } else if (partes.length == 1) {
            eventos.removeIf(evento -> evento.startsWith(partes[0] + "/"));
            responder(troca, 204, "");
        } else if (partes.length == 2) {
            String id = corpo.replaceFirst("(?s).*?\"id\":\"([^\"]+)\".*", "$1");
            eventos.add(partes[0] + "/" + id);
            responder(troca, 200, "{}");
        } else {
            String chave = partes[0] + "/" + partes[2];
            if (metodo.equals("DELETE")) {
                responder(troca, eventos.remove(chave) ? 204 : 404, "");
            } else {
                responder(troca, eventos.contains(chave) ? 200 : 404, "{}");
            }
        }
    }

    private static void responder(HttpExchange troca, int status, String corpo) throws IOException {
        byte[] bytes = corpo.getBytes(StandardCharsets.UTF_8);
        troca.sendResponseHeaders(status, status == 204 || bytes.length == 0 ? -1 : bytes.length);
        if (status != 204 && bytes.length > 0) {
            troca.getResponseBody().write(bytes);
        }
        troca.close();
    }
}
