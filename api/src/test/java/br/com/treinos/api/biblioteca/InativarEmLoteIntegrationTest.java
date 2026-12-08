package br.com.treinos.api.biblioteca;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Tirar da biblioteca" em lote ({@code POST /exercicios|alimentos|ergogenicos/inativar-em-lote}): tudo ou nada, ids
 * repetidos contam uma vez, qualquer id inexistente, já inativo ou de outra consultoria recusa o lote inteiro com o
 * mesmo 404 genérico, e a permissão é a do DELETE de um item. Cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class InativarEmLoteIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    @Test
    void exerciciosInativaTodosComIdRepetidoEODeleteDepoisDa404() throws Exception {
        String a = exercicio(treinador, "Lote fictício A");
        String b = exercicio(treinador, "Lote fictício B");
        exercicio(treinador, "Lote fictício fica");

        api.post("/exercicios/inativar-em-lote", treinador, lote(a, b, a), 204);

        assertThat(nomesAtivos("/exercicios", treinador)).contains("Lote fictício fica")
                .doesNotContain("Lote fictício A", "Lote fictício B");
        api.delete("/exercicios/" + a, treinador, 404);
        // Repetir o lote: agora são inativos, então o lote inteiro é recusado.
        api.post("/exercicios/inativar-em-lote", treinador, lote(b), 404);
    }

    @Test
    void listaVaziaNulaOuAcimaDe200DaErroDeValidacaoNasTresRotas() throws Exception {
        List<String> muitos = IntStream.range(0, 201).mapToObj(i -> UUID.randomUUID().toString()).toList();
        for (String rota : List.of("/exercicios", "/alimentos", "/ergogenicos")) {
            JsonNode vazio = api.post(rota + "/inativar-em-lote", treinador, Map.of("ids", List.of()), 400);
            assertThat(vazio.path("codigo").asString()).as(rota).isEqualTo("DADOS_INVALIDOS");
            assertThat(vazio.path("fieldErrors").valueStream().map(f -> f.path("field").asString())).as(rota).contains("ids");
            JsonNode acima = api.post(rota + "/inativar-em-lote", treinador, Map.of("ids", muitos), 400);
            assertThat(acima.path("codigo").asString()).as(rota).isEqualTo("DADOS_INVALIDOS");
            assertThat(acima.path("fieldErrors").valueStream().map(f -> f.path("field").asString())).as(rota).contains("ids");
            api.post(rota + "/inativar-em-lote", treinador, new HashMap<>(), 400);
        }
    }

    @Test
    void idDeOutraConsultoriaRecusaOLoteInteiroSemDizerQualNemInativarNada() throws Exception {
        String bom1 = exercicio(treinador, "Lote fictício bom 1");
        String bom2 = exercicio(treinador, "Lote fictício bom 2");
        JsonNode outra = api.novoTreinador();
        String alheio = exercicio(outra, "Lote fictício alheio");

        JsonNode erro = api.post("/exercicios/inativar-em-lote", treinador, lote(bom1, alheio, bom2), 404);
        assertThat(erro.path("codigo").asString()).isEqualTo("NAO_ENCONTRADO");
        assertThat(erro.path("message").asString()).isEqualTo("Exercício não encontrado.");
        assertThat(erro.toString()).doesNotContain(alheio, bom1, bom2);

        assertThat(nomesAtivos("/exercicios", treinador)).contains("Lote fictício bom 1", "Lote fictício bom 2");
        assertThat(nomesAtivos("/exercicios", outra)).contains("Lote fictício alheio");
    }

    @Test
    void idInexistenteOuJaInativoNoMeioRecusaOLoteEOsBonsContinuamAtivos() throws Exception {
        String bom1 = exercicio(treinador, "Lote fictício atômico 1");
        String bom2 = exercicio(treinador, "Lote fictício atômico 2");
        String jaInativo = exercicio(treinador, "Lote fictício já inativo");
        api.delete("/exercicios/" + jaInativo, treinador, 204);

        api.post("/exercicios/inativar-em-lote", treinador, lote(bom1, UUID.randomUUID().toString(), bom2), 404);
        api.post("/exercicios/inativar-em-lote", treinador, lote(bom1, jaInativo, bom2), 404);

        assertThat(nomesAtivos("/exercicios", treinador)).contains("Lote fictício atômico 1", "Lote fictício atômico 2");
    }

    @Test
    void semBibliotecaAlterarDa403ENadaMuda() throws Exception {
        String ex = exercicio(treinador, "Lote fictício sem permissão");
        String al = api.post("/alimentos", treinador, alimento("Alimento fictício sem permissão"), 200).path("id").asString();
        soComPermissoes(treinador, "BIBLIOTECA_LER");

        api.post("/exercicios/inativar-em-lote", treinador, lote(ex), 403);
        api.post("/alimentos/inativar-em-lote", treinador, lote(al), 403);

        assertThat(nomesAtivos("/exercicios", treinador)).contains("Lote fictício sem permissão");
        assertThat(nomesAtivos("/alimentos", treinador)).contains("Alimento fictício sem permissão");
    }

    @Test
    void depoisDoLoteOExercicioDoCatalogoVoltaANaoEstarNaBiblioteca() throws Exception {
        String busca = "/catalogo/exercicios?busca=remada&limite=200";
        JsonNode alvo = api.get(busca, treinador, 200).get("itens").valueStream()
                .filter(e -> !e.get("naBiblioteca").asBoolean()).findFirst().orElseThrow();
        String catalogoId = alvo.get("id").asString();
        String nome = alvo.get("nome").asString();
        api.post("/exercicios/importar-catalogo", treinador, Map.of("ids", List.of(catalogoId)), 200);
        assertThat(naBiblioteca(busca, catalogoId)).isTrue();

        String bibliotecaId = api.get("/exercicios", treinador, 200).valueStream()
                .filter(e -> nome.equals(e.get("nome").asString())).findFirst().orElseThrow().get("id").asString();
        api.post("/exercicios/inativar-em-lote", treinador, lote(bibliotecaId), 204);

        assertThat(naBiblioteca(busca, catalogoId)).isFalse();
    }

    @Test
    void alimentosInativaQualquerTipoEIdDeOutraConsultoriaRecusaOLote() throws Exception {
        String a = api.post("/alimentos", treinador, alimento("Alimento fictício lote A"), 200).path("id").asString();
        String b = api.post("/alimentos", treinador, alimento("Alimento fictício lote B"), 200).path("id").asString();
        JsonNode suplemento = api.get("/alimentos?tipo=SUPLEMENTO", treinador, 200).get(0);
        String sup = suplemento.path("id").asString();
        JsonNode outra = api.novoTreinador();
        String alheio = api.post("/alimentos", outra, alimento("Alimento fictício alheio"), 200).path("id").asString();

        JsonNode erro = api.post("/alimentos/inativar-em-lote", treinador, lote(a, alheio, sup), 404);
        assertThat(erro.path("message").asString()).isEqualTo("Alimento não encontrado.");
        assertThat(nomesAtivos("/alimentos", treinador)).contains("Alimento fictício lote A");
        assertThat(nomesAtivos("/alimentos?tipo=SUPLEMENTO", treinador)).contains(suplemento.path("nome").asString());
        assertThat(nomesAtivos("/alimentos", outra)).contains("Alimento fictício alheio");

        api.post("/alimentos/inativar-em-lote", treinador, lote(a, b, sup, b), 204);
        assertThat(nomesAtivos("/alimentos", treinador)).doesNotContain("Alimento fictício lote A", "Alimento fictício lote B");
        assertThat(api.get("/alimentos?tipo=SUPLEMENTO", treinador, 200).valueStream().map(s -> s.path("id").asString()))
                .doesNotContain(sup);
        api.delete("/alimentos/" + a, treinador, 404);
    }

    @Test
    void ergogenicosInativaTodosComPermissaoPropriaEOutraConsultoriaRecusa() throws Exception {
        String a = ergogenico(treinador, "Item fictício lote A");
        String b = ergogenico(treinador, "Item fictício lote B");
        JsonNode outra = api.novoTreinador();
        String alheio = ergogenico(outra, "Item fictício alheio");

        JsonNode erro = api.post("/ergogenicos/inativar-em-lote", treinador, lote(a, alheio), 404);
        assertThat(erro.path("message").asString()).isEqualTo("Item não encontrado.");
        api.post("/ergogenicos/inativar-em-lote", treinador, lote(a, UUID.randomUUID().toString()), 404);
        assertThat(api.get("/ergogenicos", treinador, 200)).hasSize(2);
        assertThat(api.get("/ergogenicos", outra, 200)).hasSize(1);

        // BIBLIOTECA_ALTERAR não basta: a rota pede ERGOGENICO_ALTERAR.
        JsonNode semErgogenico = api.novoTreinador();
        String dele = ergogenico(semErgogenico, "Item fictício sem permissão");
        soComPermissoes(semErgogenico, "BIBLIOTECA_LER", "BIBLIOTECA_ALTERAR", "ERGOGENICO_LER");
        api.post("/ergogenicos/inativar-em-lote", semErgogenico, lote(dele), 403);
        assertThat(api.get("/ergogenicos", semErgogenico, 200)).hasSize(1);

        api.post("/ergogenicos/inativar-em-lote", treinador, lote(a, b, a), 204);
        assertThat(api.get("/ergogenicos", treinador, 200)).isEmpty();
        api.delete("/ergogenicos/" + b, treinador, 404);
    }

    private boolean naBiblioteca(String busca, String catalogoId) throws Exception {
        return api.get(busca, treinador, 200).get("itens").valueStream()
                .filter(e -> catalogoId.equals(e.get("id").asString())).findFirst().orElseThrow()
                .get("naBiblioteca").asBoolean();
    }

    private List<String> nomesAtivos(String caminho, JsonNode login) throws Exception {
        return api.get(caminho, login, 200).valueStream().map(e -> e.path("nome").asString()).toList();
    }

    private String exercicio(JsonNode login, String nome) throws Exception {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("nome", nome);
        m.put("modalidade", "LIVRE");
        return api.post("/exercicios", login, m, 200).path("id").asString();
    }

    private String ergogenico(JsonNode login, String nome) throws Exception {
        Map<String, Object> m = new HashMap<>();
        m.put("nome", nome);
        m.put("categoria", "Orais");
        return api.post("/ergogenicos", login, m, 200).path("id").asString();
    }

    private static Map<String, Object> alimento(String nome) {
        Map<String, Object> m = new HashMap<>();
        m.put("nome", nome);
        m.put("baseQuantidade", 100);
        m.put("baseUnidade", "g");
        m.put("proteina", 1);
        m.put("carboidrato", 2);
        m.put("gordura", 3);
        return m;
    }

    private static Map<String, Object> lote(String... ids) {
        return Map.of("ids", List.of(ids));
    }

    /** Perfil fictício só com as permissões dadas, como em {@code GruposMuscularesIntegrationTest}. */
    private void soComPermissoes(JsonNode login, String... codigos) {
        String usuario = login.path("usuario").path("id").asString();
        UUID consultoria = banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, usuario);
        UUID perfil = UUID.randomUUID();
        banco.update("insert into perfil(id, consultoria_id, nome) values (?, ?, ?)", perfil, consultoria, "Perfil fictício " + perfil);
        for (String codigo : codigos) {
            banco.update("insert into perfil_permissao(perfil_id, codigo) values (?, ?)", perfil, codigo);
        }
        banco.update("update usuario set perfil_id = ? where id = ?::uuid", perfil, usuario);
    }
}
