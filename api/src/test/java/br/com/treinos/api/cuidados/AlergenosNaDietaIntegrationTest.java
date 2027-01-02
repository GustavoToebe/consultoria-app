package br.com.treinos.api.cuidados;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.dieta.ConteudoDieta;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Alérgenos na dieta: aviso, confirmação na publicação, o que vai ao aluno e ao treinador. Só dados fictícios. */
@AutoConfigureMockMvc
class AlergenosNaDietaIntegrationTest extends AbstractIntegrationTest {

    private static final String QUEIJO = "Queijo, minas, frescal";
    private static final String TILAPIA = "Tilápia";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Alérgenos");
        consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
    }

    private UUID doCatalogo(String nome) {
        return banco.queryForObject("select id from catalogo_alimento where nome = ? limit 1", UUID.class, nome);
    }

    private UUID copiado(String nome) throws Exception {
        api.post("/alimentos/importar-catalogo", treinador, Map.of("ids", List.of(doCatalogo(nome))), 200);
        return banco.queryForObject("select id from alimento where consultoria_id = ? and nome = ? and ativo limit 1", UUID.class,
                consultoria, nome);
    }

    private JsonNode alergia(String codigo) throws Exception {
        return api.post("/alunos/" + alunoId + "/cuidados", treinador, Map.of("tipo", "ALERGIA_ALIMENTAR", "codigo", codigo), 200);
    }

    private static ConteudoDieta.Item item(UUID alimento, String nome, ConteudoDieta.Substituto... trocas) {
        return new ConteudoDieta.Item(UUID.randomUUID(), alimento, nome, BigDecimal.valueOf(100), "g", BigDecimal.TEN, BigDecimal.ONE,
                BigDecimal.ONE, BigDecimal.ONE, false, null, null, null, null, null, null, null, List.of(trocas), null);
    }

    private static ConteudoDieta dieta(ConteudoDieta.Item... itens) {
        var refeicao = new ConteudoDieta.Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new ConteudoDieta.Opcao(UUID.randomUUID(), "A", List.of(itens))));
        return new ConteudoDieta(null, null, null, List.of(refeicao), List.of(), null, List.of());
    }

    private String planoCom(ConteudoDieta conteudo) throws Exception {
        JsonNode plano = api.post("/alunos/" + alunoId + "/planos-dieta", treinador, Map.of("titulo", "Dieta"), 200);
        String id = plano.path("plano").path("id").asString();
        api.put("/planos-dieta/" + id + "/rascunho", treinador,
                ApiDeTeste.rascunho("Dieta", conteudo, plano.path("plano").path("versao").asLong()), 200);
        return id;
    }

    private JsonNode publicar(String plano, boolean confirmar, int esperado) throws Exception {
        long versao = api.get("/planos-dieta/" + plano, treinador, 200).path("plano").path("versao").asLong();
        return api.post("/planos-dieta/" + plano + "/publicar", treinador,
                Map.of("versao", versao, "confirmarAvisos", confirmar), esperado);
    }

    private int mantidos() {
        return banco.queryForObject("select count(*) from cuidado_dispensa where consultoria_id = ?", Integer.class, consultoria);
    }

    private static JsonNode achado(JsonNode alergenos, UUID alimento) {
        for (JsonNode a : alergenos.path("alimentos")) {
            if (a.path("alimentoId").asString().equals(alimento.toString())) {
                return a;
            }
        }
        return null;
    }

    private static List<String> textos(JsonNode lista) {
        List<String> saida = new ArrayList<>();
        lista.forEach(x -> saida.add(x.asString()));
        return saida;
    }

    @Test
    void publicarPedeConfirmacaoRegistraEOAlunoRecebeOAviso() throws Exception {
        JsonNode aluno = api.convidarEEntrar(treinador, alunoId);
        api.aceitarTermos(aluno);
        JsonNode leite = alergia("LEITE");
        alergia("PEIXES");
        UUID queijo = copiado(QUEIJO);
        UUID tilapia = doCatalogo(TILAPIA); // direto do catálogo, sem cópia
        UUID daCasa = UUID.fromString(api.post("/alimentos", treinador, Map.of("nome", "Pão, trigo, francês", "baseQuantidade", 100,
                "baseUnidade", "g", "kcal", 10), 200).path("id").asString());
        var troca = new ConteudoDieta.Substituto(tilapia, TILAPIA, BigDecimal.valueOf(100), "g", null, null, null, null);
        String plano = planoCom(dieta(item(queijo, QUEIJO, troca), item(daCasa, "Pão, trigo, francês")));

        JsonNode avisos = api.post("/planos-dieta/" + plano + "/validar", treinador, null, 200).path("avisos");
        assertThat(avisos).extracting(a -> a.path("caminho").asString())
                .contains("refeicoes[0].opcoes[0].itens[0]", "refeicoes[0].opcoes[0].itens[0].substitutos[0]")
                .doesNotContain("refeicoes[0].opcoes[0].itens[1]");
        // Dado de saúde: a mensagem de erro não diz o alérgeno nem o alimento.
        assertThat(publicar(plano, false, 422).toString()).contains("CONFIRMAR_AVISOS").doesNotContain("Leite", "Peixes", "Queijo", "Tilápia");
        assertThat(mantidos()).isZero();

        publicar(plano, true, 200);
        assertThat(mantidos()).isEqualTo(3); // queijo (leite) e tilápia (leite e peixes)

        JsonNode resposta = api.get("/aluno/dieta", aluno, 200);
        JsonNode alergenos = resposta.path("alergenos");
        assertThat(resposta.path("dieta").path("conteudo").path("refeicoes")).hasSize(1); // nada é trocado
        assertThat(alergenos.path("restrito").asBoolean()).isFalse();
        assertThat(textos(alergenos.path("alergias"))).containsExactly("Peixes", "Leite");
        assertThat(textos(achado(alergenos, queijo).path("contem"))).containsExactly("Leite");
        assertThat(textos(achado(alergenos, tilapia).path("contem"))).containsExactlyInAnyOrder("Leite", "Peixes");
        assertThat(achado(alergenos, daCasa)).isNull(); // criado pelo treinador: não conferido, mesmo com nome do catálogo

        // Publicar de novo não pergunta o que já foi mantido; mudando o cuidado, volta a perguntar.
        publicar(plano, false, 200);
        api.put("/alunos/" + alunoId + "/cuidados/" + leite.path("id").asString(), treinador, Map.of("tipo", "ALERGIA_ALIMENTAR",
                "codigo", "LEITE", "nivel", "COM_CUIDADO", "versao", leite.path("versao").asLong()), 200);
        publicar(plano, false, 422);

        JsonNode exportado = api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).path("cuidadosDeSaude");
        assertThat(exportado.toString()).contains("\"mantidos\":[{");
    }

    @Test
    void copiaRenomeadaNaoEConferidaESemCuidadoNadaMuda() throws Exception {
        UUID queijo = copiado(QUEIJO);
        String plano = planoCom(dieta(item(queijo, "Queijo vegetal")));
        assertThat(api.get("/alunos/" + alunoId + "/cuidados/alimentos", treinador, 200).path("alimentos")).isEmpty();

        alergia("LEITE");
        publicar(plano, false, 200); // renomeado no plano: não há "contém" para confirmar
        assertThat(mantidos()).isZero();
    }

    @Test
    void quemNaoVeSaudeRecebeSoARestricaoEOutraConsultoria404() throws Exception {
        alergia("LEITE");
        UUID queijo = copiado(QUEIJO);
        JsonNode perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil alergenos " + UUID.randomUUID(),
                "soAlunosProprios", false, "permissoes", Set.of("ALUNO_LER", "DIETA_LER")), 200);
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro fictício", "email",
                ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        String rota = "/alunos/" + alunoId + "/cuidados/alimentos";

        JsonNode completo = api.get(rota, treinador, 200);
        assertThat(textos(achado(completo, queijo).path("contem"))).containsExactly("Leite");

        JsonNode restrito = api.get(rota, membro, 200);
        assertThat(restrito.path("restrito").asBoolean()).isTrue();
        assertThat(restrito.path("alergias")).isEmpty();
        assertThat(achado(restrito, queijo).path("contem")).isEmpty();
        assertThat(restrito.toString()).doesNotContain("Leite\"");

        api.get(rota, api.novoTreinador(), 404);
    }

    /** Nome que mudou no catálogo ficaria calado: todo nome da classificação tem de existir. */
    @Test
    void todoNomeDaClassificacaoExisteNoCatalogoOuNaBibliotecaPadrao() throws IOException {
        Set<String> nomes = new HashSet<>();
        banco.queryForList("select nome from catalogo_alimento", String.class).forEach(n -> nomes.add(CruzamentoDeAlergenos.chave(n)));
        banco.queryForList("select nome from alimento where consultoria_id = ?", String.class, consultoria)
                .forEach(n -> nomes.add(CruzamentoDeAlergenos.chave(n)));
        JsonNode arquivo = json.readTree(new ClassPathResource("alergenos/classificacao.json").getContentAsString(StandardCharsets.UTF_8));
        assertThat(arquivo.path("origem").asString()).isEqualTo("Revisão por IA, sem nutricionista");
        assertThat(arquivo.path("alimentos").propertyNames().stream().filter(n -> !nomes.contains(CruzamentoDeAlergenos.chave(n))).toList())
                .isEmpty();
    }

    @Test
    void consultaDeImpactoRodaEContaSemIdentificarNinguem() throws Exception {
        alergia("LEITE");
        publicar(planoCom(dieta(item(copiado(QUEIJO), QUEIJO))), true, 200);
        String sql = Files.readString(Path.of("../scripts/manutencao/impacto-alergenos.sql"), StandardCharsets.UTF_8);
        String consulta = sql.substring(sql.indexOf("WITH classificacao"), sql.indexOf("COMMIT;"));

        var linhas = banco.queryForList(consulta);

        assertThat(linhas).allSatisfy(l -> assertThat(l.keySet()).containsExactly("medida", "alunos"));
        assertThat(linhas).anySatisfy(l -> {
            assertThat(l.get("medida")).isEqualTo("receberiam \"Contém\": LEITE");
            assertThat(((Number) l.get("alunos")).intValue()).isPositive();
        });
    }
}
