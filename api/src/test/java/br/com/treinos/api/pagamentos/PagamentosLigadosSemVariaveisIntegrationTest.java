package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * O padrão da produção desde 01/12: {@code TREINOS_PAGAMENTOS_HABILITADO} ligado e nenhuma variável de provedor (chaves de cifra e
 * URL pública vazias; InfinitePay, Kiwify e Asaas desligados). A API sobe, o financeiro com baixa manual responde e só as rotas do
 * recebimento online dão 503.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class PagamentosLigadosSemVariaveisIntegrationTest extends AbstractIntegrationTest {

    @DynamicPropertySource
    static void comoAProducao(DynamicPropertyRegistry registry) {
        registry.add("treinos.pagamentos.habilitado", () -> "true");
        registry.add("treinos.pagamentos.chaves", () -> "");
        registry.add("treinos.pagamentos.chave-ativa", () -> "");
        registry.add("treinos.pagamentos.infinitepay.habilitado", () -> "false");
        registry.add("treinos.pagamentos.infinitepay.url-publica", () -> "");
        registry.add("treinos.pagamentos.kiwify.habilitado", () -> "false");
        registry.add("treinos.pagamentos.asaas.habilitado", () -> "false");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private VerificacaoDasCredenciais verificacao;

    @Test
    void sobeSemVariaveisEOFinanceiroManualResponde(CapturedOutput saida) throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();

        JsonNode eu = api.get("/eu", admin, 200);
        assertThat(eu.get("pagamentosHabilitados").asBoolean()).isTrue();
        assertThat(eu.get("recebimentoOnlineHabilitado").asBoolean()).isFalse();

        api.get("/financeiro/cobrancas", admin, 200);
        api.get("/financeiro/formas-de-recebimento", admin, 200);
        assertThat(api.get("/financeiro/recebimento-online", admin, 503).path("codigo").asString())
                .isEqualTo("RECEBIMENTO_ONLINE_INDISPONIVEL");

        // Sem chave, a conta sem dados grava; com dados é 503 e nada fica.
        Map<String, Object> conta = new HashMap<>(Map.of("nome", "Conta fictícia", "tipo", "BANCO", "saldoInicialCentavos", 0,
                "dataInicial", LocalDate.now(Fuso.BRASILIA).toString(), "bancoCodigo", "341"));
        String id = api.post("/financeiro/contas", admin, conta, 200).get("id").asString();
        conta.put("dados", Map.of("numero", "98765-4"));
        assertThat(api.post("/financeiro/contas", admin, conta, 503).path("codigo").asString())
                .isEqualTo("PAGAMENTOS_CIFRA_INDISPONIVEL");
        JsonNode contas = api.get("/financeiro/contas", admin, 200).get("contas");
        assertThat(contas).hasSize(1);
        assertThat(contas.get(0).get("dados").get("finalDaConta").isNull()).isTrue();

        // Gravado com uma chave que saiu: a lista responde sem o final e copiar é 503.
        jdbc.update("update conta_financeira set numero_cifrado = 'v1:saiu:AAAAAAAAAAAAAAAA:AAAA' where id = ?::uuid", id);
        assertThat(api.get("/financeiro/contas", admin, 200).get("contas").get(0).get("dados").get("finalDaConta").isNull())
                .isTrue();
        api.post("/financeiro/contas/" + id + "/dados", admin, Map.of(), 503);
        // Na subida só avisa, com o id da chave.
        verificacao.avisarContasSemChave();
        assertThat(saida.getAll()).containsPattern("cifrados com chave fora de TREINOS_PAGAMENTOS_CHAVES \\(ids [^)]*saiu");
    }
}
