package br.com.treinos.api.googleagenda;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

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
    /** A próxima leitura com {@code syncToken} responde 410. */
    volatile boolean syncVencido;
    /** A leitura volta sem o {@code nextSyncToken}: resposta pela metade. */
    volatile boolean pelaMetade;
    /** A próxima alteração é aplicada, mas a resposta se perde (500). */
    volatile boolean respostaPerdida;
    /** {@code /instances} volta sem a lista: resposta pela metade. */
    volatile boolean instanciasPelaMetade;
    /** Resposta de {@code /instances} quando não é 200. */
    volatile int statusDasInstancias;
    /** O que {@code calendarList} devolve. */
    final List<ObjectNode> agendas = new CopyOnWriteArrayList<>();
    /** A leitura de eventos desta agenda responde 500. */
    volatile String eventosForaDe;
    /** {@code calendarList} responde 500. */
    volatile boolean listaFora;
    /** Resposta de {@code GET calendars/id} quando não é 200. */
    volatile int statusDaAgenda;
    /** Corpo cru da próxima leitura de eventos de uma agenda. */
    volatile String corpoDosEventos;
    /** Roda no meio da leitura de eventos, antes da resposta. */
    volatile Runnable duranteALeitura;
    /** Roda no meio da próxima troca do código ou renovação do token. */
    volatile Runnable duranteATroca;
    /** Roda em cada revogação. */
    volatile Runnable duranteARevogacao;
    /** Itens por página da lista. */
    volatile int porPagina;
    /** O que o Google tem, como {@code agendaId/eventoId}, inclusive o cancelado. */
    private final Map<String, ObjectNode> guardados = new ConcurrentHashMap<>();
    private final Map<String, Long> mudadoEm = new ConcurrentHashMap<>();
    /** As ocorrências que {@code /instances} devolve, por {@code agendaId/eventoId}. */
    final Map<String, List<ObjectNode>> instancias = new ConcurrentHashMap<>();
    private final AtomicLong relogio = new AtomicLong();
    private final JsonMapper json = new JsonMapper();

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
        syncVencido = false;
        pelaMetade = false;
        statusDasInstancias = 200;
        instanciasPelaMetade = false;
        respostaPerdida = false;
        porPagina = 250;
        guardados.clear();
        mudadoEm.clear();
        instancias.clear();
        agendas.clear();
        eventosForaDe = null;
        listaFora = false;
        statusDaAgenda = 200;
        corpoDosEventos = null;
        duranteALeitura = null;
        duranteATroca = null;
        duranteARevogacao = null;
    }

    ObjectNode guardado(String agenda, String id) {
        return guardados.get(agenda + "/" + id);
    }

    /** Alguém criou ou mudou um evento direto no Google. */
    void noGoogle(String agenda, ObjectNode evento, Instant quando) {
        evento.put("updated", quando.toString());
        if (!evento.has("status")) {
            evento.put("status", "confirmed");
        }
        String chave = agenda + "/" + evento.path("id").asString();
        guardar(chave, evento);
    }

    /** Alguém apagou o evento direto no Google. */
    void apagarNoGoogle(String agenda, String id, Instant quando) {
        ObjectNode evento = guardados.get(agenda + "/" + id);
        evento.put("status", "cancelled").put("updated", quando.toString());
        guardar(agenda + "/" + id, evento);
    }

    private void guardar(String chave, ObjectNode evento) {
        guardados.put(chave, evento);
        mudadoEm.put(chave, relogio.incrementAndGet());
        if ("cancelled".equals(evento.path("status").asString(""))) {
            eventos.remove(chave);
        } else {
            eventos.add(chave);
        }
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
            Runnable meio = duranteATroca;
            duranteATroca = null;
            if (meio != null) {
                meio.run();
            }
            token(troca, corpo);
        } else if (caminho.equals("/revoke")) {
            if (duranteARevogacao != null) {
                duranteARevogacao.run();
            }
            responder(troca, 200, "{}");
        } else if (caminho.equals("/calendar/v3/calendars")) {
            responder(troca, 200, "{\"id\":\"agenda-" + sequencia.incrementAndGet() + "@group.calendar.google.com\"}");
        } else if (caminho.equals("/calendar/v3/users/me/calendarList") && listaFora) {
            responder(troca, 500, "{}");
        } else if (caminho.equals("/calendar/v3/users/me/calendarList")) {
            ObjectNode pagina = json.createObjectNode();
            agendas.forEach(pagina.putArray("items")::add);
            responder(troca, 200, pagina.toString());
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
            responder(troca, statusDaAgenda, "{}");
        } else if (partes.length == 1) {
            eventos.removeIf(evento -> evento.startsWith(partes[0] + "/"));
            guardados.keySet().removeIf(chave -> chave.startsWith(partes[0] + "/"));
            responder(troca, 204, "");
        } else if (partes.length == 2 && metodo.equals("GET") && partes[0].equals(eventosForaDe)) {
            responder(troca, 500, "{}");
        } else if (partes.length == 2 && metodo.equals("GET") && corpoDosEventos != null) {
            String cru = corpoDosEventos;
            corpoDosEventos = null;
            responder(troca, 200, cru);
        } else if (partes.length == 2 && metodo.equals("GET")) {
            Runnable meio = duranteALeitura;
            duranteALeitura = null;
            if (meio != null) {
                meio.run();
            }
            listar(troca, partes[0]);
        } else if (partes.length == 2) {
            ObjectNode evento = (ObjectNode) json.readTree(corpo);
            noGoogle(partes[0], evento, Instant.now());
            responder(troca, 200, "{}");
        } else if (partes.length == 4 && statusDasInstancias != 200) {
            responder(troca, statusDasInstancias, "{}");
        } else if (partes.length == 4 && instanciasPelaMetade) {
            responder(troca, 200, "{}");
        } else if (partes.length == 4) {
            ObjectNode pagina = json.createObjectNode();
            instancias.getOrDefault(partes[0] + "/" + partes[2], List.of()).forEach(pagina.putArray("items")::add);
            if (!pagina.has("items")) {
                pagina.putArray("items");
            }
            responder(troca, 200, pagina.toString());
        } else {
            String chave = partes[0] + "/" + partes[2];
            ObjectNode atual = guardados.get(chave);
            if (metodo.equals("DELETE")) {
                if (!eventos.contains(chave)) {
                    responder(troca, atual == null ? 404 : 410, "{}");
                    return;
                }
                apagarNoGoogle(partes[0], partes[2], Instant.now());
                responder(troca, 204, "");
            } else if (atual == null) {
                responder(troca, 404, "{}");
            } else {
                ObjectNode novo = (ObjectNode) json.readTree(corpo);
                if (metodo.equals("PATCH")) {
                    novo = mesclar(atual.deepCopy(), novo);
                } else {
                    novo.put("id", partes[2]);
                }
                noGoogle(partes[0], novo, Instant.now());
                int status = respostaPerdida ? 500 : 200;
                respostaPerdida = false;
                responder(troca, status, "{}");
            }
        }
    }

    /** Como o PATCH do Google: o que não vem fica; nulo apaga. */
    private static ObjectNode mesclar(ObjectNode atual, ObjectNode novo) {
        novo.propertyNames().forEach(campo -> {
            JsonNode valor = novo.get(campo);
            if (valor.isNull()) {
                atual.remove(campo);
            } else if (valor.isObject() && atual.path(campo).isObject()) {
                mesclar((ObjectNode) atual.get(campo), (ObjectNode) valor);
            } else {
                atual.set(campo, valor);
            }
        });
        return atual;
    }

    private void listar(HttpExchange troca, String agenda) throws IOException {
        Map<String, String> consulta = new HashMap<>();
        for (String parte : troca.getRequestURI().getRawQuery().split("&")) {
            String[] kv = parte.split("=", 2);
            consulta.put(kv[0], URLDecoder.decode(kv[1], StandardCharsets.UTF_8));
        }
        String token = consulta.get("syncToken");
        if (token != null && syncVencido) {
            syncVencido = false;
            responder(troca, 410, "{}");
            return;
        }
        long desde = token == null ? 0 : Long.parseLong(token.substring(1));
        List<String> chaves = guardados.keySet().stream()
                .filter(chave -> chave.startsWith(agenda + "/") && mudadoEm.get(chave) > desde)
                .sorted(Comparator.comparing(mudadoEm::get)).toList();
        int de = Integer.parseInt(consulta.getOrDefault("pageToken", "0"));
        ObjectNode pagina = json.createObjectNode();
        var itens = pagina.putArray("items");
        chaves.stream().skip(de).limit(porPagina).forEach(chave -> itens.add(guardados.get(chave)));
        if (de + porPagina < chaves.size()) {
            pagina.put("nextPageToken", String.valueOf(de + porPagina));
        } else if (!pelaMetade) {
            pagina.put("nextSyncToken", "t" + relogio.get());
        }
        responder(troca, 200, pagina.toString());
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
