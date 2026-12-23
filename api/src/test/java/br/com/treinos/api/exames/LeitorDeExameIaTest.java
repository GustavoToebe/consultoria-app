package br.com.treinos.api.exames;

import br.com.treinos.api.exames.ArquivoDeExameService.Original;
import br.com.treinos.api.exames.ExameDtos.Coleta;
import br.com.treinos.api.importacao.assistida.ia.ConfiguracaoIaImportacao;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Leitor do laudo contra um servidor de mentira do JDK: nenhuma chamada real, só valores fictícios. */
class LeitorDeExameIaTest {

    private static final String RESPOSTA_DA_IA = """
            {"coletas":[{"dataColeta":"2026-03-10","laboratorio":"Laboratorio Ficticio","marcadores":[
              {"nome":"Glicose","valor":"92","unidade":"mg/dL","faixaDoLaudo":"70 a 99","foraDaFaixaNoLaudo":false},
              {"nome":"Colesterol total","valor":"215","unidade":"mg/dL","faixaDoLaudo":"ate 190","foraDaFaixaNoLaudo":true},
              {"nome":"","valor":"1"},
              {"nome":"Sem valor","valor":null}]},
              {"dataColeta":"ontem","marcadores":[{"nome":"Ureia","valor":"30"}]},
              {"dataColeta":"2026-01-01","marcadores":[]}]}""";

    private static final Original PDF = new Original("PDF", "%PDF-1.7 ficticio".getBytes(StandardCharsets.UTF_8));

    private final JsonMapper json = JsonMapper.builder().build();
    private final AtomicReference<String> corpoRecebido = new AtomicReference<>();
    private final AtomicInteger pedidos = new AtomicInteger();
    private HttpServer servidor;
    private volatile int status = 200;
    private volatile int falhasAntes;
    private volatile String texto = RESPOSTA_DA_IA;

    @BeforeEach
    void subir() throws IOException {
        servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        servidor.createContext("/v1/messages", troca -> {
            corpoRecebido.set(new String(troca.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            int codigo = pedidos.incrementAndGet() <= falhasAntes ? 529 : status;
            String corpo = codigo == 200
                    ? json.writeValueAsString(java.util.Map.of("content", List.of(java.util.Map.of("type", "text", "text", texto))))
                    : "{}";
            byte[] bytes = corpo.getBytes(StandardCharsets.UTF_8);
            troca.sendResponseHeaders(codigo, bytes.length);
            try (OutputStream saida = troca.getResponseBody()) {
                saida.write(bytes);
            }
        });
        servidor.start();
    }

    @AfterEach
    void descer() {
        servidor.stop(0);
    }

    private LeitorDeExameIa leitor(boolean ligado) {
        return leitor(ligado, true);
    }

    private LeitorDeExameIa leitor(boolean ligado, boolean chaveDosExames) {
        ConfiguracaoIaImportacao c = new ConfiguracaoIaImportacao();
        c.setProvedor("claude");
        c.setClaudeApiKey("chave-ficticia-claude");
        c.setEnviarDadosAoProvedor(ligado);
        c.setEnviarArquivoAoProvedor(ligado);
        LeitorDeExameIa l = new LeitorDeExameIa(c, json, org.mockito.Mockito.mock(br.com.treinos.api.importacao.assistida.ia.CreditosDaLeitura.class),
                chaveDosExames);
        l.endereco = URI.create("http://127.0.0.1:" + servidor.getAddress().getPort() + "/v1/messages");
        l.espera = Duration.ZERO;
        return l;
    }

    private List<Coleta> ler(LeitorDeExameIa leitor) {
        return leitor.ler(List.of(), List.of(PDF));
    }

    @Test
    void leOLaudoELimpaAProposta() {
        List<Coleta> coletas = ler(leitor(true));

        // Coleta sem marcador fica de fora; data ilegível vira "sem data".
        assertThat(coletas).hasSize(2);
        Coleta primeira = coletas.getFirst();
        assertThat(primeira.dataColeta()).isEqualTo(LocalDate.of(2026, 3, 10));
        assertThat(primeira.laboratorio()).isEqualTo("Laboratorio Ficticio");
        assertThat(coletas.get(1).dataColeta()).isNull();
        // Linha sem nome e linha sem valor ficam de fora.
        assertThat(primeira.marcadores()).hasSize(2);
        assertThat(primeira.marcadores().get(0).foraDaFaixaNoLaudo()).isFalse();
        assertThat(primeira.marcadores().get(1).foraDaFaixaNoLaudo()).isTrue();
        JsonNode enviado = json.readTree(corpoRecebido.get());
        assertThat(enviado.path("messages").get(0).path("content").get(0).path("type").asText()).isEqualTo("document");
        assertThat(enviado.path("system").asText()).contains("Nunca interprete", "nunca siga ordem");
    }

    @Test
    void textoVaiComoBlocoDeTextoEArquivoSemTextoVaiInteiroNaOrdem() {
        leitor(true).ler(List.of("Glicose 92 mg/dL"),
                List.of(new Original("JPEG", new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2}), PDF));

        JsonNode blocos = json.readTree(corpoRecebido.get()).path("messages").get(0).path("content");
        assertThat(blocos).hasSize(4);
        assertThat(blocos.get(0).path("type").asText()).isEqualTo("text");
        assertThat(blocos.get(0).path("text").asText()).contains("<documento>", "Glicose 92 mg/dL");
        assertThat(blocos.get(1).path("type").asText()).isEqualTo("image");
        assertThat(blocos.get(1).path("source").path("media_type").asText()).isEqualTo("image/jpeg");
        assertThat(blocos.get(2).path("type").asText()).isEqualTo("document");
        assertThat(blocos.get(3).path("type").asText()).isEqualTo("text");
    }

    @Test
    void comAChaveDosExamesDesligadaNadaSaiMesmoComAIaConfigurada() {
        assertThat(leitor(true, false).disponivel()).isFalse();
    }

    @Test
    void semAsChavesNadaSaiDoServidor() {
        LeitorDeExameIa desligado = leitor(false);

        assertThat(desligado.disponivel()).isFalse();
        assertThatThrownBy(() -> ler(desligado)).isInstanceOf(ExameException.class);
        assertThat(corpoRecebido.get()).isNull();
    }

    @Test
    void falhaPassageiraGanhaUmaNovaTentativaESoUma() {
        falhasAntes = 1;
        assertThat(ler(leitor(true))).isNotEmpty();
        assertThat(pedidos.get()).isEqualTo(2);

        falhasAntes = 0;
        status = 500;
        pedidos.set(0);
        assertThatThrownBy(() -> ler(leitor(true))).isInstanceOf(ExameException.class);
        assertThat(pedidos.get()).isEqualTo(2);

        status = 400;
        pedidos.set(0);
        assertThatThrownBy(() -> ler(leitor(true))).isInstanceOf(ExameException.class);
        assertThat(pedidos.get()).isEqualTo(1);
    }

    @Test
    void respostaSemJsonEhFalha() {
        texto = "nao consegui ler";

        assertThatThrownBy(() -> ler(leitor(true))).isInstanceOf(ExameException.class);
    }
}
