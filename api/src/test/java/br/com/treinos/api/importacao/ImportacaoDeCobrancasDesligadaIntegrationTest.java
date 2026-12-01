package br.com.treinos.api.importacao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Financeiro desligado: o destino de cobranças responde 503 {@code FINANCEIRO_INDISPONIVEL} como as rotas do financeiro. */
@AutoConfigureMockMvc
class ImportacaoDeCobrancasDesligadaIntegrationTest extends AbstractIntegrationTest {

    @DynamicPropertySource
    static void desligarOsPagamentos(DynamicPropertyRegistry registry) {
        registry.add("treinos.pagamentos.habilitado", () -> "false");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    @Test
    void cobrancasDao503ComOFinanceiroDesligado() throws Exception {
        JsonNode admin = new ApiDeTeste(mvc, json).novoTreinador();
        byte[] csv = "E-mail;Valor;Vencimento\nninguem@exemplo.com;10,00;01/01/2030\n".getBytes(StandardCharsets.UTF_8);
        String config = json.writeValueAsString(Map.of("aba", 0, "linhaDoCabecalho", 1, "chave", "email_cpf",
                "existentes", "IGNORAR", "mapeamento", Map.of("email", 0, "valor", 1, "vencimento", 2)));
        for (String caminho : new String[] {"cobrancas/colunas", "cobrancas/previa"}) {
            String corpo = mvc.perform(multipart("/importacoes/" + caminho)
                            .file(new MockMultipartFile("arquivo", "cobrancas.csv", "text/csv", csv))
                            .file(new MockMultipartFile("configuracao", "config.json", "application/json",
                                    config.getBytes(StandardCharsets.UTF_8)))
                            .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                            .header("X-Treinos-Cliente", "nativo"))
                    .andExpect(status().is(503)).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
            assertThat(json.readTree(corpo).path("codigo").asString()).as(caminho).isEqualTo("FINANCEIRO_INDISPONIVEL");
        }
    }
}
