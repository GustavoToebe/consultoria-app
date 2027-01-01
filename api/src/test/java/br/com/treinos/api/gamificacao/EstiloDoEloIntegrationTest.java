package br.com.treinos.api.gamificacao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.gamificacao.regras.Temporada;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;

/** O estilo do elo: o aluno escolhe, a consultoria libera e o servidor confere. Só dados fictícios. */
@AutoConfigureMockMvc
class EstiloDoEloIntegrationTest extends AbstractIntegrationTest {

    private static final List<String> TODOS = List.of("LAPIDADO", "ANILHAS", "HALTER", "KETTLEBELL", "CINTURAO");

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @MockitoSpyBean private RelogioDaGamificacao relogio;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID ana;
    private UUID beto;
    private JsonNode loginAna;
    private JsonNode loginBeto;

    @BeforeEach
    void preparar() throws Exception {
        doReturn(Temporada.PRE).when(relogio).atual(any());
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        ana = api.criarAluno(admin, "Ana Fictícia Estilo");
        beto = api.criarAluno(admin, "Beto Fictício Estilo");
        loginAna = api.convidarEEntrar(admin, ana);
        loginBeto = api.convidarEEntrar(admin, beto);
        api.aceitarTermos(loginAna, loginBeto);
    }

    @Test
    void escolhaFicaGuardadaQuandoOTreinadorDesligaEVoltaAoReligar() throws Exception {
        assertThat(estilo(loginAna)).isEqualTo("LAPIDADO");
        assertThat(textos(resumo(loginAna).get("estilosDoElo"))).isEqualTo(TODOS);
        assertThat(textos(api.get("/consultoria/gamificacao", admin, 200).get("estilosDoElo"))).isEqualTo(TODOS);

        escolher(loginAna, "HALTER", 204);
        assertThat(estilo(loginAna)).isEqualTo("HALTER");
        assertThat(api.get("/alunos/" + ana + "/gamificacao", admin, 200).at("/resumo/estiloDoElo").asString())
                .isEqualTo("HALTER");

        liberar(admin, List.of("ANILHAS", "KETTLEBELL", "CINTURAO"));
        assertThat(estilo(loginAna)).isEqualTo("LAPIDADO");
        assertThat(textos(resumo(loginAna).get("estilosDoElo")))
                .containsExactly("LAPIDADO", "ANILHAS", "KETTLEBELL", "CINTURAO");
        assertThat(escolhaGravada(ana)).isEqualTo("HALTER");
        assertThat(escolher(loginAna, "HALTER", 422).toString()).contains("ESTILO_DO_ELO_INDISPONIVEL");
        assertThat(api.get("/alunos/" + ana + "/exportacao", admin, 200).at("/gamificacao/estiloDoElo").asString())
                .isEqualTo("HALTER");

        liberar(admin, TODOS);
        assertThat(estilo(loginAna)).isEqualTo("HALTER");
    }

    @Test
    void servidorConfereOPedidoDoAlunoEDoTreinador() throws Exception {
        // Sem a lista (a tela que só mexe nas chaves), os estilos ficam como estavam; o Lapidado não desliga.
        liberar(admin, List.of());
        JsonNode mantida = api.put("/consultoria/gamificacao", admin,
                Map.of("gamificacaoAtiva", true, "rankingAtivo", false), 200);
        assertThat(textos(mantida.get("estilosDoElo"))).containsExactly("LAPIDADO");
        escolher(loginAna, "LAPIDADO", 204);

        escolher(loginAna, "INEXISTENTE", 400);
        api.put("/aluno/gamificacao/estilo-do-elo", loginAna, Map.of(), 400);
        api.put("/consultoria/gamificacao", loginAna,
                Map.of("gamificacaoAtiva", true, "rankingAtivo", true, "estilosDoElo", TODOS), 403);
        escolher(admin, "HALTER", 403);

        // Gamificação desligada: só o Lapidado.
        liberar(admin, TODOS);
        api.put("/consultoria/gamificacao", admin, Map.of("gamificacaoAtiva", false, "rankingAtivo", true), 200);
        escolher(loginAna, "HALTER", 422);
        escolher(loginAna, "LAPIDADO", 204);
    }

