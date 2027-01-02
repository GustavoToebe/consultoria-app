package br.com.treinos.api.ciclo;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Roteiro de teste com consultoria fictícia" de {@code docs/planos/ciclo-refeito.md}, os 10 passos em ordem pela API. Os textos de tela
 * ficam nos e2e {@code ciclo*}. Um passo depende do anterior. Dados inventados.
 */
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class CicloRoteiroIntegrationTest extends AbstractIntegrationTest {

    private static final String NOTA = "sentinela-do-roteiro";
    private static final String FECHADO = "{\"situacao\":\"NAO_COMPARTILHA\"}";
    /** Menstruações de 5 dias com início há tantos dias: ciclos de 28, 30 e 28. */
    private static final int[] INICIOS = {104, 76, 46, 18};

    @DynamicPropertySource
    static void cicloLigado(DynamicPropertyRegistry registry) {
        registry.add("treinos.ciclo.habilitado", () -> "true");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID ana;
    private UUID bia;
    private JsonNode loginDaAna;
    private JsonNode semSensivel;
    private JsonNode travado;
    private JsonNode fichaAntes;
    private JsonNode exportacaoAntes;

    @Test
    @Order(1)
    void passo1ConsultoriaEDuasAlunas() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        JsonNode marca = api.get("/consultoria", treinador, 200);
        api.put("/consultoria/marca", treinador, Map.of("nome", "Consultoria Teste Aurora",
                "corPrimaria", marca.path("corPrimaria").asString(), "fonteTitulo", marca.path("fonteTitulo").asString(),
                "temaPadrao", marca.path("temaPadrao").asString(), "versao", marca.path("versao").asLong()), 200);
        ana = api.criarAluno(treinador, "Ana Fictícia");
        bia = api.criarAluno(treinador, "Bia Fictícia");
        loginDaAna = api.convidarEEntrar(treinador, ana);
        api.convidarEEntrar(treinador, bia);
        editar(ana, Map.of("sexo", "FEMININO"));
        editar(bia, Map.of("sexo", "FEMININO"));

        assertThat(api.get("/consultoria", treinador, 200).path("nome").asString()).isEqualTo("Consultoria Teste Aurora");
        for (UUID aluna : List.of(ana, bia)) {
            JsonNode ficha = api.get("/alunos/" + aluna, treinador, 200);
            assertThat(ficha.path("sexo").asString()).isEqualTo("FEMININO");
            assertThat(ficha.path("temAcesso").asBoolean()).isTrue();
        }
    }

    @Test
    @Order(2)
    void passo2DoisMembros() throws Exception {
        semSensivel = membro("Recepção", false, List.of("ALUNO_LER"));
        travado = membro("Professor", true, List.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR"));
        editar(bia, Map.of("responsavelId", travado.path("usuario").path("id").asString()));

        assertThat(api.get("/alunos/" + bia, treinador, 200).path("responsavelId").asString())
                .isEqualTo(travado.path("usuario").path("id").asString());
    }

    @Test
    @Order(3)
    void passo3AnaLigaComNadaERegistra() throws Exception {
        // Retrato de antes de ligar: os passos 4 e 8 comparam com ele.
        fichaAntes = api.get("/alunos/" + ana, treinador, 200);
        exportacaoAntes = exportacaoDaEquipe();

        api.post("/aluno/ciclo/ativar", loginDaAna, ApiDeTeste.ligarOCiclo("NADA"), 200);
        for (int ha : INICIOS) {
            api.post("/aluno/ciclo/registros", loginDaAna, Map.of("id", UUID.randomUUID(), "inicio", hoje.minusDays(ha).toString(),
                    "fim", hoje.minusDays(ha - 4).toString()), 200);
        }
        for (int ha : new int[] {103, 75, 45}) {
            api.put("/aluno/ciclo/dias", loginDaAna, Map.of("data", hoje.minusDays(ha).toString(), "id", UUID.randomUUID(),
                    "colica", "FORTE", "sintomas", List.of("INCHACO"), "observacao", NOTA), 200);
        }

        // O Resumo (3 ciclos, 29 dias, de 28 a 30) é calculado no app; aqui, o que ele recebe para calcular.
        JsonNode dela = api.get("/aluno/ciclo", loginDaAna, 200);
        assertThat(dela.path("compartilhamento").asString()).isEqualTo("NADA");
        List<LocalDate> inicios = new ArrayList<>();
        dela.path("registros").forEach(r -> {
            LocalDate inicio = LocalDate.parse(r.path("inicio").asString());
            assertThat(LocalDate.parse(r.path("fim").asString())).isEqualTo(inicio.plusDays(4));
            inicios.addFirst(inicio);
        });
        assertThat(inicios).hasSize(4);
        assertThat(List.of(ChronoUnit.DAYS.between(inicios.get(0), inicios.get(1)), ChronoUnit.DAYS.between(inicios.get(1), inicios.get(2)),
                ChronoUnit.DAYS.between(inicios.get(2), inicios.get(3)))).containsExactly(28L, 30L, 28L);
        assertThat(dela.path("dias")).hasSize(3);
    }

    @Test
    @Order(4)
    void passo4TreinadorNaoVeNada() throws Exception {
        assertThat(daEquipe(ana).toString()).isEqualTo(FECHADO);
        assertThat(daEquipe(bia)).isEqualTo(daEquipe(ana));
        assertThat(api.get("/alunos/" + ana, treinador, 200)).isEqualTo(fichaAntes);
        assertThat(api.get("/alunos/" + ana + "/pastas", treinador, 200).toString()).doesNotContainIgnoringCase("ciclo");
        JsonNode exportacao = exportacaoDaEquipe();
        assertThat(exportacao).isEqualTo(exportacaoAntes);
        assertThat(exportacao.path("cicloMenstrual").toString()).isEqualTo(FECHADO);
        assertThat(exportacao.toString()).doesNotContain(segredos());
        auditoriaSemCiclo();
    }

    @Test
    @Order(5)
    void passo5SoOMomentoEAFase() throws Exception {
        nivel("MOMENTO_E_FASE");

        JsonNode lido = daEquipe(ana);
        assertThat(lido.propertyNames()).containsExactlyInAnyOrder("situacao", "momento", "duracaoHabitual", "mostrarFases", "registros");
        assertThat(lido.path("registros")).hasSize(4);
        lido.path("registros").forEach(r -> assertThat(r.propertyNames()).containsExactlyInAnyOrder("inicio", "fim"));
        assertThat(lido.toString()).doesNotContain(NOTA, "INCHACO", "FORTE");
        JsonNode exportacao = exportacaoDaEquipe();
        assertThat(exportacao.path("cicloMenstrual")).isEqualTo(lido);
        assertThat(exportacao.toString()).doesNotContain(NOTA, "INCHACO", "FORTE");
    }

    @Test
    @Order(6)
    void passo6TudoSemADataDaEscolha() throws Exception {
        nivel("TUDO");

        JsonNode dela = api.get("/aluno/ciclo", loginDaAna, 200);
        assertThat(LocalDate.ofInstant(Instant.parse(dela.path("compartilhamentoEm").asString()), Fuso.BRASILIA))
                .isEqualTo(LocalDate.now(Fuso.BRASILIA));
        // O Resumo é a mesma conta do app sobre as mesmas entradas: iguais as entradas, igual o Resumo.
        JsonNode lido = daEquipe(ana);
        for (String campo : List.of("registros", "dias", "momentos", "mostrarFases")) {
            assertThat(lido.path(campo)).as(campo).isEqualTo(dela.path(campo));
        }
        assertThat(lido.path("duracaoHabitual").asInt(0)).isEqualTo(dela.path("duracaoHabitual").asInt(0));
        assertThat(lido.path("registros")).hasSize(4);
        assertThat(lido.path("dias")).hasSize(3);
        JsonNode exportacao = exportacaoDaEquipe();
        assertThat(exportacao.path("cicloMenstrual")).isEqualTo(lido);
        assertThat(lido.toString() + api.get("/alunos/" + ana, treinador, 200) + exportacao).doesNotContain("compartilhamento");
    }

    @Test
    @Order(7)
    void passo7MembrosSemAcesso() throws Exception {
        JsonNode ficha = api.get("/alunos/" + ana, semSensivel, 200);
        assertThat(ficha.toString()).doesNotContainIgnoringCase("ciclo").doesNotContain(segredos());
        assertThat(api.get("/alunos/" + ana + "/ciclo", semSensivel, 403).toString()).doesNotContain(segredos());

        // Controle: a trava deixa a Bia passar, então o 404 da Ana é da trava.
        api.get("/alunos/" + bia, travado, 200);
        api.get("/alunos/" + bia + "/ciclo", travado, 200);
        for (String rota : List.of("", "/ciclo", "/exportacao")) {
            assertThat(api.get("/alunos/" + ana + rota, travado, 404).toString()).as(rota).doesNotContain(segredos());
        }
    }

    @Test
    @Order(8)
    void passo8VoltaParaNada() throws Exception {
        nivel("NADA");

        assertThat(daEquipe(ana).toString()).isEqualTo(FECHADO);
        assertThat(api.get("/alunos/" + ana, treinador, 200)).isEqualTo(fichaAntes);
        JsonNode exportacao = exportacaoDaEquipe();
        assertThat(exportacao).isEqualTo(exportacaoAntes);
        auditoriaSemCiclo();
        // Para ela os registros continuam.
        assertThat(api.get("/aluno/ciclo", loginDaAna, 200).path("registros")).hasSize(4);
    }

    @Test
    @Order(9)
    void passo9DesligaSemApagar() throws Exception {
        nivel("TUDO");
        api.post("/aluno/ciclo/desativar", loginDaAna, Map.of(), 200);

        assertThat(daEquipe(ana).toString()).isEqualTo(FECHADO);
        assertThat(api.get("/alunos/" + ana, treinador, 200)).isEqualTo(fichaAntes);
        assertThat(exportacaoDaEquipe()).isEqualTo(exportacaoAntes);
        auditoriaSemCiclo();
        // O arquivo que ela mesma baixa continua completo.
        JsonNode arquivo = api.get("/aluno/ciclo/exportacao", loginDaAna, 200);
        assertThat(arquivo.path("registros")).hasSize(4);
        assertThat(arquivo.path("dias")).hasSize(3);
        assertThat(arquivo.path("momentos")).hasSize(1);
        assertThat(arquivo.toString()).contains(NOTA);
    }

    @Test
    @Order(10)
    void passo10ApagaTudo() throws Exception {
        api.delete("/aluno/ciclo", loginDaAna, 204);

        JsonNode dela = api.get("/aluno/ciclo", loginDaAna, 200);
        assertThat(dela.path("ativo").asBoolean()).isFalse();
        assertThat(dela.path("compartilhamento").asString()).isEqualTo("NADA");
        assertThat(dela.has("consentimentoVersao")).isFalse();
        assertThat(dela.has("compartilhamentoEm")).isFalse();
        JsonNode arquivo = api.get("/aluno/ciclo/exportacao", loginDaAna, 200);
        for (JsonNode lido : List.of(dela, arquivo)) {
            for (String lista : List.of("registros", "dias", "momentos")) {
                assertThat(lido.path(lista).isArray()).as(lista).isTrue();
                assertThat(lido.path(lista)).as(lista).isEmpty();
            }
            assertThat(lido.toString()).doesNotContain(segredos());
        }

        assertThat(daEquipe(ana).toString()).isEqualTo(FECHADO);
        assertThat(api.get("/alunos/" + ana, treinador, 200)).isEqualTo(fichaAntes);
        assertThat(exportacaoDaEquipe()).isEqualTo(exportacaoAntes);
        auditoriaSemCiclo();

        for (String tabela : List.of("ciclo_registro", "ciclo_dia", "ciclo_momento")) {
            assertThat(banco.queryForObject("select count(*) from " + tabela + " where aluno_id = ?", Integer.class, ana)).as(tabela).isZero();
        }
        assertThat(banco.queryForMap("select ciclo_ativado_em, ciclo_consentimento_versao, ciclo_consentimento_em, ciclo_compartilhamento, "
                + "ciclo_compartilhamento_em, ciclo_duracao_habitual from aluno where id = ?", ana).values()).containsOnlyNulls();
        // Ficam, de propósito e fora da vista da equipe, o convite dispensado e os três eventos sem conteúdo.
        assertThat(banco.queryForList("select acao from auditoria where entidade_id = ?::uuid and acao like 'CICLO_%'", String.class, ana))
                .containsExactlyInAnyOrder("CICLO_ACOMPANHAMENTO_ATIVADO", "CICLO_ACOMPANHAMENTO_DESATIVADO", "CICLO_REGISTROS_APAGADOS");
        assertThat(banco.queryForObject("select string_agg(resumo, ' ') from auditoria where entidade_id = ?::uuid and acao like 'CICLO_%'",
                String.class, ana)).doesNotContain(segredos());
    }

    // ---- apoio ----

    /** O que nunca pode aparecer para quem não tem acesso: a observação, o sintoma, a cólica e as datas das menstruações. */
    private String[] segredos() {
        List<String> segredos = new ArrayList<>(List.of(NOTA, "INCHACO", "FORTE"));
        for (int ha : INICIOS) {
            segredos.add(hoje.minusDays(ha).toString());
        }
        return segredos.toArray(String[]::new);
    }

    private void auditoriaSemCiclo() throws Exception {
        int lidos = 0;
        int numero = 0;
        JsonNode pagina;
        do {
            pagina = api.get("/auditoria?pagina=" + numero++, treinador, 200);
            assertThat(pagina.toString()).doesNotContainIgnoringCase("ciclo").doesNotContain(segredos());
            lidos += pagina.path("itens").size();
        } while (lidos < pagina.path("total").asInt() && !pagina.path("itens").isEmpty());
        assertThat(lidos).isPositive().isEqualTo(pagina.path("total").asInt());
    }

    /** O arquivo de "Exportar dados", sem a hora em que foi gerado. */
    private JsonNode exportacaoDaEquipe() throws Exception {
        ObjectNode arquivo = (ObjectNode) api.get("/alunos/" + ana + "/exportacao", treinador, 200);
        assertThat(arquivo.remove("geradoEm")).isNotNull();
        return arquivo;
    }

    private JsonNode daEquipe(UUID aluna) throws Exception {
        return api.get("/alunos/" + aluna + "/ciclo", treinador, 200);
    }

    private void nivel(String nivel) throws Exception {
        api.put("/aluno/ciclo/compartilhamento", loginDaAna, Map.of("compartilhamento", nivel), 200);
    }

    /** Um PUT da ficha só com o que muda, sobre a versão atual. */
    private void editar(UUID aluna, Map<String, Object> mudanca) throws Exception {
        JsonNode ficha = api.get("/alunos/" + aluna, treinador, 200);
        ObjectNode corpo = json.valueToTree(mudanca);
        corpo.put("nome", ficha.path("nome").asString()).put("versao", ficha.path("versao").asLong());
        api.put("/alunos/" + aluna, treinador, corpo, 200);
    }

    private JsonNode membro(String nome, boolean soAlunosProprios, List<String> permissoes) throws Exception {
        JsonNode perfil = api.post("/perfis", treinador,
                Map.of("nome", "Perfil " + nome, "soAlunosProprios", soAlunosProprios, "permissoes", permissoes), 200);
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", nome + " Fictícia",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
