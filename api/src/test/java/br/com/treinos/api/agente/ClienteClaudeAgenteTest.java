package br.com.treinos.api.agente;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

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
        var pedido = new ProvedorDoAgente.Pedido("Regras", "", json.createArrayNode(), json.createArrayNode(), 8192, null, true);
        var raiz = json.readTree(cliente().corpo(pedido));
        assertThat(raiz.path("model").asString()).isEqualTo("claude-sonnet-5-5");
        assertThat(raiz.path("max_tokens").asInt()).isEqualTo(8192);
        assertThat(raiz.path("output_config").path("effort").asString()).isEqualTo("medium");
        // no Sonnet 5.5 "disabled" responde 400: o campo não vai
        assertThat(raiz.has("thinking")).isFalse();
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
}
