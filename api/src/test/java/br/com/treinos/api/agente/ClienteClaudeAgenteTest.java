package br.com.treinos.api.agente;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.BufferedReader;
import java.io.StringReader;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Formato do pedido e da resposta do provedor, sem rede: o corpo nunca leva a chave nem texto fora do que o servidor monta. */
class ClienteClaudeAgenteTest {

    private final JsonMapper json = JsonMapper.builder().build();

    private ClienteClaudeAgente cliente() {
        AgenteProperties p = new AgenteProperties();
        p.setClaudeApiKey("chave-ficticia-que-nunca-vai-no-corpo");
        return new ClienteClaudeAgente(p, null, json);
    }

    @Test
    void corpoLevaModeloSistemaFerramentasEMensagensSemAChave() {
        var mensagens = json.createArrayNode();
        mensagens.addObject().put("role", "user").put("content", "Troque o exercício");
        var ferramentas = json.createArrayNode();
        ferramentas.addObject().put("name", "buscar_alunos").put("description", "x").putObject("input_schema").put("type", "object");

        var pedido = new ProvedorDoAgente.Pedido("Regras fixas", "Preferências", ferramentas, mensagens, 1536);
        String corpo = cliente().corpo(pedido);
        var raiz = json.readTree(corpo);

        assertThat(raiz.path("model").asString()).isEqualTo("claude-haiku-5-5");
        assertThat(raiz.path("max_tokens").asInt()).isEqualTo(1536);
        assertThat(raiz.path("thinking").path("type").asString()).isEqualTo("disabled");
        assertThat(raiz.path("output_config").path("effort").asString()).isEqualTo("high");
        assertThat(raiz.path("system").size()).isEqualTo(2);
        assertThat(raiz.path("system").get(1).path("cache_control").path("type").asString()).isEqualTo("ephemeral");
        assertThat(raiz.path("tools").size()).isEqualTo(1);
        assertThat(raiz.path("tool_choice").path("type").asString()).isEqualTo("auto");
        JsonNode ultimo = raiz.path("messages").get(0).path("content").get(0);
        assertThat(ultimo.path("text").asString()).isEqualTo("Troque o exercício");
        assertThat(ultimo.path("cache_control").path("type").asString()).isEqualTo("ephemeral");
        // a lista é a mesma em toda rodada: a marca vai numa cópia
        assertThat(mensagens.get(0).path("content").asString()).isEqualTo("Troque o exercício");
        assertThat(corpo).doesNotContain("chave-ficticia");
        assertThat(pedido.toString()).doesNotContain("Troque");
    }

    @Test
    void rodadaDePlanoVaiNoModeloDePlanoComRaciocinioAdaptativo() {
        var motor = new MotoresDoOver.Motor(ModeloDoOver.SONNET, "medium");
        var pedido = new ProvedorDoAgente.Pedido("Regras", "", json.createArrayNode(), json.createArrayNode(), 8192, null, motor);
        var raiz = json.readTree(cliente().corpo(pedido));
        assertThat(raiz.path("model").asString()).isEqualTo("claude-sonnet-5-6");
        assertThat(raiz.path("max_tokens").asInt()).isEqualTo(8192);
        assertThat(raiz.path("output_config").path("effort").asString()).isEqualTo("medium");
        // no Sonnet e no Opus "disabled" responde 400: o campo não vai
        assertThat(raiz.has("thinking")).isFalse();
    }

