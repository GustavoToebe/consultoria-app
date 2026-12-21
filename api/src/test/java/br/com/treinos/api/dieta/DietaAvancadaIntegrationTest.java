package br.com.treinos.api.dieta;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.AlimentoRequest;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.MedidaCaseira;
import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.dieta.ConteudoDieta.Opcao;
import br.com.treinos.api.dieta.ConteudoDieta.Refeicao;
import br.com.treinos.api.dieta.ConteudoDieta.Substituto;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Lote 3A (D3 e D4): medida caseira e substitutos no item da dieta e medidas caseiras na biblioteca. A publicação guarda
 * medida, substitutos e o nome do alimento na biblioteca ({@code nomeBiblioteca}, do momento, sobrescrevendo o do
 * cliente; nulo para alimento de outra consultoria); o aluno lê tudo; a biblioteca grava, apaga e recusa as medidas; o
 * catálogo leva a curadoria da migration. Dados fictícios.
 */
@AutoConfigureMockMvc
class DietaAvancadaIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private static AlimentoRequest alimento(String nome, List<MedidaCaseira> medidas) {
        return new AlimentoRequest(nome, new BigDecimal("100"), "g", null, BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO,
                null, null, null, null, null, null, null, null, null, null, null, null, null, medidas);
    }

    private static UUID id(JsonNode n) {
        return UUID.fromString(n.get("id").asString());
    }

    private static ConteudoDieta dieta(Item item) {
        return new ConteudoDieta("Objetivo fictício", null, null, List.of(new Refeicao(UUID.randomUUID(), "Almoço", "12:00",
                null, List.of(new Opcao(UUID.randomUUID(), "A", List.of(item))))), List.of(), null, List.of());
    }

    private static Item item(UUID alimentoId, UUID substitutoId) {
        return new Item(UUID.randomUUID(), alimentoId, "Cereal fictício", new BigDecimal("100"), "g", new BigDecimal("50"),
                BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, false, null, null, null, null, null, "colher de sopa",
                new BigDecimal("4"), List.of(new Substituto(substitutoId, "Massa fictícia", new BigDecimal("120"), "g", new BigDecimal("168"), null, null, null)),
                "Nome que o cliente inventou");
    }

    private static JsonNode primeiroItem(JsonNode conteudo) {
        return conteudo.get("refeicoes").get(0).get("opcoes").get(0).get("itens").get(0);
    }

    private JsonNode publicar(ApiDeTeste api, JsonNode login, UUID aluno, ConteudoDieta conteudo, int esperado) throws Exception {
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-dieta", login, Map.of("titulo", "Dieta"), 200);
        String id = plano.get("plano").get("id").asString();
        JsonNode salvo = api.put("/planos-dieta/" + id + "/rascunho", login,
                ApiDeTeste.rascunho("Dieta", conteudo, plano.path("plano").path("versao").asLong()), 200);
        JsonNode r = api.post("/planos-dieta/" + id + "/publicar", login,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), esperado);
        return esperado == 200 ? api.get("/planos-dieta/" + id + "/versoes/1", login, 200).get("conteudo") : r;
    }

    @Test
    void publicarGuardaMedidaSubstitutosENomeDaBibliotecaEOAlunoLe() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício");
        JsonNode alunoLogado = api.convidarEEntrar(treinador, aluno);
        UUID cereal = id(api.post("/alimentos", treinador, alimento("Cereal fictício da biblioteca", null), 200));
        UUID massa = id(api.post("/alimentos", treinador, alimento("Massa fictícia da biblioteca", null), 200));

        JsonNode versao = publicar(api, treinador, aluno, dieta(item(cereal, massa)), 200);
        JsonNode i = primeiroItem(versao);
        assertThat(i.get("quantidade").decimalValue()).isEqualByComparingTo("100");
        assertThat(i.get("medidaCaseira").asString()).isEqualTo("colher de sopa");
        assertThat(i.get("medidaCaseiraQtd").decimalValue()).isEqualByComparingTo("4");
        assertThat(i.get("substitutos")).hasSize(1);
        assertThat(i.get("substitutos").get(0).get("quantidade").decimalValue()).isEqualByComparingTo("120");
        assertThat(i.get("substitutos").get(0).get("alimentoId").asString()).isEqualTo(massa.toString());
        assertThat(i.get("substitutos").get(0).get("kcal").decimalValue()).isEqualByComparingTo("168");
        // O nome da biblioteca é o do alimento no momento, nunca o que o cliente mandou; o nome mostrado fica.
        assertThat(i.get("nomeBiblioteca").asString()).isEqualTo("Cereal fictício da biblioteca");
        assertThat(i.get("nome").asString()).isEqualTo("Cereal fictício");

        JsonNode doAluno = primeiroItem(api.get("/aluno/dieta", alunoLogado, 200).get("dieta").get("conteudo"));
        assertThat(doAluno.get("medidaCaseira").asString()).isEqualTo("colher de sopa");
        assertThat(doAluno.get("substitutos").get(0).get("nome").asString()).isEqualTo("Massa fictícia");
    }

    @Test
    void alimentoDeOutraConsultoriaNaoDaNomeDaBiblioteca() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode outra = api.novoTreinador();
        UUID deFora = id(api.post("/alimentos", outra, alimento("Alimento fictício de fora", null), 200));
        JsonNode treinador = api.novoTreinador();
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício");

        JsonNode i = primeiroItem(publicar(api, treinador, aluno, dieta(item(deFora, null)), 200));
        assertThat(i.get("nomeBiblioteca").isNull()).isTrue();
        assertThat(i.get("grupo").isNull()).isTrue();
        // E o alimento de outra consultoria não se altera daqui.
        api.put("/alimentos/" + deFora, treinador, alimento("Tentativa fictícia", List.of()), 404);
    }

    @Test
    void publicarRecusaMedidaSemQuantidadeESubstitutoRepetido() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício");
        UUID cereal = id(api.post("/alimentos", treinador, alimento("Cereal fictício", null), 200));
        Item base = item(cereal, null);
        Item ruim = new Item(base.uid(), cereal, base.nome(), base.quantidade(), "un", base.kcal(), base.proteina(),
                base.carboidrato(), base.gordura(), false, null, null, null, null, null, "colher de sopa", null,
                List.of(new Substituto(cereal, "O próprio", BigDecimal.TEN, "g", null, null, null, null)), null);

        JsonNode erro = publicar(api, treinador, aluno, dieta(ruim), 422);
        assertThat(erro.get("codigo").asString()).isEqualTo("PLANO_INVALIDO");
        assertThat(erro.get("fieldErrors").valueStream().map(e -> e.get("field").asString())).contains(
                "refeicoes[0].opcoes[0].itens[0].medidaCaseiraQtd", "refeicoes[0].opcoes[0].itens[0].unidade",
                "refeicoes[0].opcoes[0].itens[0].substitutos[0].alimentoId");
    }

    @Test
    void bibliotecaGravaMantemApagaERecusaMedidasCaseiras() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        List<MedidaCaseira> medidas = List.of(new MedidaCaseira("  colher de sopa ", new BigDecimal("25")),
                new MedidaCaseira("escumadeira", new BigDecimal("90")));
        JsonNode criado = api.post("/alimentos", treinador, alimento("Cereal fictício com medida", medidas), 200);
        assertThat(criado.get("medidasCaseiras")).hasSize(2);
        assertThat(criado.get("medidasCaseiras").get(0).get("nome").asString()).isEqualTo("colher de sopa");
        UUID id = id(criado);

        // Sem o campo (null), mantém; lista vazia apaga.
        AlimentoRequest semCampo = new AlimentoRequest("Cereal fictício com medida", new BigDecimal("100"), "g", null,
                BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, null, null, null, null, null, null, null, null, null, null,
                null, null, null);
        assertThat(api.put("/alimentos/" + id, treinador, semCampo, 200).get("medidasCaseiras")).hasSize(2);
        assertThat(api.put("/alimentos/" + id, treinador, alimento("Cereal fictício com medida", List.of()), 200)
                .get("medidasCaseiras")).isEmpty();

        JsonNode erro = api.put("/alimentos/" + id, treinador, alimento("Cereal fictício com medida", List.of(
                new MedidaCaseira("Colher de Sopa", BigDecimal.TEN), new MedidaCaseira("colher de sopa", BigDecimal.ZERO))), 422);
        assertThat(erro.get("codigo").asString()).isEqualTo("ALIMENTO_INVALIDO");
        assertThat(erro.get("fieldErrors").valueStream().map(e -> e.get("field").asString()))
                .containsExactlyInAnyOrder("medidasCaseiras[1].nome", "medidasCaseiras[1].quantidade");
    }

    @Test
    void catalogoTrazACuradoriaEAImportacaoACopia() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        UUID mel = jdbc.queryForObject("select id from catalogo_alimento where nome = 'Mel, de abelha'", UUID.class);

        api.post("/alimentos/importar-catalogo", treinador, Map.of("ids", List.of(mel)), 200);
        JsonNode lista = api.get("/alimentos?busca=Mel", treinador, 200);
        JsonNode importado = lista.valueStream().filter(a -> a.get("nome").asString().equals("Mel, de abelha"))
                .findFirst().orElseThrow();
        assertThat(importado.get("medidasCaseiras").get(0).get("nome").asString()).isEqualTo("colher de sopa");
        assertThat(importado.get("medidasCaseiras").get(0).get("quantidade").decimalValue()).isEqualByComparingTo("20");
    }

    @Test
    void consultoriaNovaRecebeAsMedidasNosAlimentosDasDietasPadrao() throws Exception {
        // As dietas padrão copiam o arroz do catálogo na criação da consultoria (`DietasPadraoService.copiar`).
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        JsonNode lista = api.get("/alimentos?busca=Arroz", treinador, 200);
        JsonNode arroz = lista.valueStream().filter(a -> a.get("nome").asString().equals("Arroz, tipo 1, cozido"))
                .findFirst().orElseThrow();
        assertThat(arroz.get("medidasCaseiras").valueStream().map(m -> m.get("nome").asString()))
                .containsExactly("colher de servir cheia", "colher de sopa", "escumadeira");
        assertThat(arroz.get("medidasCaseiras").get(0).path("padrao").asBoolean()).isTrue();
    }
}
