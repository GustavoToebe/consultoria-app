package br.com.treinos.api.dieta;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.AlimentoRequest;
import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.dieta.ConteudoDieta.Opcao;
import br.com.treinos.api.dieta.ConteudoDieta.Refeicao;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Observação por alimento (lote 30/11, sem migration): {@code ConteudoDieta.Item.observacao} opcional, até 300 depois do
 * strip, vazio = nulo. Vai do rascunho à versão publicada (que copia fator e grupo da biblioteca e não a observação) e
 * às cópias (outro aluno, replicar, modelo e pacote); acima do limite dá 400 sem repetir o texto. Dados fictícios.
 */
@AutoConfigureMockMvc
class DietaObservacaoDoItemIntegrationTest extends AbstractIntegrationTest {

    private static final String OBS = "Pesar cru, sem o caldo.";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;

    private static Item item(UUID alimentoId, String nome, String observacao) {
        return new Item(UUID.randomUUID(), alimentoId, nome, new BigDecimal("100"), "g", new BigDecimal("100"),
                BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, alimentoId == null, null, null, null, null, observacao);
    }

    private static ConteudoDieta dieta(Item... itens) {
        return new ConteudoDieta(null, null, null, List.of(new Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new Opcao(UUID.randomUUID(), "A", List.of(itens))))), List.of(), null, List.of());
    }

    private static JsonNode itens(JsonNode conteudo) {
        return conteudo.path("refeicoes").get(0).path("opcoes").get(0).path("itens");
    }

    private static void assertSemObservacao(JsonNode item) {
        assertThat(item.path("observacao").isNull() || item.path("observacao").isMissingNode()).isTrue();
    }

    private static void assertLevouAObservacao(JsonNode conteudo) {
        assertThat(itens(conteudo).get(0).path("observacao").asString()).isEqualTo(OBS);
        assertSemObservacao(itens(conteudo).get(1));
    }

    @Test
    void observacaoDoItemVaiDoRascunhoAVersaoEAsCopiasELimiteNaoRepeteOTexto() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício");
        UUID outro = api.criarAluno(treinador, "Outro Aluno Fictício");
        JsonNode alunoLogado = api.convidarEEntrar(treinador, aluno);
        UUID alimento = UUID.fromString(api.post("/alimentos", treinador, new AlimentoRequest("Cereal fictício cozido",
                new BigDecimal("100"), "g", new BigDecimal("100"), BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, null,
                null, null, new BigDecimal("1.10"), new BigDecimal("2.50"), null, null, null, null, null, null, null, null),
                200).get("id").asString());

        JsonNode plano = api.post("/alunos/" + aluno + "/planos-dieta", treinador, Map.of("titulo", "Dieta"), 200);
        String id = plano.get("plano").get("id").asString();
        // Espaços em volta saem, o item só de espaços fica sem observação e o manual também leva a dele.
        Item comObs = item(alimento, "Cereal fictício cozido", "  " + OBS + "  ");
        JsonNode salvo = api.put("/planos-dieta/" + id + "/rascunho", treinador, ApiDeTeste.rascunho("Dieta",
                dieta(comObs, item(null, "Item manual", "   ")), plano.path("plano").path("versao").asLong()), 200);
        assertLevouAObservacao(salvo.get("rascunho"));
        assertThat(api.post("/planos-dieta/" + id + "/validar", treinador, null, 200).get("erros")).isEmpty();

        // Publicar copia fator e grupo da biblioteca e mantém a observação do plano; o aluno e a versão a leem.
        api.post("/planos-dieta/" + id + "/publicar", treinador,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        JsonNode doAluno = api.get("/aluno/dieta", alunoLogado, 200).get("dieta").get("conteudo");
        assertLevouAObservacao(doAluno);
        assertThat(itens(doAluno).get(0).get("fatorCorrecao").decimalValue()).isEqualByComparingTo("1.10");
        assertLevouAObservacao(api.get("/planos-dieta/" + id + "/versoes/1", treinador, 200).get("conteudo"));
        JsonNode origem = api.get("/planos-dieta/" + id, treinador, 200);

        // Cópia para outro aluno, replicar o plano e modelo: a observação (do plano) vai junto.
        JsonNode copia = api.post("/planos-dieta/" + id + "/copiar-para-aluno", treinador,
                Map.of("alunoId", outro, "titulo", "Cópia", "inicio", "2026-11-02", "fim", "2026-11-29"), 200);
        assertLevouAObservacao(api.get("/planos-dieta/" + copia.get("planoId").asString(), treinador, 200).get("rascunho"));
        assertLevouAObservacao(api.post("/planos-dieta/" + id + "/replicar", treinador, Map.of("titulo", "Replica"), 200)
                .get("rascunho"));
        String modelo = api.post("/planos-dieta/" + id + "/salvar-como-receita", treinador, Map.of("nome", "Modelo fictício"),
                200).get("id").asString();
        assertLevouAObservacao(api.get("/receitas/" + modelo, treinador, 200).get("conteudo"));
        JsonNode aplicado = api.post("/receitas/" + modelo + "/aplicar", treinador,
                Map.of("alunoId", outro, "titulo", "Aplicado"), 200);
        assertLevouAObservacao(api.get("/planos-dieta/" + aplicado.get("planoId").asString(), treinador, 200).get("rascunho"));

        // Acima de 300 (depois do strip): 400 ao salvar, no plano e no modelo, sem o texto na resposta.
        String longa = "Observação fictícia " + "x".repeat(300);
        String recusa = api.put("/planos-dieta/" + id + "/rascunho", treinador, ApiDeTeste.rascunho("Dieta",
                dieta(item(null, "Item manual", longa)), origem.path("plano").path("versao").asLong()), 400).toString();
        assertThat(recusa).doesNotContain("fictícia").doesNotContain("xxxxxxxx");
        String recusaDoModelo = api.post("/receitas", treinador, Map.of("tipo", "PLANO_DIETA", "nome", "Dieta longa",
                "conteudo", dieta(item(null, "Item manual", longa))), 400).toString();
        assertThat(recusaDoModelo).doesNotContain("fictícia").doesNotContain("xxxxxxxx");

        // Exatamente 300 passa.
        api.put("/planos-dieta/" + id + "/rascunho", treinador, ApiDeTeste.rascunho("Dieta",
                dieta(item(null, "Item manual", "y".repeat(300))), origem.path("plano").path("versao").asLong()), 200);
    }
}
