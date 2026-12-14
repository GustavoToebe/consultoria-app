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
 * Lote 2C (D1 e D2): {@code ConteudoDieta.exibicaoValores} (COMPLETO, SEM_KCAL ou SO_QUANTIDADES; ausente lê COMPLETO) e o
 * nome mostrado do item (trocado pelo treinador mantendo o {@code alimentoId}) passam pelo rascunho, pela publicação (que
 * copia fator e grupo da biblioteca, mas não o nome), pela leitura do aluno, pela réplica, pela cópia para outro aluno e
 * pelo modelo de dieta. O nome do item nunca vai à auditoria. Dados fictícios.
 */
@AutoConfigureMockMvc
class DietaExibicaoENomeDoItemIntegrationTest extends AbstractIntegrationTest {

    private static final String NOME_DA_BIBLIOTECA = "Cereal fictício cozido";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private static String nomeMostrado() {
        return "Nome-de-exibicao-ficticio-" + UUID.randomUUID().toString().substring(0, 8);
    }

    private static ConteudoDieta dieta(UUID alimentoId, String nomeDoItem, String exibicao) {
        Item item = new Item(UUID.randomUUID(), alimentoId, nomeDoItem, new BigDecimal("100"), "g", new BigDecimal("100"),
                BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, false);
        return new ConteudoDieta("Objetivo fictício", null, null, List.of(new Refeicao(UUID.randomUUID(), "Almoço", "12:00",
                null, List.of(new Opcao(UUID.randomUUID(), "A", List.of(item))))), List.of(), null, List.of(), null, null,
                List.of(), exibicao);
    }

    private static JsonNode primeiroItem(JsonNode conteudo) {
        return conteudo.get("refeicoes").get(0).get("opcoes").get(0).get("itens").get(0);
    }

    private static void assertLevou(JsonNode conteudo, String nome, String exibicao) {
        assertThat(conteudo.get("exibicaoValores").asString()).isEqualTo(exibicao);
        assertThat(primeiroItem(conteudo).get("nome").asString()).isEqualTo(nome);
    }

    private UUID alimento(ApiDeTeste api, JsonNode login) throws Exception {
        AlimentoRequest r = new AlimentoRequest(NOME_DA_BIBLIOTECA, new BigDecimal("100"), "g", new BigDecimal("100"),
                BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, null, null, null, new BigDecimal("1.10"),
                new BigDecimal("2.50"), "Carnes e ovos", null, null, null, null, null, null, null);
        return UUID.fromString(api.post("/alimentos", login, r, 200).get("id").asString());
    }

    private JsonNode salvar(ApiDeTeste api, JsonNode login, String id, Object conteudo, JsonNode detalhe) throws Exception {
        return api.put("/planos-dieta/" + id + "/rascunho", login,
                ApiDeTeste.rascunho("Dieta", conteudo, detalhe.path("plano").path("versao").asLong()), 200);
    }

    private JsonNode publicar(ApiDeTeste api, JsonNode login, String id, JsonNode detalhe, int esperado) throws Exception {
        return api.post("/planos-dieta/" + id + "/publicar", login,
                Map.of("versao", detalhe.path("plano").path("versao").asLong(), "confirmarAvisos", true), esperado);
    }

    @Test
    void publicarGuardaONomeMostradoEAExibicaoECopiaSoFatorEGrupoDaBiblioteca() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício");
        JsonNode alunoLogado = api.convidarEEntrar(treinador, aluno);
        UUID alimento = alimento(api, treinador);
        String nome = nomeMostrado();

        JsonNode plano = api.post("/alunos/" + aluno + "/planos-dieta", treinador, Map.of("titulo", "Dieta"), 200);
        String id = plano.get("plano").get("id").asString();
        JsonNode salvo = salvar(api, treinador, id, dieta(alimento, nome, "SEM_KCAL"), plano);
        assertLevou(salvo.get("rascunho"), nome, "SEM_KCAL");
        publicar(api, treinador, id, salvo, 200);

        JsonNode versao = api.get("/planos-dieta/" + id + "/versoes/1", treinador, 200).get("conteudo");
        assertLevou(versao, nome, "SEM_KCAL");
        JsonNode item = primeiroItem(versao);
        assertThat(item.get("alimentoId").asString()).isEqualTo(alimento.toString());
        assertThat(item.get("fatorCorrecao").decimalValue()).isEqualByComparingTo("1.10");
        assertThat(item.get("fatorCoccao").decimalValue()).isEqualByComparingTo("2.50");
        assertThat(item.get("grupo").asString()).isEqualTo("Carnes e ovos");
        assertThat(item.get("kcal").decimalValue()).isEqualByComparingTo("100");

        // O aluno lê o nome mostrado e o modo de exibição.
        assertLevou(api.get("/aluno/dieta", alunoLogado, 200).get("dieta").get("conteudo"), nome, "SEM_KCAL");

