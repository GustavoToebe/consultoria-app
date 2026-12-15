package br.com.treinos.api.painel;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET /painel/contadores-menu}: os mesmos números do painel e da fila de interessados, só da consultoria de quem pede, e
 * {@code null} (nunca zero) no contador cuja permissão falta. Dados fictícios.
 */
@AutoConfigureMockMvc
class ContadoresDoMenuIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    @Test
    void contaSoDaConsultoriaEAsMesmasDoPainelEDaFila() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        JsonNode outra = api.novoTreinador();
        banco.update("insert into inscricao (id, consultoria_id, nome, whatsapp) select gen_random_uuid(), ?, "
                + "'Pessoa Fictícia ' || g, '(11) 98765-4321' from generate_series(1, 2) g", consultoriaDe(admin));

        JsonNode contadores = api.get("/painel/contadores-menu", admin, 200);
        assertThat(contadores.path("inscricoesNovas").asLong()).isEqualTo(2L)
                .isEqualTo(api.get("/inscricoes?situacao=NOVA", admin, 200).path("total").asLong());
        assertThat(contadores.path("atualizacoesParaRevisar").isNumber()).isTrue();
        assertThat(contadores.path("atualizacoesParaRevisar").asLong())
                .isEqualTo(api.get("/painel", admin, 200).path("atualizacoesParaRevisar").asLong());
        assertThat(contadores.toString()).doesNotContain("Fictícia");

        assertThat(api.get("/painel/contadores-menu", outra, 200).path("inscricoesNovas").asLong()).isZero();
    }

    @Test
    void contadorSemPermissaoVemNuloESemNenhumaDasDuasDa403() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();

        JsonNode soPainel = api.get("/painel/contadores-menu", membro(api, admin, Set.of("PAINEL_VER", "ALUNO_LER")), 200);
        assertThat(soPainel.path("atualizacoesParaRevisar").isNull()).isTrue();
        assertThat(soPainel.path("inscricoesNovas").isNull()).isTrue();

        JsonNode soInscricoes = api.get("/painel/contadores-menu", membro(api, admin, Set.of("INSCRICAO_LER")), 200);
        assertThat(soInscricoes.path("atualizacoesParaRevisar").isNull()).isTrue();
        assertThat(soInscricoes.path("inscricoesNovas").asLong()).isZero();

        api.get("/painel/contadores-menu", membro(api, admin, Set.of("ALUNO_LER")), 403);
    }

    /**
     * Com uma atualização ENVIADA de verdade (não 0 = 0) o número do menu é o do painel de quem pede; o membro travado em "Só os
     * próprios alunos" ({@code AlunosDoEscopo.responsavel}) não conta a do aluno de outro responsável, nem no menu nem no painel.
     */
    @Test
    void comEnvioContaComoOPainelEOTravadoSoContaOsProprios() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        JsonNode travado = membro(api, admin, Set.of("PAINEL_VER", "ALUNO_LER", "ALUNO_SENSIVEL_LER", "ATUALIZACAO_LER"), true);

        enviarAtualizacao(api, admin, alunoComPastaDe(api, admin, admin, "Aluno fictício do admin"));
        assertThat(paraRevisar(api, admin)).isEqualTo(1L).isEqualTo(noPainel(api, admin));
        assertThat(paraRevisar(api, travado)).isZero();
        assertThat(noPainel(api, travado)).isZero();

        enviarAtualizacao(api, admin, alunoComPastaDe(api, admin, travado, "Aluno fictício do travado"));
        assertThat(paraRevisar(api, admin)).isEqualTo(2L).isEqualTo(noPainel(api, admin));
        assertThat(paraRevisar(api, travado)).isEqualTo(1L).isEqualTo(noPainel(api, travado));
    }

    /**
     * "Sem registro" (14/12): o membro travado em "Só os próprios alunos" pede {@code meus=false} e ainda assim só conta e só vê os
     * dele, no selo do menu e na tela ({@code AlunosDoEscopo.responsavel} força o "Meus"); o administrador vê os dois.
     */
    @Test
    void semRegistroDoTravadoSoContaOsPropriosMesmoPedindoTodos() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        JsonNode travado = membro(api, admin, Set.of("PAINEL_VER", "ALUNO_LER", "REGISTRO_LER"), true);
        UUID doAdmin = alunoComAcessoDe(api, admin, admin, "Aluno fictício do admin");
        UUID doTravado = alunoComAcessoDe(api, admin, travado, "Aluno fictício do travado");
        api.publicarTreinoHa(admin, doAdmin, 20, banco);
        api.publicarTreinoHa(admin, doTravado, 20, banco);

        assertThat(api.get("/painel/contadores-menu?meus=false&dias=7", admin, 200).path("semRegistro").asLong()).isEqualTo(2L);
        assertThat(api.get("/painel/contadores-menu?meus=false&dias=7", travado, 200).path("semRegistro").asLong()).isEqualTo(1L);
        JsonNode tela = api.get("/painel/sem-registro?meus=false&dias=7", travado, 200);
        assertThat(tela.path("total").asLong()).isEqualTo(1L);
        assertThat(tela.path("itens").get(0).path("id").asString()).isEqualTo(doTravado.toString());
    }

    private static UUID alunoComAcessoDe(ApiDeTeste api, JsonNode admin, JsonNode responsavel, String nome) throws Exception {
        return UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome, "email", ApiDeTeste.emailUnico("aluno"),
                "responsavelId", responsavel.path("usuario").path("id").asString()), 200).path("id").asString());
    }

    private static long paraRevisar(ApiDeTeste api, JsonNode quem) throws Exception {
        return api.get("/painel/contadores-menu", quem, 200).path("atualizacoesParaRevisar").asLong();
    }

    private static long noPainel(ApiDeTeste api, JsonNode quem) throws Exception {
        return api.get("/painel", quem, 200).path("atualizacoesParaRevisar").asLong();
    }

    /** Aluno do responsável com treino publicado numa pasta que termina hoje (a atualização dela fica aberta). */
    private static UUID alunoComPastaDe(ApiDeTeste api, JsonNode admin, JsonNode responsavel, String nome) throws Exception {
        UUID aluno = UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome,
                "responsavelId", responsavel.path("usuario").path("id").asString()), 200).path("id").asString());
        LocalDate fim = LocalDate.now(Fuso.BRASILIA);
        String pasta = api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Período fictício", "inicio", fim.minusDays(27), "fim", fim), 200).path("id").asString();
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-treino", admin,
                Map.of("titulo", "Treino fictício", "pastaId", pasta), 200);
        String id = plano.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", admin, ApiDeTeste.rascunho("Treino fictício",
                ApiDeTeste.treino().conteudo(), plano.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + id + "/publicar", admin,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        return aluno;
    }

    private static void enviarAtualizacao(ApiDeTeste api, JsonNode admin, UUID aluno) throws Exception {
        JsonNode loginAluno = api.convidarEEntrar(admin, aluno);
        JsonNode atual = api.get("/aluno/atualizacao", loginAluno, 200);
        api.post("/aluno/atualizacao/enviar", loginAluno, Map.of("pastaId", atual.path("pastaId").asString(),
                "questionarioVersaoId", atual.path("questionarioVersaoId").asString(),
                "respostas", Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6)), 200);
    }

    private UUID consultoriaDe(JsonNode login) {
        return banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    private static JsonNode membro(ApiDeTeste api, JsonNode admin, Set<String> permissoes) throws Exception {
        return membro(api, admin, permissoes, false);
    }

    private static JsonNode membro(ApiDeTeste api, JsonNode admin, Set<String> permissoes, boolean soAlunosProprios)
            throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