    @Test
    void cadaUmApareceComOSeuESemMisturarConsultorias() throws Exception {
        JsonNode outra = api.novoTreinador();
        UUID dora = api.criarAluno(outra, "Dora Fictícia Alheia");
        JsonNode loginDora = api.convidarEEntrar(outra, dora);
        api.aceitarTermos(loginDora);
        for (UUID aluno : List.of(ana, beto, dora)) {
            jdbc.update("update aluno set data_nascimento = ? where id = ?", LocalDate.now(Fuso.BRASILIA).minusYears(30), aluno);
        }
        escolher(loginAna, "HALTER", 204);
        escolher(loginBeto, "ANILHAS", 204);
        escolher(loginDora, "ANILHAS", 204);
        // Desligar na outra consultoria não muda esta.
        liberar(outra, List.of("HALTER"));
        assertThat(estilo(loginDora)).isEqualTo("LAPIDADO");
        assertThat(estilo(loginBeto)).isEqualTo("ANILHAS");
        for (JsonNode login : List.of(loginAna, loginBeto)) {
            api.post("/aluno/gamificacao/ranking/aviso/visto", login, null, 204);
        }
        xp(ana, 30);
        xp(beto, 20);
        xp(dora, 90);

        assertThat(estilosNoRanking(loginAna)).containsExactlyInAnyOrderEntriesOf(
                Map.of(usuario(ana), "HALTER", usuario(beto), "ANILHAS"));
        assertThat(perfil(loginAna, beto).get("estiloDoElo").asString()).isEqualTo("ANILHAS");
        assertThat(estilosNaLista(loginAna)).containsEntry(usuario(beto), "ANILHAS");

        liberar(admin, List.of("HALTER"));
        assertThat(estilosNoRanking(loginAna)).containsExactlyInAnyOrderEntriesOf(
                Map.of(usuario(ana), "HALTER", usuario(beto), "LAPIDADO"));
        assertThat(perfil(loginAna, beto).get("estiloDoElo").asString()).isEqualTo("LAPIDADO");
        assertThat(estilosNaLista(loginAna)).containsEntry(usuario(beto), "LAPIDADO");
    }

    private JsonNode resumo(JsonNode login) throws Exception {
        return api.get("/aluno/gamificacao", login, 200);
    }

    private String estilo(JsonNode login) throws Exception {
        return resumo(login).get("estiloDoElo").asString();
    }

    private JsonNode escolher(JsonNode login, String estilo, int esperado) throws Exception {
        return api.put("/aluno/gamificacao/estilo-do-elo", login, Map.of("estilo", estilo), esperado);
    }

    private void liberar(JsonNode treinador, List<String> estilos) throws Exception {
        api.put("/consultoria/gamificacao", treinador,
                Map.of("gamificacaoAtiva", true, "rankingAtivo", true, "estilosDoElo", estilos), 200);
    }

    private String escolhaGravada(UUID aluno) {
        return jdbc.queryForObject("select estilo_do_elo from gamificacao_aluno where aluno_id = ?", String.class, aluno);
    }

    /** Depois das escolhas: escolher cria a linha do aluno, e o cálculo dela apaga XP posto à mão. */
    private void xp(UUID aluno, int pontos) {
        jdbc.update("insert into xp_lancamento (id, consultoria_id, aluno_id, chave, origem, pontos, data) "
                + "select ?, consultoria_id, id, ?, 'TREINO', ?, ? from aluno where id = ?", UUID.randomUUID(),
                "teste:" + UUID.randomUUID(), pontos, LocalDate.now(Fuso.BRASILIA), aluno);
    }

    private String usuario(UUID aluno) {
        return jdbc.queryForObject("select usuario_id from aluno where id = ?", String.class, aluno);
    }

    private JsonNode perfil(JsonNode quemOlha, UUID dono) throws Exception {
        return api.get("/aluno/comunidade/perfis/" + usuario(dono), quemOlha, 200);
    }

    private Map<String, String> estilosNoRanking(JsonNode login) throws Exception {
        return porAutor(api.get("/aluno/gamificacao/ranking", login, 200).get("primeiros"));
    }

    private Map<String, String> estilosNaLista(JsonNode login) throws Exception {
        return porAutor(api.get("/aluno/comunidade/perfis", login, 200).get("itens"));
    }

    private static Map<String, String> porAutor(JsonNode linhas) {
        return linhas.valueStream().collect(Collectors.toMap(l -> l.get("autorId").asString(),
                l -> l.get("estiloDoElo").asString()));
    }

    private static List<String> textos(JsonNode lista) {
        return lista.valueStream().map(JsonNode::asString).toList();
    }
}