        // O nome é texto do treinador: nunca na auditoria.
        assertThat(jdbc.queryForObject("select count(*) from auditoria where resumo like ?", Integer.class,
                "%Nome-de-exibicao-ficticio%")).isZero();
    }

    @Test
    void replicarCopiarParaOutroAlunoEModeloLevamONomeMostradoEAExibicao() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode login = api.novoTreinador();
        UUID aluno = api.criarAluno(login, "Aluno Fictício");
        UUID outro = api.criarAluno(login, "Outro Aluno Fictício");
        UUID alimento = alimento(api, login);
        String nome = nomeMostrado();

        JsonNode plano = api.post("/alunos/" + aluno + "/planos-dieta", login, Map.of("titulo", "Dieta"), 200);
        String id = plano.get("plano").get("id").asString();
        publicar(api, login, id, salvar(api, login, id, dieta(alimento, nome, "SO_QUANTIDADES"), plano), 200);

        JsonNode replica = api.post("/planos-dieta/" + id + "/replicar", login, Map.of("titulo", "Replica"), 200);
        assertLevou(replica.get("rascunho"), nome, "SO_QUANTIDADES");

        JsonNode copia = api.post("/planos-dieta/" + id + "/copiar-para-aluno", login,
                Map.of("alunoId", outro, "titulo", "Cópia", "inicio", "2026-11-02", "fim", "2026-11-29"), 200);
        assertLevou(api.get("/planos-dieta/" + copia.get("planoId").asString(), login, 200).get("rascunho"), nome,
                "SO_QUANTIDADES");

        String modelo = api.post("/planos-dieta/" + id + "/salvar-como-receita", login, Map.of("nome", "Modelo fictício"), 200)
                .get("id").asString();
        assertLevou(api.get("/receitas/" + modelo, login, 200).get("conteudo"), nome, "SO_QUANTIDADES");
        JsonNode daReceita = api.post("/alunos/" + outro + "/planos-dieta", login,
                Map.of("titulo", "Do modelo", "receitaId", modelo), 200);
        assertLevou(daReceita.get("rascunho"), nome, "SO_QUANTIDADES");
    }

    @Test
    void semOCampoLeComoCompletoEValorDesconhecidoNaoPublica() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode login = api.novoTreinador();
        UUID aluno = api.criarAluno(login, "Aluno Fictício");
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-dieta", login, Map.of("titulo", "Dieta"), 200);
        String id = plano.get("plano").get("id").asString();
        assertThat(plano.get("rascunho").get("exibicaoValores").asString()).isEqualTo("COMPLETO");

        // Corpo sem a chave (cliente antigo ou versão gravada antes do campo): lê COMPLETO.
        Map<String, Object> semCampo = Map.of("refeicoes", List.of(Map.of("uid", UUID.randomUUID(), "nome", "Almoço",
                "opcoes", List.of(Map.of("uid", UUID.randomUUID(), "rotulo", "A", "itens", List.of(Map.of(
                        "uid", UUID.randomUUID(), "nome", "Item manual", "quantidade", 100, "unidade", "g", "kcal", 100,
                        "manual", true)))))));
        JsonNode salvo = salvar(api, login, id, semCampo, plano);
        assertThat(salvo.get("rascunho").get("exibicaoValores").asString()).isEqualTo("COMPLETO");

        // JSON gravado sem o campo (versão antiga) também lê COMPLETO.
        jdbc.update("update plano_dieta set rascunho = rascunho::jsonb - 'exibicaoValores' where id = ?::uuid", id);
        assertThat(api.get("/planos-dieta/" + id, login, 200).get("rascunho").get("exibicaoValores").asString())
                .isEqualTo("COMPLETO");

        // Valor desconhecido: o rascunho guarda e a publicação dá 422 PLANO_INVALIDO no campo, sem repetir o valor.
        String desconhecido = "SEM_TUDO";
        JsonNode comDesconhecido = salvar(api, login, id, dieta(null, "Item manual", desconhecido),
                api.get("/planos-dieta/" + id, login, 200));
        JsonNode erro = publicar(api, login, id, comDesconhecido, 422);
        assertThat(erro.get("codigo").asString()).isEqualTo("PLANO_INVALIDO");
        assertThat(erro.get("fieldErrors").valueStream().map(e -> e.get("field").asString()))
                .containsExactly("exibicaoValores");
        assertThat(erro.toString()).doesNotContain(desconhecido);
        assertThat(api.get("/planos-dieta/" + id, login, 200).get("plano").get("versaoPublicada").asInt()).isZero();

        // Nome em branco não vira o da biblioteca: continua "Item sem nome." (o app grava o nome da biblioteca ao restaurar).
        UUID alimento = alimento(api, login);
        JsonNode semNome = salvar(api, login, id, dieta(alimento, "", "COMPLETO"), api.get("/planos-dieta/" + id, login, 200));
        assertThat(publicar(api, login, id, semNome, 422).get("fieldErrors").valueStream().map(e -> e.get("field").asString()))
                .containsExactly("refeicoes[0].opcoes[0].itens[0].nome");
    }
}
