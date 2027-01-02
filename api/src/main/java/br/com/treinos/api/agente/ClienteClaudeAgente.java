package br.com.treinos.api.agente;

import br.com.treinos.api.importacao.assistida.ia.FalhaPassageiraDoProvedor;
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
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/**
 * Cliente do Claude com {@code tool_use} (HttpClient nativo, como a importação assistida). O assistente não usa fluxo (cada rodada
 * tem no máximo {@code max-tokens-por-rodada} de saída e termina antes de qualquer limite de tempo); o texto de post usa. A chave vem de
 * {@link AgenteDisponibilidade}; nada do pedido, da resposta nem do corpo de erro vai a log ou à mensagem das exceções. A chamada
 * sem fluxo tenta mais uma vez a falha passageira (rede, 408, 429, 5xx), se couber no prazo: é só o HTTP, nenhuma ferramenta
 * roda de novo, e só a resposta que chega entra na conta.
 */
@Component
public class ClienteClaudeAgente implements ProvedorDoAgente {

    private static final Logger log = LoggerFactory.getLogger(ClienteClaudeAgente.class);
    /** Espera antes da nova tentativa quando o provedor não manda {@code retry-after}. */
    private static final Duration PAUSA_PADRAO = Duration.ofSeconds(1);
    /** Menos que isto para a segunda chamada não vale a pena tentar. */
    private static final Duration SOBRA_MINIMA = Duration.ofSeconds(2);

    /** Resposta nula = falha passageira; {@code espera}: o {@code retry-after}, se veio. */
    private record Tentativa(Resposta resposta, Duration espera) {
    }

    private final AgenteProperties propriedades;
    private final AgenteDisponibilidade disponibilidade;
    private final JsonMapper json;
    private final DisjuntorDoProvedor disjuntor;
    private final HttpClient http;
    // Só o teste troca: servidor de mentira.
    URI endereco = URI.create("https://api.anthropic.com/v1/messages");

    public ClienteClaudeAgente(AgenteProperties propriedades, AgenteDisponibilidade disponibilidade, JsonMapper json,
                               DisjuntorDoProvedor disjuntor) {
        this.disjuntor = disjuntor;
        this.propriedades = propriedades;
        this.disponibilidade = disponibilidade;
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    }

    @Override
    public Resposta completar(Pedido pedido) {
        return completarComParada(pedido, () -> false);
    }

    @Override
    public Resposta completarComParada(Pedido pedido, BooleanSupplier parou) {
        String chave = exigirChave();
        long inicio = System.nanoTime();
        Duration tempo = tempoDaChamada(pedido);
        String corpo = corpo(pedido);
        Tentativa primeira = tentar(chave, tempo, corpo);
        if (primeira.resposta() != null) return primeira.resposta();
        Duration espera = primeira.espera() != null ? primeira.espera() : PAUSA_PADRAO;
        Duration prazo = pedido.prazoRestante() != null ? pedido.prazoRestante() : tempo;
        Duration sobra = prazo.minusNanos(System.nanoTime() - inicio).minus(espera);
        // no teto o provedor pediu mais do que se espera: repetir antes seria não respeitar o retry-after
        if (propriedades.isNovaTentativa() && espera.compareTo(FalhaPassageiraDoProvedor.TETO_DA_ESPERA) < 0
                && sobra.compareTo(SOBRA_MINIMA) >= 0) {
            pausar(espera);
            // tocou em Parar durante a espera: a segunda chamada não sai
            if (!parou.getAsBoolean()) {
                Tentativa segunda = tentar(chave, sobra.compareTo(tempo) < 0 ? sobra : tempo, corpo);
                if (segunda.resposta() != null) return segunda.resposta();
            }
        }
        disjuntor.falhou();
        throw new AgenteProvedorIndisponivelException();
    }

    private Tentativa tentar(String chave, Duration tempo, String corpo) {
        try {
            HttpResponse<String> resposta = http.send(requisicao(chave, tempo, corpo),
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int status = resposta.statusCode();
            if (status == 408 || FalhaPassageiraDoProvedor.statusPassageiro(status)) {
                log.warn("Assistente: provedor respondeu HTTP {}", status);
                return new Tentativa(null, FalhaPassageiraDoProvedor.retryAfter(resposta.headers()));
            }
            exigirSucesso(status);
            Resposta lida = ler(resposta.body());
            disjuntor.respondeu();
            return new Tentativa(lida, null);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AgenteProvedorIndisponivelException();
        } catch (IOException e) {
            log.warn("Assistente: falha de rede ao chamar o provedor ({})", e.getClass().getSimpleName());
            return new Tentativa(null, null);
        }
    }

    private static void pausar(Duration espera) {
        try {
            Thread.sleep(espera);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AgenteProvedorIndisponivelException();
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
        MotoresDoOver.Motor motor = pedido.motor();
        req.put("model", motor.modelo().id());
        req.put("max_tokens", pedido.maxTokens());
        req.putObject("output_config").put("effort", motor.esforco());
        // Só o Haiku 5.5 desliga o raciocínio (os 5.6 não deixam): consulta e edição direta não precisam dele.
        if (motor.modelo() == ModeloDoOver.HAIKU) {
            req.putObject("thinking").put("type", "disabled");
        }
        ArrayNode sistema = req.putArray("system");
        ObjectNode fixo = sistema.addObject();
        fixo.put("type", "text").put("text", pedido.sistemaFixo());
        if (pedido.sistemaDaConsultoria() != null && !pedido.sistemaDaConsultoria().isBlank()) {
            ObjectNode bloco = sistema.addObject();
            bloco.put("type", "text").put("text", pedido.sistemaDaConsultoria());
            // Tudo até aqui (ferramentas, prompt fixo, identidade e data) é igual entre as mensagens da mesma consultoria: fica em cache.
            bloco.putObject("cache_control").put("type", "ephemeral");
            // Segunda marca no fim do que é igual para todas as consultorias (ferramentas e prompt fixo): quem vem depois reaproveita.
            if (propriedades.isCacheDoTextoFixo()) fixo.putObject("cache_control").put("type", "ephemeral");
        } else {
            fixo.putObject("cache_control").put("type", "ephemeral");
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
     * a lista é reaproveitada e o provedor aceita no máximo 4 marcas. Todo texto vai em bloco: entre uma rodada e a outra só a
     * marca muda (com raciocínio ligado, o provedor recusa histórico editado).
     */
    private static ArrayNode comCacheNoFim(ArrayNode mensagens) {
        if (mensagens.isEmpty()) return mensagens;
        ArrayNode copia = mensagens.deepCopy();
        for (JsonNode m : copia) {
            if (m.path("content").isString()) {
                String texto = m.path("content").asString();
                ((ObjectNode) m).putArray("content").addObject().put("type", "text").put("text", texto);
            }
        }
        ObjectNode ultima = (ObjectNode) copia.get(copia.size() - 1);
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
