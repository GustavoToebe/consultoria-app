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
        return publicar(plano, confirmar, null, esperado);
    }

    private JsonNode publicar(String plano, boolean confirmar, String assinatura, int esperado) throws Exception {
        long versao = api.get("/planos-dieta/" + plano, treinador, 200).path("plano").path("versao").asLong();
        Map<String, Object> corpo = new java.util.HashMap<>(Map.of("versao", versao, "confirmarAvisos", confirmar));
        if (assinatura != null) {
            corpo.put("assinaturaDosAlertas", assinatura);
        }
        return api.post("/planos-dieta/" + plano + "/publicar", treinador, corpo, esperado);
    }

    /** Como a tela: lê o 422, guarda a assinatura dos alertas e confirma com ela. */
    private void publicarConfirmando(String plano) throws Exception {
        publicar(plano, true, assinaturaDe(publicar(plano, false, 422)), 200);
    }

    private static String assinaturaDe(JsonNode erro) {
        for (JsonNode campo : erro.path("fieldErrors")) {
            if (campo.path("field").asString().equals("assinaturaDosAlertas")) {
                return campo.path("message").asString();
            }
        }
        return null;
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
        JsonNode recusa = publicar(plano, false, 422);
        assertThat(recusa.toString()).contains("CONFIRMAR_AVISOS", "Refeição 1, item 1: ", "Refeição 1, item 1, substituto 1: ")
                .doesNotContain("Leite", "Peixes", "Queijo", "Tilápia");
        // Confirmar sem ter visto os alertas (sem assinatura ou com outra) não publica nem registra.
        publicar(plano, true, 422);
        publicar(plano, true, "0".repeat(64), 422);
        assertThat(mantidos()).isZero();

        publicar(plano, true, assinaturaDe(recusa), 200);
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
        assertThat(exportado.toString()).contains("\"mantidos\":[{", "\"nomeDoAlimento\":\"" + TILAPIA + "\"");
    }

    @Test
    void alertaNovoEntreOAvisoEAConfirmacaoPedeDeNovo() throws Exception {
        alergia("LEITE");
        String plano = planoCom(dieta(item(copiado(QUEIJO), QUEIJO), item(doCatalogo(TILAPIA), TILAPIA)));
        String vista = assinaturaDe(publicar(plano, false, 422));

        alergia("PEIXES");

        JsonNode recusa = publicar(plano, true, vista, 422);
        assertThat(assinaturaDe(recusa)).isNotNull().isNotEqualTo(vista);
        assertThat(mantidos()).isZero();
        publicar(plano, true, assinaturaDe(recusa), 200);
    }

    @Test
    void copiarAPastaIniciandoPedeEAceitaAMesmaAssinatura() throws Exception {
        alergia("LEITE");
        String hoje = java.time.LocalDate.now(br.com.treinos.api.web.Fuso.BRASILIA).toString();
        String fim = java.time.LocalDate.now(br.com.treinos.api.web.Fuso.BRASILIA).plusDays(30).toString();
        String pasta = api.post("/alunos/" + alunoId + "/pastas", treinador,
                Map.of("titulo", "Plano 1", "inicio", hoje, "fim", fim), 200).path("id").asString();
        JsonNode plano = api.post("/alunos/" + alunoId + "/planos-dieta", treinador, Map.of("titulo", "Dieta", "pastaId", pasta), 200);
        api.put("/planos-dieta/" + plano.path("plano").path("id").asString() + "/rascunho", treinador,
                ApiDeTeste.rascunho("Dieta", dieta(item(copiado(QUEIJO), QUEIJO)), plano.path("plano").path("versao").asLong()), 200);
        Map<String, Object> copia = new java.util.HashMap<>(
                Map.of("titulo", "Cópia", "inicio", hoje, "fim", fim, "iniciar", true, "confirmarAvisos", true));

        String vista = assinaturaDe(api.post("/pastas/" + pasta + "/replicar", treinador, copia, 422));
        assertThat(vista).isNotNull();
        copia.put("assinaturaDosAlertas", vista);
        api.post("/pastas/" + pasta + "/replicar", treinador, copia, 200);
        assertThat(mantidos()).isEqualTo(1);
    }

    @Test
    void alergiaAUmAlimentoOuGrupoAvisaNosDemaisEMarcaOItemEscritoAMao() throws Exception {
        api.post("/alunos/" + alunoId + "/cuidados", treinador, Map.of("tipo", "ALERGIA_ALIMENTAR",
                "catalogoAlimentoId", doCatalogo(QUEIJO)), 200);
        api.post("/alunos/" + alunoId + "/cuidados", treinador, Map.of("tipo", "INTOLERANCIA", "grupoDoAlimento", "Frutas"), 200);
        var manual = new ConteudoDieta.Item(UUID.randomUUID(), null, "Fruta da casa", BigDecimal.valueOf(100), "g", BigDecimal.TEN,
                BigDecimal.ONE, BigDecimal.ONE, BigDecimal.ONE, true,
                null, null, "Frutas", null, null);
        String plano = planoCom(dieta(manual));

        JsonNode alergenos = api.get("/alunos/" + alunoId + "/cuidados/alimentos", treinador, 200);
        assertThat(textos(alergenos.path("alergias"))).containsExactly("Frutas", QUEIJO);
        assertThat(alergenos.path("grupos").path(0).path("grupo").asString()).isEqualTo("Frutas");

        JsonNode recusa = publicar(plano, false, 422);
        assertThat(recusa.toString()).contains("Refeição 1, item 1: ").doesNotContain("Frutas", "Fruta da casa");
        publicar(plano, true, assinaturaDe(recusa), 200);
        assertThat(mantidos()).isEqualTo(1);
        publicar(plano, false, 200); // já mantido
    }

    @Test
    void suplementoDaBibliotecaComSimPedeConfirmacao() throws Exception {
        alergia("LEITE");
        var linha = banco.queryForMap("select id, nome, marca from alimento where consultoria_id = ? and tipo = 'SUPLEMENTO' "
                + "and nome = 'Whey Protein Concentrado - Killer Whey 900g'", consultoria);
        String naLinha = linha.get("marca") == null ? (String) linha.get("nome") : linha.get("nome") + " (" + linha.get("marca") + ")";
        var suplemento = new ConteudoDieta.Suplemento(UUID.randomUUID(), naLinha, null, null, null, null, null, (UUID) linha.get("id"));
        String plano = planoCom(new ConteudoDieta(null, null, null, dieta(item(null, "Arroz")).refeicoes(), List.of(), null, List.of(suplemento)));

        JsonNode recusa = publicar(plano, false, 422);
        assertThat(recusa.toString()).contains("Suplemento 1: ").doesNotContain("Killer", "Leite");
        publicar(plano, true, assinaturaDe(recusa), 200);
        assertThat(mantidos()).isEqualTo(1);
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

        // Fora dos planos de dieta do aluno nada vai; no modo restrito, nenhum nome.
        assertThat(api.get(rota, membro, 200).path("alimentos")).isEmpty();
        planoCom(dieta(item(queijo, QUEIJO)));

        JsonNode restrito = api.get(rota, membro, 200);
        assertThat(restrito.path("alimentos")).hasSize(1);
        assertThat(restrito.toString()).doesNotContain("\"nome\"", "Queijo", "Iogurte");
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
        publicarConfirmando(planoCom(dieta(item(copiado(QUEIJO), QUEIJO))));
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
