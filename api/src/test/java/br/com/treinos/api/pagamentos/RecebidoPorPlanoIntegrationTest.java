package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Recebido por plano" do painel fecha com o cartão "Recebido": a avulsa (e o acordo sem contratação) vai na linha
 * "Avulsas e acordos". Os mesmos centavos em Visão geral, Cobranças e Movimentações. Dados fictícios.
 */
@AutoConfigureMockMvc
class RecebidoPorPlanoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;

    private void pagarAbertas(JsonNode quem, UUID aluno) throws Exception {
        for (JsonNode c : api.get("/alunos/" + aluno + "/cobrancas", quem, 200)) {
            api.post("/cobrancas/" + c.get("id").asString() + "/baixa-manual", quem,
                    Map.of("data", hoje.toString(), "forma", "PIX_DIRETO", "versao", c.get("versao").asLong()), 200);
        }
    }

    private void mensalidadePaga(JsonNode quem, long valor) throws Exception {
        UUID aluno = api.criarAluno(quem, "Aluno Fictício " + UUID.randomUUID());
        JsonNode plano = api.post("/financeiro/planos", quem,
                Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", valor, "periodicidade", "MENSAL"), 200);
        api.post("/alunos/" + aluno + "/contratacoes", quem, Map.of("planoComercialId", plano.get("id").asString(),
                "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
        pagarAbertas(quem, aluno);
    }

    private void avulsaPaga(JsonNode quem, long valor) throws Exception {
        UUID aluno = api.criarAluno(quem, "Aluno Fictício " + UUID.randomUUID());
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("pedidoId", UUID.randomUUID().toString());
        corpo.put("alunoIds", List.of(aluno.toString()));
        corpo.put("descricao", "Avaliação fictícia");
        corpo.put("valorCentavos", valor);
        corpo.put("primeiroVencimento", hoje.toString());
        corpo.put("parcelas", 1);
        api.post("/financeiro/cobrancas-avulsas", quem, corpo, 201);
        pagarAbertas(quem, aluno);
    }

    @Test
    void asLinhasPorPlanoSomamOMesmoRecebidoDeCobrancasEDeMovimentacoes() throws Exception {
        api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        mensalidadePaga(admin, 10_001);
        mensalidadePaga(admin, 9_999);
        avulsaPaga(admin, 3_333);
        JsonNode outro = api.novoTreinador();
        avulsaPaga(outro, 77_777);

        JsonNode painel = api.get("/financeiro/painel", admin, 200);
        long recebido = painel.get("cartoes").get("recebidoCentavos").asLong();
        assertThat(recebido).isEqualTo(23_333);
        long somaDasLinhas = 0;
        JsonNode avulsas = null;
        for (JsonNode linha : painel.get("porPlano")) {
            somaDasLinhas += linha.get("valorCentavos").asLong();
            if (linha.get("planoId").isNull()) {
                avulsas = linha;
            }
        }
        assertThat(painel.get("porPlano")).hasSize(3);
        assertThat(somaDasLinhas).isEqualTo(recebido);
        assertThat(avulsas.get("nome").asString()).isEqualTo("Avulsas e acordos");
        assertThat(avulsas.get("cobrancas").asLong()).isEqualTo(1);
        assertThat(avulsas.get("valorCentavos").asLong()).isEqualTo(3_333);

        String periodo = "de=" + hoje.withDayOfMonth(1) + "&ate=" + hoje;
        assertThat(api.get("/financeiro/extrato?" + periodo, admin, 200).get("entrouCentavos").asLong()).isEqualTo(recebido);
        assertThat(api.get("/financeiro/cobrancas?situacao=PAGA&pagoDe=" + hoje.withDayOfMonth(1) + "&pagoAte=" + hoje, admin, 200)
                .get("totais").get("pagoCentavos").asLong()).isEqualTo(recebido);
        // A outra consultoria vê só o dela.
        JsonNode dele = api.get("/financeiro/painel", outro, 200).get("porPlano");
        assertThat(dele).hasSize(1);
        assertThat(dele.get(0).get("valorCentavos").asLong()).isEqualTo(77_777);
    }

    @Test
    void semAvulsaPagaNaoHaLinhaSemPlano() throws Exception {
        api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        mensalidadePaga(admin, 10_000);

        JsonNode porPlano = api.get("/financeiro/painel", admin, 200).get("porPlano");

        assertThat(porPlano).hasSize(1);
        assertThat(porPlano.get(0).get("planoId").isNull()).isFalse();
    }
}