    /** No Sonnet 5.6 e no Opus 5.6, mudar mensagem já mandada ao reenviar o raciocínio responde 400. */
    @Test
    void aRodadaSeguinteSoAcrescentaAoQueJaFoi() {
        var motor = new MotoresDoOver.Motor(ModeloDoOver.OPUS, "medium");
        var ferramentas = json.createArrayNode();
        ferramentas.addObject().put("name", "ler_plano_treino").put("description", "x").putObject("input_schema").put("type", "object");
        var mensagens = json.createArrayNode();
        mensagens.addObject().put("role", "user").put("content", "Revise o treino");
        var pedido = new ProvedorDoAgente.Pedido("Regras", "Preferências", ferramentas, mensagens, 16_000, null, motor);
        var primeiro = json.readTree(cliente().corpo(pedido));
        var doModelo = mensagens.addObject().put("role", "assistant").putArray("content");
        doModelo.addObject().put("type", "thinking").put("thinking", "").put("signature", "assinatura-ficticia");
        doModelo.addObject().put("type", "tool_use").put("id", "t1").put("name", "ler_plano_treino").putObject("input");
        mensagens.addObject().put("role", "user").putArray("content")
                .addObject().put("type", "tool_result").put("tool_use_id", "t1").put("content", "plano");
        var segundo = json.readTree(cliente().corpo(pedido));

        assertThat(segundo.path("system")).isEqualTo(primeiro.path("system"));
        assertThat(segundo.path("tools")).isEqualTo(primeiro.path("tools"));
        var antes = (tools.jackson.databind.node.ObjectNode) primeiro.path("messages").get(0).path("content").get(0);
        antes.remove("cache_control");
        assertThat(segundo.path("messages").get(0).path("content").get(0)).isEqualTo(antes);
        assertThat(segundo.path("messages").get(1)).isEqualTo(mensagens.get(1));
    }

