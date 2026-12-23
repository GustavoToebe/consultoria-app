package br.com.treinos.api.novidades;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Novidades do painel (V150): o estado é de cada usuário da equipe, sempre o da sessão. Ids fictícios; cada teste cria a
 * própria consultoria.
 */
@AutoConfigureMockMvc
class NovidadesIntegrationTest extends AbstractIntegrationTest {

    private static final String ESTADO = "/novidades/estado";
    private static final String VISTAS = "/novidades/vistas";
    private static final String NAO_VISTAS = "/novidades/nao-vistas";
    private static final String ADIAR = "/novidades/adiar";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void comecaVazioMarcaVistasDeFormaIdempotente() throws Exception {
        JsonNode inicio = api.get(ESTADO, admin, 200);
        assertThat(inicio.get("vistas")).isEmpty();
        assertThat(inicio.get("adiadoHoje").asBoolean()).isFalse();

        JsonNode depois = api.post(VISTAS, admin, Map.of("ids", List.of("planos-em-matriz", "agenda-2026-12", "agenda-2026-12")), 200);
        assertThat(vistas(depois)).containsExactly("agenda-2026-12", "planos-em-matriz");

        // De novo, com uma já vista e uma nova: não duplica.
        JsonNode outra = api.post(VISTAS, admin, Map.of("ids", List.of("planos-em-matriz", "tela-larga")), 200);
        assertThat(vistas(outra)).containsExactly("agenda-2026-12", "planos-em-matriz", "tela-larga");
        assertThat(jdbc.queryForObject("select count(*) from novidade_vista where usuario_id = ?", Integer.class, idDe(admin)))
                .isEqualTo(3);
        assertThat(vistas(api.get(ESTADO, admin, 200))).containsExactly("agenda-2026-12", "planos-em-matriz", "tela-larga");
    }

    @Test
    void marcarComoNaoVistaTiraSoAsDoProprioUsuario() throws Exception {
        JsonNode membro = membro();
        for (JsonNode quem : List.of(admin, membro)) {
            api.post(VISTAS, quem, Map.of("ids", List.of("planos-em-matriz", "tela-larga")), 200);
        }
        JsonNode depois = api.post(NAO_VISTAS, admin, Map.of("ids", List.of("tela-larga", "nunca-vista")), 200);
        assertThat(vistas(depois)).containsExactly("planos-em-matriz");
        api.post(NAO_VISTAS, admin, Map.of("ids", List.of("tela-larga")), 200);
        api.post(NAO_VISTAS, admin, Map.of("ids", List.of()), 200);
        assertThat(vistas(api.get(ESTADO, admin, 200))).containsExactly("planos-em-matriz");
        assertThat(vistas(api.get(ESTADO, membro, 200))).containsExactly("planos-em-matriz", "tela-larga");
        api.post(NAO_VISTAS, admin, Map.of("ids", List.of("../segredo")), 400);
        api.post(NAO_VISTAS, null, Map.of("ids", List.of("tela-larga")), 401);
    }

    @Test
    void idsInvalidosDao400SemRepetirOValorENaoGravamNada() throws Exception {
        for (String invalido : List.of("Maiuscula-x", "q9", "-comeca-com-traco", "tem espaco", "../segredo", "x".repeat(81))) {
            String corpo = api.post(VISTAS, admin, Map.of("ids", List.of("valida-1", invalido)), 400).toString();
            assertThat(corpo).doesNotContain(invalido);
        }
        List<String> muitos = new ArrayList<>();
        IntStream.range(0, 201).forEach(i -> muitos.add("novidade-" + i));
        api.post(VISTAS, admin, Map.of("ids", muitos), 400);
        api.post(VISTAS, admin, Map.of(), 400);
        assertThat(api.get(ESTADO, admin, 200).get("vistas")).isEmpty();
    }

    @Test
    void usuarioAOuConsultoriaANaoAfetamOutros() throws Exception {
        JsonNode membro = membro();
        JsonNode outraConsultoria = api.novoTreinador();

        api.post(VISTAS, admin, Map.of("ids", List.of("so-do-admin")), 200);
        api.post(ADIAR, admin, null, 200);

        for (JsonNode outro : List.of(membro, outraConsultoria)) {
            JsonNode estado = api.get(ESTADO, outro, 200);
            assertThat(estado.get("vistas")).isEmpty();
            assertThat(estado.get("adiadoHoje").asBoolean()).isFalse();
        }

        // O mesmo id visto por outro não mexe no do admin.
        api.post(VISTAS, outraConsultoria, Map.of("ids", List.of("so-do-admin", "da-outra")), 200);
        assertThat(vistas(api.get(ESTADO, admin, 200))).containsExactly("so-do-admin");
        assertThat(vistas(api.get(ESTADO, membro, 200))).isEmpty();
    }

    @Test
    void adiarValeHojeEVoltaNoDiaSeguinte() throws Exception {
        JsonNode adiado = api.post(ADIAR, admin, null, 200);
        assertThat(adiado.get("adiadoHoje").asBoolean()).isTrue();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        assertThat(jdbc.queryForObject("select novidades_adiadas_ate from usuario where id = ?", LocalDate.class, idDe(admin)))
                .isEqualTo(hoje.plusDays(1));
        assertThat(api.get(ESTADO, admin, 200).get("adiadoHoje").asBoolean()).isTrue();

        // "Chegou o dia seguinte": a data guardada passou a ser hoje.
        jdbc.update("update usuario set novidades_adiadas_ate = ? where id = ?", hoje, idDe(admin));
        assertThat(api.get(ESTADO, admin, 200).get("adiadoHoje").asBoolean()).isFalse();
    }

    @Test
    void semLoginDa401EAlunoDa403() throws Exception {
        api.get(ESTADO, null, 401);
        api.post(VISTAS, null, Map.of("ids", List.of("qualquer-uma")), 401);
        api.post(ADIAR, null, null, 401);

        UUID alunoId = api.criarAluno(admin, "Aluno Fictício Novidades " + UUID.randomUUID());
        JsonNode aluno = api.convidarEEntrar(admin, alunoId);
        api.get(ESTADO, aluno, 403);
        api.post(VISTAS, aluno, Map.of("ids", List.of("qualquer-uma")), 403);
        api.post(NAO_VISTAS, aluno, Map.of("ids", List.of("qualquer-uma")), 403);
        api.post(ADIAR, aluno, null, 403);
    }

    // ---- apoio ----

    private static List<String> vistas(JsonNode estado) {
        List<String> ids = new ArrayList<>();
        estado.get("vistas").forEach(n -> ids.add(n.asString()));
        return ids;
    }

    private static UUID idDe(JsonNode quem) {
        return UUID.fromString(quem.path("usuario").path("id").asString());
    }

    /** Membro da mesma consultoria do admin, com um perfil mínimo (as novidades não pedem permissão). */
    private JsonNode membro() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", Set.of("ALUNO_LER")), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
