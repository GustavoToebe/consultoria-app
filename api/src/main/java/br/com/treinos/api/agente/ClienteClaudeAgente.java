package br.com.treinos.api.agente;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Set;
import java.util.function.Consumer;

/**
 * Cliente do Claude com {@code tool_use} (HttpClient nativo, como a importação assistida). O assistente não usa fluxo (cada rodada
 * tem no máximo {@code max-tokens-por-rodada} de saída e termina antes de qualquer limite de tempo); o texto de post usa. A chave vem de
 * {@link AgenteDisponibilidade}; nada do pedido, da resposta nem do corpo de erro vai a log ou à mensagem das exceções.
 */
@Component
public class ClienteClaudeAgente implements ProvedorDoAgente {

    private static final Logger log = LoggerFactory.getLogger(ClienteClaudeAgente.class);

    private final AgenteProperties propriedades;
    private final AgenteDisponibilidade disponibilidade;
    private final JsonMapper json;
    private final HttpClient http;
    // Só o teste troca: servidor de mentira.
    URI endereco = URI.create("https://api.anthropic.com/v1/messages");

    public ClienteClaudeAgente(AgenteProperties propriedades, AgenteDisponibilidade disponibilidade, JsonMapper json) {
        this.propriedades = propriedades;
        this.disponibilidade = disponibilidade;
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    }

