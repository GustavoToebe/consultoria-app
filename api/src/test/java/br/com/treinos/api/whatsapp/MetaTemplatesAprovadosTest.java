package br.com.treinos.api.whatsapp;

import br.com.treinos.api.whatsapp.MetaCliente.FalhaNaMeta;
import br.com.treinos.api.whatsapp.MetaCliente.NumeroDaMeta;
import br.com.treinos.api.whatsapp.MetaCliente.TemplateAprovadoDaMeta;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MetaTemplatesAprovadosTest {

    private final JsonMapper json = new JsonMapper();

    @Test
    void filtraApenasAprovadosExtraiComponentesEContaVariaveis() {
        String payload = """
                {
                  "data": [
                    {
                      "name": "lembrete_cobranca",
                      "language": "pt_BR",
                      "status": "APPROVED",
                      "category": "UTILITY",
                      "components": [
                        { "type": "HEADER", "format": "TEXT", "text": "Aviso de vencimento" },
                        { "type": "BODY", "text": "Olá {{1}}, sua cobrança de {{3}} vence em {{2}}. Repetindo {{1}}." },
                        { "type": "FOOTER", "text": "Consultoria Fictícia" }
                      ]
                    },
                    {
                      "name": "boas_vindas_imagem",
                      "language": "pt_BR",
                      "status": "APPROVED",
                      "category": "MARKETING",
                      "components": [
                        { "type": "HEADER", "format": "IMAGE" },
                        { "type": "BODY", "text": "Bem-vindo sem variáveis! Ignora {{0}} e {{nome}}." }
                      ]
                    },
                    {
                      "name": "em_revisao",
                      "language": "pt_BR",
                      "status": "PENDING",
                      "category": "UTILITY",
                      "components": [
                        { "type": "BODY", "text": "Olá {{1}}" }
                      ]
                    },
                    {
                      "name": "rejeitado",
                      "language": "pt_BR",
                      "status": "REJECTED",
                      "category": "MARKETING",
                      "components": [
                        { "type": "BODY", "text": "Olá {{1}}" }
                      ]
                    }
                  ]
                }
                """;

        List<TemplateAprovadoDaMeta> templates = MetaCliente.interpretarTemplatesAprovados(json.readTree(payload));

        assertThat(templates).hasSize(2);

        TemplateAprovadoDaMeta primeiro = templates.get(0);
        assertThat(primeiro.nome()).isEqualTo("lembrete_cobranca");
        assertThat(primeiro.idioma()).isEqualTo("pt_BR");
        assertThat(primeiro.categoria()).isEqualTo("UTILITY");
        assertThat(primeiro.cabecalho()).isEqualTo("Aviso de vencimento");
        assertThat(primeiro.corpo()).isEqualTo("Olá {{1}}, sua cobrança de {{3}} vence em {{2}}. Repetindo {{1}}.");
        assertThat(primeiro.rodape()).isEqualTo("Consultoria Fictícia");
        assertThat(primeiro.quantidadeVariaveis()).isEqualTo(3);

        TemplateAprovadoDaMeta segundo = templates.get(1);
        assertThat(segundo.nome()).isEqualTo("boas_vindas_imagem");
        assertThat(segundo.cabecalho()).isNull();
        assertThat(segundo.rodape()).isNull();
        assertThat(segundo.quantidadeVariaveis()).isZero();
    }

    @Test
    void contarVariaveisTrataCasosDeBorda() {
        assertThat(MetaCliente.contarVariaveis(null)).isZero();
        assertThat(MetaCliente.contarVariaveis("")).isZero();
        assertThat(MetaCliente.contarVariaveis("Sem placeholders")).isZero();
        assertThat(MetaCliente.contarVariaveis("{{0}} {{abc}} {{-1}} {{1.5}}")).isZero();
        assertThat(MetaCliente.contarVariaveis("Apenas {{1}}")).isEqualTo(1);
        assertThat(MetaCliente.contarVariaveis("Saltado {{2}} e {{5}} e {{1}}")).isEqualTo(5);
    }

    @Test
    void respostaSemArrayDataLancaFalhaNaMeta() {
        assertThatThrownBy(() -> MetaCliente.interpretarTemplatesAprovados(json.readTree("{\"outro\":true}")))
                .isInstanceOf(FalhaNaMeta.class)
                .hasMessage("RESPOSTA_INVALIDA");
    }

    @Test
    void chamaEndpointsDaMetaComLimiteAmpliadoESemVazarTelefone() throws IOException {
        AtomicReference<String> ultimoCaminho = new AtomicReference<>();
        AtomicReference<String> ultimaAuth = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        try {
            server.createContext("/", troca -> {
                ultimoCaminho.set(troca.getRequestURI().toString());
                ultimaAuth.set(troca.getRequestHeaders().getFirst("Authorization"));
                String path = troca.getRequestURI().toString();
                String resposta;
                int status = 200;
                if (path.contains("/message_templates")) {
                    // Resposta > 64 KB (75 KB) para comprovar que o limite de 512 KB está ativo nesta chamada.
                    String preenchimento = "a".repeat(75_000);
                    resposta = "{\"data\":[{\"name\":\"template_grande\",\"language\":\"pt_BR\",\"status\":\"APPROVED\","
                            + "\"category\":\"UTILITY\",\"components\":[{\"type\":\"BODY\",\"text\":\"Oi {{1}} "
                            + preenchimento + "\"}]}]}";
                } else if (path.contains("display_phone_number")) {
                    resposta = "{\"display_phone_number\":\"+55 11 99999-0001\",\"verified_name\":\"Consultoria Fictícia\"}";
                } else {
                    status = 400;
                    resposta = "{\"error\":{\"message\":\"Invalid token\",\"code\":190}}";
                }
                byte[] bytes = resposta.getBytes(StandardCharsets.UTF_8);
                troca.getResponseHeaders().add("Content-Type", "application/json");
                troca.sendResponseHeaders(status, bytes.length);
                troca.getResponseBody().write(bytes);
                troca.close();
            });
            server.start();

            String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
            WhatsAppProperties props = new WhatsAppProperties(false, null, null, null, null, baseUrl, false, 5);
            MetaCliente cliente = new MetaCliente(props);

            NumeroDaMeta numero = cliente.obterNumero("token-secreto-de-teste-12345", "1234567890");
            assertThat(ultimoCaminho.get()).isEqualTo("/v23.0/1234567890?fields=display_phone_number,verified_name");
            assertThat(ultimaAuth.get()).isEqualTo("Bearer token-secreto-de-teste-12345");
            assertThat(numero.numeroExibicao()).isEqualTo("+55 11 99999-0001");
            assertThat(numero.nomeVerificado()).isEqualTo("Consultoria Fictícia");
            assertThat(numero.toString()).doesNotContain("99999-0001");

            List<TemplateAprovadoDaMeta> templates = cliente.listarTemplatesAprovados("token-secreto-de-teste-12345", "9876543210");
            assertThat(ultimoCaminho.get()).isEqualTo(
                    "/v23.0/9876543210/message_templates?fields=name,language,status,category,components&limit=250");
            assertThat(templates).hasSize(1);
            assertThat(templates.get(0).nome()).isEqualTo("template_grande");
            assertThat(templates.get(0).quantidadeVariaveis()).isEqualTo(1);
        } finally {
            server.stop(0);
        }
    }
}
