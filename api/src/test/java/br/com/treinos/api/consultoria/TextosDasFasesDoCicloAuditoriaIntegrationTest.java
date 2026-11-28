package br.com.treinos.api.consultoria;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Alterar o texto de uma fase do ciclo entra na Auditoria: um evento por fase, resumo fixo, nunca o texto. Só dados fictícios. */
@AutoConfigureMockMvc
class TextosDasFasesDoCicloAuditoriaIntegrationTest extends AbstractIntegrationTest {

    private static final String ACAO = "TEXTO_DA_FASE_DO_CICLO_ALTERADO";
    private static final String TEXTO_A = "Texto ficticio da fase A";
    private static final String TEXTO_B = "Texto ficticio da fase B";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        consultoria = banco.queryForObject("select consultoria_id from usuario where email = ?", UUID.class,
                treinador.get("usuario").get("email").asString());
    }

    private JsonNode salvar(JsonNode quem, Map<String, String> fases, int status) throws Exception {
        JsonNode atual = api.get("/consultoria", treinador, 200);
        Map<String, Object> corpo = new LinkedHashMap<>(Map.of("nome", "SARAIVA TEAM", "corPrimaria", "#C62828",
                "fonteTitulo", "PADRAO", "temaPadrao", "CLARO", "versao", atual.get("versao").asLong()));
        corpo.put("textosFasesCiclo", fases);
        return api.put("/consultoria/marca", quem, corpo, status);
    }

    private List<Map<String, Object>> eventos() {
        return banco.queryForList("select usuario_id, resumo, criado_em from auditoria where acao = ? and consultoria_id = ?"
                + " order by resumo", ACAO, consultoria);
    }

    @Test
    void duasFasesAlteradasGeramDoisEventosSemOTexto() throws Exception {
        salvar(treinador, Map.of("menstrual", TEXTO_A, "lutea", TEXTO_B), 200);

        var eventos = eventos();
        assertThat(eventos).extracting(e -> e.get("resumo")).containsExactly(
                "Alterou o texto da fase lútea do ciclo.", "Alterou o texto da fase menstrual do ciclo.");
        UUID autor = banco.queryForObject("select id from usuario where email = ?", UUID.class,
                treinador.get("usuario").get("email").asString());
        assertThat(eventos).allSatisfy(e -> {
            assertThat(e.get("usuario_id")).isEqualTo(autor);
            assertThat(e.get("criado_em")).isNotNull();
        });
        // Nada de texto em nenhuma coluna de texto do evento.
        assertThat(banco.queryForList("select cast(a as text) from auditoria a where acao = ? and consultoria_id = ?",
                String.class, ACAO, consultoria)).noneMatch(l -> l.contains("ficticio"));
    }

    @Test
    void salvarSemMudancaNaoGeraEventoEMudarUmaFaltaGeraSoDela() throws Exception {
        salvar(treinador, Map.of("menstrual", TEXTO_A, "folicular", TEXTO_B), 200);
        assertThat(eventos()).hasSize(2);

        salvar(treinador, Map.of("menstrual", TEXTO_A, "folicular", "  " + TEXTO_B + "  "), 200); // só espaços nas pontas: mesmo texto
        assertThat(eventos()).hasSize(2);

        salvar(treinador, Map.of("menstrual", TEXTO_A, "folicular", TEXTO_B, "ovulatoria", TEXTO_A), 200);
        assertThat(eventos()).extracting(e -> e.get("resumo")).contains("Alterou o texto da fase ovulatória do ciclo.").hasSize(3);
    }

    @Test
    void limparUmTextoContaComoAlteracao() throws Exception {
        salvar(treinador, Map.of("menstrual", TEXTO_A, "folicular", TEXTO_B), 200);
        salvar(treinador, Map.of("menstrual", TEXTO_A, "folicular", "   "), 200);

        assertThat(eventos()).extracting(e -> e.get("resumo")).filteredOn("Alterou o texto da fase folicular do ciclo."::equals)
                .hasSize(2);
        assertThat(eventos()).hasSize(3);
    }

    @Test
    void semMarcaAlterarContinuaRecusadoESemEvento() throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(),
                "permissoes", CatalogoPermissoes.comDependencias(Set.of("ALUNO_LER"))), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode sem = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        salvar(sem, Map.of("menstrual", TEXTO_A), 403);

        assertThat(eventos()).isEmpty();
    }
}
