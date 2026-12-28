package br.com.treinos.api.biblioteca;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.AlimentoRequest;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.dieta.ConteudoDieta.Opcao;
import br.com.treinos.api.dieta.ConteudoDieta.Refeicao;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * TACO como base de leitura direta (V161): o item da dieta pode apontar para o id do catálogo, sem cópia na biblioteca.
 * Busca e {@code por-ids} trazem o sódio e a kcal nula do sal; {@code /alimentos/fatores} e a publicação dão ao id do
 * catálogo os fatores, o grupo e o nome pela mesma regra da cópia; o alimento da consultoria continua valendo; importar
 * item sem kcal funciona; outra consultoria não enxerga alimento de ninguém por esse caminho. Dados fictícios.
 */
@AutoConfigureMockMvc
class TacoLeituraDiretaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void buscaEPorIdsTrazemSodioEKcalNulaDoSal() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        String sal = taco(517);
        String feijoada = taco(540);

        JsonNode itemDaBusca = api.get("/catalogo/alimentos?busca=grosso&limite=50", treinador, 200).get("itens")
                .valueStream().filter(a -> a.path("id").asString().equals(sal)).findFirst().orElseThrow();
        assertThat(itemDaBusca.path("kcal").isNull()).isTrue();
        assertThat(itemDaBusca.path("proteina").isNull()).isTrue();
        assertThat(itemDaBusca.path("sodio").decimalValue()).isEqualByComparingTo("39943.20");

        String daBiblioteca = api.post("/alimentos", treinador, alimento("Alimento fictício da biblioteca", null), 200)
                .path("id").asString();
        JsonNode porIds = api.get("/catalogo/alimentos/por-ids?ids=" + String.join(",", feijoada, sal,
                UUID.randomUUID().toString(), daBiblioteca, feijoada), treinador, 200);
        // Na ordem pedida, sem repetir; id que não é do catálogo (inclusive o da biblioteca) fica fora.
        assertThat(porIds.valueStream().map(a -> a.path("id").asString())).containsExactly(feijoada, sal);
        assertThat(porIds.get(0).path("nome").asString()).isEqualTo("Feijoada");
        assertThat(porIds.get(0).path("sodio").decimalValue()).isEqualByComparingTo("278.22");
        assertThat(porIds.get(0).path("naBiblioteca").asBoolean()).isFalse();
        assertThat(porIds.get(1).path("kcal").isNull()).isTrue();

        api.post("/alimentos/importar-catalogo", treinador, Map.of("ids", List.of(feijoada)), 200);
        assertThat(api.get("/catalogo/alimentos/por-ids?ids=" + feijoada, treinador, 200).get(0).path("naBiblioteca")
                .asBoolean()).isTrue();

        assertThat(api.get("/catalogo/alimentos/por-ids", treinador, 200)).isEmpty();
        List<String> muitos = new ArrayList<>();
        for (int i = 0; i < 101; i++) muitos.add(UUID.randomUUID().toString());
        api.get("/catalogo/alimentos/por-ids?ids=" + String.join(",", muitos), treinador, 400);
        assertThat(api.get("/catalogo/alimentos/por-ids?ids=" + String.join(",", muitos.subList(0, 100)), treinador, 200))
                .isEmpty();

        // Mesma autorização de /alimentos/fatores: só DIETA_LER basta; sem as três, 403.
        String usuario = treinador.path("usuario").path("id").asString();
        jdbc.update("update usuario u set perfil_id = p.id from perfil p where u.id = ?::uuid "
                + "and p.consultoria_id = u.consultoria_id and p.nome = 'Assistente'", usuario);
        jdbc.update("delete from perfil_permissao pp using usuario u where u.id = ?::uuid and pp.perfil_id = u.perfil_id "
                + "and pp.codigo in ('BIBLIOTECA_LER', 'MODELO_LER')", usuario);
        assertThat(api.get("/catalogo/alimentos/por-ids?ids=" + sal, treinador, 200)).hasSize(1);
        jdbc.update("delete from perfil_permissao pp using usuario u where u.id = ?::uuid and pp.perfil_id = u.perfil_id "
                + "and pp.codigo = 'DIETA_LER'", usuario);
        api.get("/catalogo/alimentos/por-ids?ids=" + sal, treinador, 403);
    }

    @Test
    void criarAlimentoMostraOParecidoDaTacoEGuardaAMarca() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        String nome = jdbc.queryForObject("select nome from catalogo_alimento where id = ?::uuid", String.class, taco(517));
        String rota = "/catalogo/alimentos/similares?nome=" + nome; // o MockMvc codifica
        assertThat(api.get(rota, treinador, 200).valueStream().map(a -> a.path("id").asString())).contains(taco(517));

        java.util.Map<String, Object> novo = json.convertValue(alimento("Iogurte fictício", null), java.util.LinkedHashMap.class);
        novo.put("marca", "Marca Fictícia");
        String id = api.post("/alimentos", treinador, novo, 200).path("id").asString();
        assertThat(jdbc.queryForObject("select marca from alimento where id = ?::uuid", String.class, id)).isEqualTo("Marca Fictícia");
        novo.remove("marca");
        assertThat(api.put("/alimentos/" + id, treinador, novo, 200).path("marca").asString()).as("ausente mantém").isEqualTo("Marca Fictícia");
        novo.put("marca", " ");
        assertThat(api.put("/alimentos/" + id, treinador, novo, 200).path("marca").isNull()).as("em branco apaga").isTrue();
    }

    @Test
    void medidasDaTacoSaoAjustadasPorConsultoriaSemMudarAFonte() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        JsonNode dono = api.novoTreinador();
        JsonNode outro = api.novoTreinador();
        String feijoada = taco(540);
        String rota = "/catalogo/alimentos/" + feijoada + "/medidas";
        String porIds = "/catalogo/alimentos/por-ids?ids=" + feijoada;
        JsonNode base = api.get(porIds, dono, 200).get(0).path("medidasCaseiras");
        assertThat(base.valueStream().filter(m -> m.path("padrao").asBoolean())).hasSize(1);

        var lista = List.of(Map.of("nome", "medida fictícia", "quantidade", 32, "padrao", true, "descricao", "Rótulo fictício"));
        var pedido = Map.of("medidas", lista);
        JsonNode ajuste = api.put(rota, dono, pedido, 200);
        String versao = ajuste.path("versaoDasMedidas").asString();
        assertThat(ajuste.path("medidasAjustadas").asBoolean()).isTrue();
        assertThat(ajuste.path("medidasDaBase")).isEqualTo(base);
        assertThat(ajuste.path("medidasCaseiras").get(0).path("descricao").asString()).isEqualTo("Rótulo fictício");
        assertThat(api.get(porIds, dono, 200).get(0).path("medidasCaseiras")).isEqualTo(ajuste.path("medidasCaseiras"));
        assertThat(api.get(porIds, outro, 200).get(0).path("medidasCaseiras")).isEqualTo(base);
        api.put(rota, dono, pedido, 409);
        api.delete(rota + "?versao=" + versao, outro, 409);
        api.delete(rota, dono, 409);

        assertThat(api.post("/alimentos/importar-catalogo", dono, Map.of("ids", List.of(feijoada)), 200)
                .path("importados").asInt()).isEqualTo(1);
        JsonNode restaurado = api.delete(rota + "?versao=" + versao, dono, 200);
        assertThat(restaurado.path("medidasCaseiras")).isEqualTo(base);
        assertThat(restaurado.path("medidasAjustadas").asBoolean()).isFalse();
        assertThat(api.get("/alimentos", dono, 200).valueStream()
                .filter(a -> a.path("nome").asString().equals("Feijoada"))
                .findFirst().orElseThrow().path("medidasCaseiras")).isEqualTo(ajuste.path("medidasCaseiras"));

        JsonNode recriado = api.put(rota, dono, pedido, 200);
        assertThat(recriado.path("versaoDasMedidas").asString()).isNotEqualTo(versao);
        api.delete(rota + "?versao=" + versao, dono, 409);

        String usuario = outro.path("usuario").path("id").asString();
        jdbc.update("update usuario u set perfil_id = p.id from perfil p where u.id = ?::uuid "
                + "and p.consultoria_id = u.consultoria_id and p.nome = 'Assistente'", usuario);
        jdbc.update("delete from perfil_permissao pp using usuario u where u.id = ?::uuid and pp.perfil_id = u.perfil_id "
                + "and pp.codigo = 'BIBLIOTECA_ALTERAR'", usuario);
        api.put(rota, outro, pedido, 403);
        api.delete(rota, outro, 403);
    }

    @Test
    void fatoresEPublicacaoDoIdDoCatalogoSeguemARegraDaCopiaEOAlimentoDaConsultoriaVale() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        JsonNode outro = api.novoTreinador();
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício");
        String arroz = taco(3); // Arroz, tipo 1, cozido: cocção estimada 2,60

        // A cópia ("Importar do catálogo") que outra consultoria faz é a referência da regra.
        api.post("/alimentos/importar-catalogo", outro, Map.of("ids", List.of(arroz)), 200);
        JsonNode copia = api.get("/alimentos", outro, 200).valueStream()
                .filter(a -> a.path("nome").asString().equals("Arroz, tipo 1, cozido")).findFirst().orElseThrow();

        JsonNode fatores = api.get("/alimentos/fatores?ids=" + arroz, treinador, 200);
        assertThat(fatores).hasSize(1);
        JsonNode doCatalogo = fatores.get(0);
        assertThat(doCatalogo.path("alimentoId").asString()).isEqualTo(arroz);
        assertThat(doCatalogo.path("nome").asString()).isEqualTo("Arroz, tipo 1, cozido");
        assertThat(doCatalogo.path("fatorCoccao").decimalValue()).isEqualByComparingTo("2.60");
        assertThat(doCatalogo.path("fatorCorrecao").decimalValue()).isEqualByComparingTo(copia.path("fatorCorrecao").decimalValue());
        assertThat(doCatalogo.path("fatorCoccao").decimalValue()).isEqualByComparingTo(copia.path("fatorCoccao").decimalValue());
        assertThat(doCatalogo.path("grupo").asString()).isEqualTo(copia.path("grupo").asString());

        // A consultoria importa o mesmo arroz e muda a cocção: o item que aponta para a cópia usa a dela.
        api.post("/alimentos/importar-catalogo", treinador, Map.of("ids", List.of(arroz)), 200);
        String propria = api.get("/alimentos", treinador, 200).valueStream()
                .filter(a -> a.path("nome").asString().equals("Arroz, tipo 1, cozido")).findFirst().orElseThrow()
                .path("id").asString();
        jdbc.update("update alimento set fator_coccao = 3.00 where id = ?::uuid", propria);
        Map<String, JsonNode> porId = new HashMap<>();
        api.get("/alimentos/fatores?ids=" + String.join(",", arroz, propria, UUID.randomUUID().toString()), treinador, 200)
                .forEach(f -> porId.put(f.path("alimentoId").asString(), f));
        assertThat(porId.keySet()).containsExactlyInAnyOrder(arroz, propria);
        assertThat(porId.get(propria).path("fatorCoccao").decimalValue()).isEqualByComparingTo("3.00");
        assertThat(porId.get(arroz).path("fatorCoccao").decimalValue()).isEqualByComparingTo("2.60");

        // Publicar: o id do catálogo ganha os dados do catálogo, a cópia os dela, o inexistente nada; o cliente não escolhe.
        BigDecimal inventado = new BigDecimal("9.99");
        String id = publicar(api, treinador, aluno, List.of(
                item(UUID.fromString(arroz), "Arroz do catálogo", inventado),
                item(UUID.fromString(propria), "Arroz da biblioteca", null),
                item(UUID.randomUUID(), "Item fictício sem alimento", inventado),
                item(UUID.fromString(taco(472)), "Aguardente fictícia", null)));
        JsonNode itens = api.get("/planos-dieta/" + id + "/versoes/1", treinador, 200).path("conteudo").path("refeicoes")
                .get(0).path("opcoes").get(0).path("itens");
        assertThat(itens.get(0).path("fatorCoccao").decimalValue()).isEqualByComparingTo("2.60");
        assertThat(itens.get(0).path("fatorCorrecao").decimalValue()).isEqualByComparingTo(copia.path("fatorCorrecao").decimalValue());
        assertThat(itens.get(0).path("grupo").asString()).isEqualTo(copia.path("grupo").asString());
        assertThat(itens.get(0).path("nomeBiblioteca").asString()).isEqualTo("Arroz, tipo 1, cozido");
        assertThat(itens.get(0).path("nome").asString()).isEqualTo("Arroz do catálogo");
        assertThat(itens.get(1).path("fatorCoccao").decimalValue()).isEqualByComparingTo("3.00");
        assertThat(itens.get(2).path("fatorCorrecao").isNull()).isTrue();
        assertThat(itens.get(2).path("nomeBiblioteca").isNull()).isTrue();
        // Item do catálogo com kcal só (o resto nulo) também publica, com os fatores estimados.
        assertThat(itens.get(3).path("nomeBiblioteca").asString()).isEqualTo("Cana, aguardente");
        assertThat(itens.get(3).path("fatorCorrecao").decimalValue()).isEqualByComparingTo("1.00");
        // Nada foi copiado para a biblioteca por apontar para o catálogo.
        assertThat(api.get("/alimentos", treinador, 200).valueStream().map(a -> a.path("nome").asString()))
                .doesNotContain("Cana, aguardente");
    }

    @Test
    void importarItemSemKcalGravaKcalNula() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        JsonNode resultado = api.post("/alimentos/importar-catalogo", treinador,
                Map.of("ids", List.of(taco(517), taco(472))), 200);
        assertThat(resultado.path("importados").asInt()).isEqualTo(2);
        Map<String, JsonNode> porNome = new HashMap<>();
        api.get("/alimentos", treinador, 200).forEach(a -> porNome.put(a.path("nome").asString(), a));
        assertThat(porNome.get("Sal, grosso").path("kcal").isNull()).isTrue();
        assertThat(porNome.get("Sal, grosso").path("proteina").isNull()).isTrue();
        assertThat(porNome.get("Cana, aguardente").path("kcal").decimalValue()).isEqualByComparingTo("215.66");
        assertThat(porNome.get("Cana, aguardente").path("carboidrato").isNull()).isTrue();
        assertThat(porNome.get("Cana, aguardente").path("fibra").isNull()).isTrue();
    }

    @Test
    void outraConsultoriaNaoEnxergaAlimentoDeOutraPeloCaminhoDoCatalogo() throws Exception {
        var api = new ApiDeTeste(mvc, json);
        JsonNode dono = api.novoTreinador();
        JsonNode outro = api.novoTreinador();
        UUID alunoDoOutro = api.criarAluno(outro, "Aluno Fictício");
        String doDono = api.post("/alimentos", dono, alimento("Alimento fictício do dono", "1.30"), 200).path("id").asString();

        assertThat(api.get("/alimentos/fatores?ids=" + doDono, outro, 200)).isEmpty();
        assertThat(api.get("/catalogo/alimentos/por-ids?ids=" + doDono, outro, 200)).isEmpty();
        String id = publicar(api, outro, alunoDoOutro, List.of(item(UUID.fromString(doDono), "Item fictício", null)));
        JsonNode item = api.get("/planos-dieta/" + id + "/versoes/1", outro, 200).path("conteudo").path("refeicoes").get(0)
                .path("opcoes").get(0).path("itens").get(0);
        assertThat(item.path("fatorCorrecao").isNull()).isTrue();
        assertThat(item.path("nomeBiblioteca").isNull()).isTrue();
        assertThat(item.path("grupo").isNull()).isTrue();
    }

    private static String publicar(ApiDeTeste api, JsonNode login, UUID aluno, List<Item> itens) throws Exception {
        ConteudoDieta conteudo = new ConteudoDieta(null, null, null, List.of(new Refeicao(UUID.randomUUID(), "Almoço",
                "12:00", null, List.of(new Opcao(UUID.randomUUID(), "A", itens)))), List.of(), null, List.of());
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-dieta", login, Map.of("titulo", "Dieta"), 200);
        String id = plano.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-dieta/" + id + "/rascunho", login,
                ApiDeTeste.rascunho("Dieta", conteudo, plano.path("plano").path("versao").asLong()), 200);
        api.post("/planos-dieta/" + id + "/publicar", login,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        return id;
    }

    /** Item ligado a um alimento; o cliente pode mandar fatores, mas a publicação os regrava. */
    private static Item item(UUID alimentoId, String nome, BigDecimal fatores) {
        return new Item(UUID.randomUUID(), alimentoId, nome, new BigDecimal("100"), "g", new BigDecimal("100"),
                BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, false, fatores, fatores, null, null, null);
    }

    private static AlimentoRequest alimento(String nome, String fatorCorrecao) {
        return new AlimentoRequest(nome, new BigDecimal("100"), "g", new BigDecimal("100"), BigDecimal.ONE,
                BigDecimal.TEN, BigDecimal.ZERO, null, null, null,
                fatorCorrecao == null ? null : new BigDecimal(fatorCorrecao), null, null,
                null, null, null, null, null, null, null);
    }

    private String taco(int numero) {
        return jdbc.queryForObject("select id::text from catalogo_alimento where id = md5(?)::uuid", String.class,
                "catalogo-alimento:taco:" + numero);
    }
}