    @Override
    public Resposta completar(Pedido pedido) {
        String chave = exigirChave();
        Duration tempo = tempoDaChamada(pedido);
        try {
            HttpResponse<String> resposta = http.send(requisicao(chave, tempo, corpo(pedido)),
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            exigirSucesso(resposta.statusCode());
            return ler(resposta.body());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AgenteProvedorIndisponivelException();
        } catch (IOException e) {
            throw falhaDeRede(e);
        }
    }

    @Override
    public Resposta completar(Pedido pedido, Consumer<String> aoTexto) {
        String chave = exigirChave();
        Duration tempo = tempoDaChamada(pedido);
        Duration prazo = pedido.prazoRestante() != null ? pedido.prazoRestante() : tempo;
        ObjectNode corpo = montar(pedido);
        corpo.put("stream", true);
        // O prazo do fluxo inteiro conta daqui: a espera pelos cabeçalhos faz parte dele.
        long inicio = System.nanoTime();
        try {
            HttpResponse<InputStream> resposta = http.send(requisicao(chave, tempo, json.writeValueAsString(corpo)),
                    HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream fluxo = resposta.body()) {
                exigirSucesso(resposta.statusCode());
                // O tempo limite do HttpClient só vale até os cabeçalhos: quem corta o fluxo parado é este vigia.
                Thread vigia = Thread.ofVirtual().start(() -> cortar(fluxo, prazo.minusNanos(System.nanoTime() - inicio)));
                try {
                    return lerFluxo(new BufferedReader(new InputStreamReader(fluxo, StandardCharsets.UTF_8)), aoTexto);
                } finally {
                    vigia.interrupt();
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AgenteProvedorIndisponivelException();
        } catch (IOException e) {
            throw falhaDeRede(e);
        }
    }

    private static void cortar(InputStream fluxo, Duration prazo) {
        try {
            Thread.sleep(prazo);
            fluxo.close();
        } catch (InterruptedException | IOException e) {
            // interrompido: o fluxo já terminou
        }
    }

    /**
     * Os eventos do fluxo: o uso vem no começo ({@code message_start}) e a saída e o motivo da parada no fim
     * ({@code message_delta}). Sem {@code message_stop} o fluxo foi cortado: indisponível.
     */
    Resposta lerFluxo(BufferedReader linhas, Consumer<String> aoTexto) throws IOException {
        StringBuilder texto = new StringBuilder();
        long entrada = 0;
        long saida = 0;
        long cacheLido = 0;
        long cacheGravado = 0;
        String parada = "";
        for (String linha = linhas.readLine(); linha != null; linha = linhas.readLine()) {
            if (!linha.startsWith("data:")) continue;
            JsonNode evento;
            try {
                evento = json.readTree(linha.substring(5));
            } catch (JacksonException e) {
                throw new AgenteProvedorIndisponivelException();
            }
            switch (evento.path("type").asString("")) {
                case "message_start" -> {
                    JsonNode u = evento.path("message").path("usage");
                    entrada = u.path("input_tokens").asLong(0);
                    saida = u.path("output_tokens").asLong(0);
                    cacheLido = u.path("cache_read_input_tokens").asLong(0);
                    cacheGravado = u.path("cache_creation_input_tokens").asLong(0);
                }
                case "content_block_delta" -> {
                    // Raciocínio e assinatura também chegam em delta: só o texto interessa.
                    if ("text_delta".equals(evento.path("delta").path("type").asString(""))) {
                        String pedaco = evento.path("delta").path("text").asString("");
                        texto.append(pedaco);
                        aoTexto.accept(pedaco);
                    }
                }
                case "message_delta" -> {
                    parada = evento.path("delta").path("stop_reason").asString("");
                    saida = evento.path("usage").path("output_tokens").asLong(saida);
                }
                case "message_stop" -> {
                    ArrayNode conteudo = json.createArrayNode();
                    conteudo.addObject().put("type", "text").put("text", texto.toString());
                    return new Resposta(conteudo, parada, new UsoDoProvedor(entrada, saida, cacheLido, cacheGravado));
                }
                case "error" -> {
                    // Só o tipo vai ao log: a mensagem pode ecoar o que foi enviado.
                    log.warn("Assistente: provedor interrompeu o fluxo ({})", evento.path("error").path("type").asString("?"));
                    throw new AgenteProvedorIndisponivelException();
                }
                default -> {
                    // ping, content_block_start e content_block_stop
                }
            }
        }
        throw new AgenteProvedorIndisponivelException();
    }

    private String exigirChave() {
        String chave = disponibilidade.chave();
        if (chave.isBlank()) {
            throw new AgenteIndisponivelException();
        }
        return chave;
    }

    private HttpRequest requisicao(String chave, Duration tempo, String corpo) {
        return HttpRequest.newBuilder().uri(endereco)
                .header("x-api-key", chave)
                .header("anthropic-version", "2023-06-01")
                .header("content-type", "application/json")
                .timeout(tempo)
                .POST(HttpRequest.BodyPublishers.ofString(corpo, StandardCharsets.UTF_8)).build();
    }

    private static void exigirSucesso(int status) {
        if (status != 200) {
            // Só o status vai ao log: o corpo do erro pode ecoar o que foi enviado (dado do aluno).
            log.warn("Assistente: provedor respondeu HTTP {}", status);
            throw new AgenteProvedorIndisponivelException();
        }
    }

    private static AgenteProvedorIndisponivelException falhaDeRede(IOException e) {
        log.warn("Assistente: falha de rede ao chamar o provedor ({})", e.getClass().getSimpleName());
        return new AgenteProvedorIndisponivelException();
    }

    /** O menor entre o tempo limite de uma chamada e o que sobra do prazo total da mensagem; prazo esgotado = indisponível, sem HTTP. */
    Duration tempoDaChamada(Pedido pedido) {
        Duration tempo = Duration.ofSeconds(propriedades.getTempoLimiteSegundos());
        Duration restante = pedido.prazoRestante();
        if (restante == null) return tempo;
        if (restante.compareTo(Duration.ofMillis(500)) < 0) throw new AgenteProvedorIndisponivelException();
        return restante.compareTo(tempo) < 0 ? restante : tempo;
    }

    String corpo(Pedido pedido) {
        return json.writeValueAsString(montar(pedido));
    }

    private ObjectNode montar(Pedido pedido) {
        ObjectNode req = json.createObjectNode();
        String modelo = pedido.modeloDePlano() ? propriedades.getModeloDePlano() : propriedades.getModelo();
        String esforco = pedido.modeloDePlano() ? propriedades.getEsforcoDePlano() : propriedades.getEsforco();
        req.put("model", modelo);
        req.put("max_tokens", pedido.maxTokens());
        req.putObject("output_config").put("effort", esforco);
        // Só o Haiku 5.5 desliga o raciocínio (e só até o esforço high): consulta e edição direta não precisam dele.
        if (modelo.startsWith("claude-haiku-5-5") && !Set.of("xhigh", "max").contains(esforco)) {
            req.putObject("thinking").put("type", "disabled");
        }
        ArrayNode sistema = req.putArray("system");
        sistema.addObject().put("type", "text").put("text", pedido.sistemaFixo());
        if (pedido.sistemaDaConsultoria() != null && !pedido.sistemaDaConsultoria().isBlank()) {
            ObjectNode bloco = sistema.addObject();
            bloco.put("type", "text").put("text", pedido.sistemaDaConsultoria());
            // Tudo até aqui (ferramentas, prompt fixo, identidade e data) é igual entre as mensagens da mesma consultoria: fica em cache.
            bloco.putObject("cache_control").put("type", "ephemeral");
        } else {
            ((ObjectNode) sistema.get(0)).putObject("cache_control").put("type", "ephemeral");
        }
        if (pedido.ferramentas() != null && !pedido.ferramentas().isEmpty()) {
            req.set("tools", pedido.ferramentas());
            req.putObject("tool_choice").put("type", "auto");
        }
        req.set("messages", comCacheNoFim(pedido.mensagens()));
        return req;
    }

    /**
     * O fim da conversa também fica em cache: a rodada seguinte relê os anexos e resultados pelo preço de leitura. Numa cópia, porque
     * a lista é reaproveitada e o provedor aceita no máximo 4 marcas.
     */
    private static ArrayNode comCacheNoFim(ArrayNode mensagens) {
        if (mensagens.isEmpty()) return mensagens;
        ArrayNode copia = mensagens.deepCopy();
        ObjectNode ultima = (ObjectNode) copia.get(copia.size() - 1);
        if (ultima.path("content").isString()) {
            String texto = ultima.path("content").asString();
            ultima.putArray("content").addObject().put("type", "text").put("text", texto);
        }
        JsonNode blocos = ultima.path("content");
        ((ObjectNode) blocos.get(blocos.size() - 1)).putObject("cache_control").put("type", "ephemeral");
        return copia;
    }

    Resposta ler(String corpo) {
        JsonNode raiz = json.readTree(corpo);
        JsonNode conteudo = raiz.path("content");
        if (!conteudo.isArray()) {
            throw new AgenteProvedorIndisponivelException();
        }
        JsonNode u = raiz.path("usage");
        UsoDoProvedor uso = new UsoDoProvedor(u.path("input_tokens").asLong(0), u.path("output_tokens").asLong(0),
                u.path("cache_read_input_tokens").asLong(0), u.path("cache_creation_input_tokens").asLong(0));
        return new Resposta((ArrayNode) conteudo, raiz.path("stop_reason").asText(""), uso);
    }
}
