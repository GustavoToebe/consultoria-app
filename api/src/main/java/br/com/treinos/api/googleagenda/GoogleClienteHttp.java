package br.com.treinos.api.googleagenda;

import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.Temporal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Consumer;
import java.util.stream.Collectors;

/** {@link GoogleCliente} com o HTTP do JDK: tempo máximo curto e sem redirecionamento (o token iria junto). */
@Component
class GoogleClienteHttp implements GoogleCliente {

    /** Só o id volta: a resposta inteira do evento traz o e-mail da conta, que o aviso de privacidade diz não receber. */
    private static final String SO_O_ID = "?fields=id";
    /** Os campos da volta; nada que traga pessoa (criador, organizador, convidado), descrição ou anexo. */
    private static final String CAMPOS = "id,status,updated,summary,location,start,end,recurrence,recurringEventId,originalStartTime";
    /** 40 páginas de 250: mais que isso numa agenda só de compromissos é defeito, não dado. */
    private static final int PAGINAS_MAXIMO = 40;

    /** Nas outras agendas: nunca descrição, local, convidado, criador, organizador ou anexo. */
    private static final String CAMPOS_DE_OUTRA = "items(status,eventType,summary,start,end,htmlLink),nextPageToken";
    private static final int PAGINAS_DE_OUTRA = 4;
    /** "Abrir no Google" só leva ao Google Agenda. */
    private static final List<String> LINKS_DA_AGENDA = List.of("https://www.google.com/calendar/",
            "https://calendar.google.com/");

    private final GoogleAgendaProperties propriedades;
    private final HttpClient http;
    private final JsonMapper json = new JsonMapper();