    @Test
    void tempoDaChamadaNuncaPassaDoPrazoRestanteNemDoLimiteDeUmaChamada() {
        var c = cliente(); // limite de uma chamada: 90 s
        var ms = json.createArrayNode();
        var fs = json.createArrayNode();
        assertThat(c.tempoDaChamada(new ProvedorDoAgente.Pedido("S", "", fs, ms, 512))).isEqualTo(java.time.Duration.ofSeconds(90));
        assertThat(c.tempoDaChamada(new ProvedorDoAgente.Pedido("S", "", fs, ms, 512, java.time.Duration.ofSeconds(200))))
                .isEqualTo(java.time.Duration.ofSeconds(90));
        assertThat(c.tempoDaChamada(new ProvedorDoAgente.Pedido("S", "", fs, ms, 512, java.time.Duration.ofSeconds(7))))
                .isEqualTo(java.time.Duration.ofSeconds(7));
        // prazo esgotado: indisponível sem nem abrir a conexão
        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> c.tempoDaChamada(new ProvedorDoAgente.Pedido("S", "", fs, ms, 512, java.time.Duration.ofMillis(100))))
                .isInstanceOf(AgenteProvedorIndisponivelException.class);
    }

    @Test
    void semFerramentasNaoMandaToolChoice() {
        var pedido = new ProvedorDoAgente.Pedido("Regras", "", json.createArrayNode(), json.createArrayNode(), 512);
        var raiz = json.readTree(cliente().corpo(pedido));
        assertThat(raiz.has("tools")).isFalse();
        assertThat(raiz.has("tool_choice")).isFalse();
        assertThat(raiz.path("system").size()).isEqualTo(1);
    }

    @Test
    void lerDevolveTextoParadaEUso() {
        String corpo = """
                {"content":[{"type":"text","text":"Feito."}],"stop_reason":"end_turn",
                 "usage":{"input_tokens":120,"output_tokens":30,"cache_read_input_tokens":5,"cache_creation_input_tokens":7}}""";
        var r = cliente().ler(corpo);
        assertThat(r.paradaPor()).isEqualTo("end_turn");
        assertThat(r.bloco(0).path("text").asString()).isEqualTo("Feito.");
        assertThat(r.uso()).isEqualTo(new UsoDoProvedor(120, 30, 5, 7));
    }

    @Test
    void respostaSemConteudoViraIndisponivel() {
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> cliente().ler("{\"error\":{}}"))
                .isInstanceOf(AgenteProvedorIndisponivelException.class);
    }

    private static final String FLUXO = """
            event: message_start
            data: {"type":"message_start","message":{"usage":{"input_tokens":120,"output_tokens":1,"cache_read_input_tokens":5,"cache_creation_input_tokens":7}}}

            event: ping
            data: {"type":"ping"}

            event: content_block_delta
            data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"rascunho"}}

            event: content_block_delta
            data: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"Feito "}}

            event: content_block_delta
            data: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"agora."}}

            event: message_delta
            data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":30}}

            event: message_stop
            data: {"type":"message_stop"}
            """;

    private static void esperar(CountDownLatch sinal, int segundos) {
        try {
            sinal.await(segundos, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static BufferedReader linhas(String texto) {
        return new BufferedReader(new StringReader(texto));
    }

    @Test
    void fluxoEntregaSoOTextoConformeChegaESomaOUso() throws Exception {
        List<String> pedacos = new ArrayList<>();
        var r = cliente().lerFluxo(linhas(FLUXO), pedacos::add);
        assertThat(pedacos).containsExactly("Feito ", "agora.");
        assertThat(r.bloco(0).path("text").asString()).isEqualTo("Feito agora.");
        assertThat(r.paradaPor()).isEqualTo("end_turn");
        assertThat(r.uso()).isEqualTo(new UsoDoProvedor(120, 30, 5, 7));
    }

    @Test
    void fluxoCortadoOuComErroViraIndisponivel() {
        for (String ruim : List.of(FLUXO.substring(0, FLUXO.indexOf("event: message_delta")),
                "event: error\ndata: {\"type\":\"error\",\"error\":{\"type\":\"overloaded_error\"}}\n", "data: {quebrado\n")) {
            assertThatThrownBy(() -> cliente().lerFluxo(linhas(ruim), t -> { })).isInstanceOf(AgenteProvedorIndisponivelException.class);
        }
    }

    @Test
    void chamadaEmFluxoPedeStreamECortaOQueParaNoMeio() throws Exception {
        List<String> corpos = new CopyOnWriteArrayList<>();
        CountDownLatch fim = new CountDownLatch(1);
        HttpServer servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        servidor.createContext("/", troca -> {
            corpos.add(new String(troca.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            if (corpos.size() > 1) {
                esperar(fim, 3);
            }
            troca.sendResponseHeaders(200, 0);
            var saida = troca.getResponseBody();
            boolean parar = corpos.size() > 1;
            // A que trava manda os cabeçalhos tarde, um evento só e mais nada.
            saida.write((parar ? FLUXO.substring(0, FLUXO.indexOf("event: ping")) : FLUXO).getBytes(StandardCharsets.UTF_8));
            saida.flush();
            if (parar) {
                esperar(fim, 30);
            }
            troca.close();
        });
        servidor.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        servidor.start();
        try {
            AgenteProperties p = new AgenteProperties();
            p.setClaudeApiKey("chave-ficticia");
            var c = new ClienteClaudeAgente(p, new AgenteDisponibilidade(p, null), json);
            c.endereco = URI.create("http://127.0.0.1:" + servidor.getAddress().getPort() + "/");
            var pedido = new ProvedorDoAgente.Pedido("S", "", json.createArrayNode(), json.createArrayNode(), 512,
                    Duration.ofSeconds(4), new MotoresDoOver.Motor(ModeloDoOver.SONNET, "medium"));

            assertThat(c.completar(pedido, t -> { }).bloco(0).path("text").asString()).isEqualTo("Feito agora.");
            assertThat(json.readTree(corpos.getFirst()).path("stream").asBoolean()).isTrue();

            long inicio = System.nanoTime();
            assertThatThrownBy(() -> c.completar(pedido, t -> { })).isInstanceOf(AgenteProvedorIndisponivelException.class);
            // Contado depois dos cabeçalhos seriam 7 s; desde antes do envio, 4 s. A thread sai do readLine.
            assertThat(Duration.ofNanos(System.nanoTime() - inicio)).isBetween(Duration.ofSeconds(3), Duration.ofSeconds(6));
        } finally {
            fim.countDown();
            servidor.stop(0);
        }
    }
}