    GoogleClienteHttp(GoogleAgendaProperties propriedades) {
        this.propriedades = propriedades;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(propriedades.timeoutSegundos()))
                .followRedirects(HttpClient.Redirect.NEVER).build();
    }

    @Override
    public Concessao trocarCodigo(String codigo, String enderecoDeRetorno) {
        JsonNode r = token(Map.of("grant_type", "authorization_code", "code", codigo, "redirect_uri", enderecoDeRetorno));
        return new Concessao(r.path("refresh_token").asString(""), r.path("access_token").asString(""),
                r.path("scope").asString(""));
    }

    @Override
    public String renovar(String tokenDeRenovacao) {
        String acesso = token(Map.of("grant_type", "refresh_token", "refresh_token", tokenDeRenovacao))
                .path("access_token").asString("");
        if (acesso.isEmpty()) {
            throw new Falha("RESPOSTA_INVALIDA");
        }
        return acesso;
    }

    @Override
    public String criarAgenda(String tokenDeAcesso, String nome) {
        ObjectNode corpo = json.createObjectNode().put("summary", nome).put("timeZone", Fuso.BRASILIA.getId());
        HttpResponse<String> r = enviar(api("/calendars" + SO_O_ID, tokenDeAcesso).POST(corpoJson(corpo)));
        if (r.statusCode() == 403) {
            exigir2xx(r, new ContaRecusada());
        }
        exigir2xx(r);
        String id = ler(r.body()).path("id").asString("");
        if (id.isEmpty()) {
            throw new Falha("RESPOSTA_INVALIDA");
        }
        return id;
    }

    @Override
    public boolean agendaExiste(String tokenDeAcesso, String agendaId) {
        HttpResponse<String> r = enviar(api("/calendars/" + codificar(agendaId) + SO_O_ID, tokenDeAcesso).GET());
        if (r.statusCode() == 404 || r.statusCode() == 410) {
            return false;
        }
        exigir2xx(r);
        return true;
    }

    @Override
    public void gravarEvento(String tokenDeAcesso, String agendaId, Evento e) {
        ObjectNode corpo = json.createObjectNode().put("id", e.id()).put("status", "confirmed").put("summary", e.titulo());
        if (e.local() != null) {
            corpo.put("location", e.local());
        }
        if (e.descricao() != null) {
            corpo.put("description", e.descricao());
        }
        quando(corpo.putObject("start"), e.inicio());
        quando(corpo.putObject("end"), e.fim());
        if (!e.recorrencia().isEmpty()) {
            e.recorrencia().forEach(corpo.putArray("recurrence")::add);
        }
        // PUT substitui o evento inteiro (e traz de volta o apagado); o que ainda não existe é inserido com o nosso id.
        HttpResponse<String> r = enviar(api(eventos(agendaId) + "/" + e.id() + SO_O_ID, tokenDeAcesso).PUT(corpoJson(corpo)));
        if (r.statusCode() == 404) {
            r = enviar(api(eventos(agendaId) + SO_O_ID, tokenDeAcesso).POST(corpoJson(corpo)));
            if (r.statusCode() == 404) {
                throw new AgendaNaoEncontrada();
            }
        }
        exigir2xx(r, new Falha("HTTP_403"));
    }

    @Override
    public void apagarEvento(String tokenDeAcesso, String agendaId, String eventoId) {
        exigir2xxOuSumido(enviar(api(eventos(agendaId) + "/" + eventoId, tokenDeAcesso).DELETE()));
    }

    @Override
    public void apagarAgenda(String tokenDeAcesso, String agendaId) {
        exigir2xxOuSumido(enviar(api("/calendars/" + codificar(agendaId), tokenDeAcesso).DELETE()));
    }

    @Override
    public void alterarEvento(String tokenDeAcesso, String agendaId, Evento e, boolean ocorrencia) {
        ObjectNode corpo = json.createObjectNode().put("status", "confirmed").put("location", e.local());
        if (e.titulo() != null) {
            corpo.put("summary", e.titulo());
        }
        // No PATCH o que não vai fica como está: ao trocar entre dia inteiro e com hora, o outro campo vai nulo.
        ObjectNode inicio = corpo.putObject("start");
        ObjectNode fim = corpo.putObject("end");
        for (ObjectNode no : List.of(inicio, fim)) {
            no.putNull(e.inicio() instanceof LocalDate ? "dateTime" : "date");
        }
        quando(inicio, e.inicio());
        quando(fim, e.fim());
        if (!ocorrencia) {
            e.recorrencia().forEach(corpo.putArray("recurrence")::add);
        }
        HttpResponse<String> r = enviar(api(eventos(agendaId) + "/" + codificar(e.id()) + SO_O_ID, tokenDeAcesso)
                .method("PATCH", corpoJson(corpo)));
        // Sumiu de vez (ou a agenda): a leitura é que decide o que fazer.
        exigir2xxOuSumido(r);
    }

    @Override
    public Leitura listar(String tokenDeAcesso, String agendaId, String syncToken) {
        String base = eventos(agendaId) + "?showDeleted=true&singleEvents=false&maxResults=250&fields="
                + codificar("items(" + CAMPOS + "),nextPageToken,nextSyncToken")
                + (syncToken == null ? "" : "&syncToken=" + codificar(syncToken));
        List<Lido> lidos = new ArrayList<>();
        String pagina = null;
        for (int i = 0; i < PAGINAS_MAXIMO; i++) {
            HttpResponse<String> r = enviar(api(base + (pagina == null ? "" : "&pageToken=" + codificar(pagina)),
                    tokenDeAcesso).GET());
            if (r.statusCode() == 410 && syncToken != null) {
                throw new SyncVencido();
            }
            if (r.statusCode() == 404 || r.statusCode() == 410) {
                throw new AgendaNaoEncontrada();
            }
            JsonNode corpo = corpoDaLista(r);
            corpo.path("items").forEach(n -> lidos.add(lido(n)));
            pagina = corpo.path("nextPageToken").asString("");
            if (pagina.isEmpty()) {
                String proximo = corpo.path("nextSyncToken").asString("");
                if (proximo.isEmpty()) {
                    throw new Falha("RESPOSTA_INVALIDA");
                }
                return new Leitura(lidos, proximo);
            }
        }
        throw new Falha("LEITURA_GRANDE_DEMAIS");
    }

    @Override
    public Optional<List<Lido>> instancias(String tokenDeAcesso, String agendaId, String eventoId, Instant de, Instant ate, int maximo) {
        String base = eventos(agendaId) + "/" + codificar(eventoId) + "/instances?maxResults=" + Math.min(maximo, 250)
                + "&timeMin=" + codificar(de.toString()) + "&timeMax=" + codificar(ate.toString()) + "&fields="
                + codificar("items(" + CAMPOS + "),nextPageToken");
        List<Lido> lidos = new ArrayList<>();
        String pagina = "";
        do {
            HttpResponse<String> r = enviar(api(base + (pagina.isEmpty() ? "" : "&pageToken=" + codificar(pagina)),
                    tokenDeAcesso).GET());
            if (r.statusCode() == 404 || r.statusCode() == 410) {
                return Optional.empty();
            }
            JsonNode corpo = corpoDaLista(r);
            corpo.path("items").forEach(n -> {
                Lido l = lido(n);
                if (!l.cancelado() && lidos.size() < maximo) {
                    lidos.add(l);
                }
            });
            pagina = corpo.path("nextPageToken").asString("");
        } while (!pagina.isEmpty() && lidos.size() < maximo);
        return Optional.of(lidos);
    }

    @Override
    public List<Agenda> agendasProprias(String tokenDeAcesso) {
        String base = "/users/me/calendarList?minAccessRole=owner&maxResults=250&fields="
                + codificar("items(id,summary,summaryOverride,backgroundColor,accessRole),nextPageToken");
        List<Agenda> agendas = new ArrayList<>();
        paginas(base, tokenDeAcesso, n -> {
            String id = n.path("id").asString("");
            if (id.isEmpty() || !"owner".equals(n.path("accessRole").asString(""))) {
                return;
            }
            String nome = n.path("summaryOverride").asString(n.path("summary").asString(""));
            // O nome da principal é o e-mail da conta.
            agendas.add(new Agenda(id, nome.isBlank() || nome.equalsIgnoreCase(id) ? "Agenda principal" : nome,
                    textoOuNulo(n, "backgroundColor")));
        });
        return agendas;
    }

    @Override
    public Janela eventosDaAgenda(String tokenDeAcesso, String agendaId, Instant de, Instant ate) {
        String base = eventos(agendaId) + "?singleEvents=true&orderBy=startTime&maxResults=250&timeMin="
                + codificar(de.toString()) + "&timeMax=" + codificar(ate.toString()) + "&timeZone="
                + codificar(Fuso.BRASILIA.getId()) + "&fields=" + codificar(CAMPOS_DE_OUTRA);
        List<DeOutraAgenda> lidos = new ArrayList<>();
        boolean sobrou = paginas(base, tokenDeAcesso, n -> {
            // "Local de trabalho" é um marcador do dia, não um compromisso.
            if ("cancelled".equals(n.path("status").asString(""))
                    || "workingLocation".equals(n.path("eventType").asString(""))) {
                return;
            }
            Temporal inicio = momento(n.path("start"));
            Temporal fim = momento(n.path("end"));
            if (inicio == null || fim == null) {
                return;
            }
            String link = textoOuNulo(n, "htmlLink");
            lidos.add(new DeOutraAgenda(textoOuNulo(n, "summary"), inicio, fim,
                    link != null && LINKS_DA_AGENDA.stream().anyMatch(link::startsWith) ? link : null));
        });
        return new Janela(lidos, sobrou);
    }

    /** Passa cada item das páginas (até o teto); {@code true} = ficou página sem ler. */
    private boolean paginas(String base, String tokenDeAcesso, Consumer<JsonNode> item) {
        String pagina = "";
        for (int i = 0; i < PAGINAS_DE_OUTRA; i++) {
            HttpResponse<String> r = enviar(api(base + (pagina.isEmpty() ? "" : "&pageToken=" + codificar(pagina)),
                    tokenDeAcesso).GET());
            exigir2xx(r, new Falha("HTTP_403"));
            JsonNode corpo = ler(r.body());
            try {
                corpo.path("items").forEach(item);
            } catch (RuntimeException e) {
                // A mensagem de um erro de leitura traz o texto lido (título, data): sai só o motivo.
                throw new Falha("RESPOSTA_INVALIDA");
            }
            pagina = corpo.path("nextPageToken").asString("");
            if (pagina.isEmpty()) {
                return false;
            }
        }
        return true;
    }

    private JsonNode corpoDaLista(HttpResponse<String> r) {
        exigir2xx(r, new ContaRecusada());
        JsonNode corpo = ler(r.body());
        // Sem a lista (mesmo vazia) e sem os tokens, a resposta veio pela metade.
        if (!corpo.path("items").isArray()) {
            throw new Falha("RESPOSTA_INVALIDA");
        }
        return corpo;
    }

    /** Evento sem id, ou vivo sem horário, é resposta pela metade: nada é aplicado. */
    private static Lido lido(JsonNode n) {
        try {
            String id = n.path("id").asString("");
            boolean cancelado = "cancelled".equals(n.path("status").asString(""));
            Temporal inicio = momento(n.path("start"));
            Temporal fim = momento(n.path("end"));
            if (id.isEmpty() || (!cancelado && (inicio == null || fim == null))) {
                throw new Falha("RESPOSTA_INVALIDA");
            }
            List<String> recorrencia = new ArrayList<>();
            n.path("recurrence").forEach(l -> recorrencia.add(l.asString("")));
            String atualizado = n.path("updated").asString("");
            return new Lido(id, cancelado, atualizado.isEmpty() ? null : OffsetDateTime.parse(atualizado).toInstant(),
                    textoOuNulo(n, "summary"), textoOuNulo(n, "location"), inicio, fim,
                    textoOuNulo(n.path("start"), "timeZone"), recorrencia, textoOuNulo(n, "recurringEventId"),
                    momento(n.path("originalStartTime")));
        } catch (java.time.DateTimeException e) {
            throw new Falha("RESPOSTA_INVALIDA");
        }
    }

    private static String textoOuNulo(JsonNode n, String campo) {
        String texto = n.path(campo).asString("");
        return texto.isEmpty() ? null : texto;
    }

    private static Temporal momento(JsonNode n) {
        String dia = n.path("date").asString("");
        if (!dia.isEmpty()) {
            return LocalDate.parse(dia);
        }
        String hora = n.path("dateTime").asString("");
        return hora.isEmpty() ? null : OffsetDateTime.parse(hora).toInstant();
    }

    @Override
    public void revogar(String token) {
        HttpResponse<String> r = enviar(formulario(propriedades.revogacaoUrl(), Map.of("token", token)));
        // 400 = o Google já não conhece o token: é o que se queria.
        if (r.statusCode() != 400) {
            exigir2xx(r);
        }
    }

    private JsonNode token(Map<String, String> pedido) {
        Map<String, String> campos = new java.util.HashMap<>(pedido);
        campos.put("client_id", propriedades.clientId());
        campos.put("client_secret", propriedades.clientSecret());
        HttpResponse<String> r = enviar(formulario(propriedades.tokenUrl(), campos));
        if (r.statusCode() == 400 && "invalid_grant".equals(ler(r.body()).path("error").asString(""))) {
            throw new Revogado();
        }
        exigir2xx(r);
        return ler(r.body());
    }

    private HttpRequest.Builder formulario(String url, Map<String, String> campos) {
        String corpo = campos.entrySet().stream().map(c -> c.getKey() + "=" + codificar(c.getValue()))
                .collect(Collectors.joining("&"));
        return pedido(url).header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(corpo));
    }

    private HttpRequest.Builder api(String caminho, String tokenDeAcesso) {
        return pedido(propriedades.apiUrl() + caminho).header("Authorization", "Bearer " + tokenDeAcesso)
                .header("Content-Type", "application/json");
    }

    private HttpRequest.Builder pedido(String url) {
        return HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(propriedades.timeoutSegundos()))
                .header("Accept", "application/json");
    }

    private HttpRequest.BodyPublisher corpoJson(ObjectNode corpo) {
        return HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corpo));
    }

    private HttpResponse<String> enviar(HttpRequest.Builder pedido) {
        try {
            return http.send(pedido.build(), HttpResponse.BodyHandlers.ofString());
        } catch (IOException e) {
            throw new Indisponivel(e.getClass().getSimpleName());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Falha("InterruptedException");
        }
    }

    private JsonNode ler(String corpo) {
        try {
            return json.readTree(corpo);
        } catch (RuntimeException e) {
            throw new Falha("RESPOSTA_INVALIDA");
        }
    }

    /** 403 também é limite de uso (só esperar); o resto dele é a conta que o Google não deixa usar. */
    private void exigir2xx(HttpResponse<String> r, Falha recusa) {
        if (r.statusCode() == 403) {
            JsonNode erro = ler(r.body()).path("error").path("errors").path(0).path("reason");
            if (erro.asString("").toLowerCase(java.util.Locale.ROOT).contains("limit")
                    || erro.asString("").equals("quotaExceeded")) {
                throw new Indisponivel("HTTP_403_LIMITE");
            }
            throw recusa;
        }
        exigir2xx(r);
    }

    private static void exigir2xx(HttpResponse<String> r) {
        if (r.statusCode() >= 500 || r.statusCode() == 429) {
            throw new Indisponivel("HTTP_" + r.statusCode());
        }
        if (r.statusCode() / 100 != 2) {
            throw new Falha("HTTP_" + r.statusCode());
        }
    }

    private void exigir2xxOuSumido(HttpResponse<String> r) {
        if (r.statusCode() != 404 && r.statusCode() != 410) {
            exigir2xx(r, new Falha("HTTP_403"));
        }
    }

    private static String eventos(String agendaId) {
        return "/calendars/" + codificar(agendaId) + "/events";
    }

    private static String codificar(String valor) {
        return URLEncoder.encode(valor, StandardCharsets.UTF_8).replace("+", "%20");
    }

    /** Dia inteiro vai como {@code date}; com hora, como {@code dateTime} no fuso de Brasília (a série exige o fuso). */
    private static void quando(ObjectNode no, Temporal quando) {
        if (quando instanceof LocalDate dia) {
            no.put("date", dia.toString());
        } else {
            no.put("dateTime", DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(((Instant) quando).atZone(Fuso.BRASILIA)))
                    .put("timeZone", Fuso.BRASILIA.getId());
        }
    }
}
