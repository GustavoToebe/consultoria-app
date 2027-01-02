package br.com.treinos.api.integracao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/**
 * Corte do teste de 7 dias (14/12/2026) com a chave global {@code bloqueio-ativo} no padrão (desligada): TRIAL com {@code vigenteAte}
 * anterior a hoje em Brasília, ou BLOQUEADA com {@code TESTE_ENCERRADO}, bloqueia sozinho. O Administrador entra e só usa {@code GET /eu}
 * e {@code /minha-conta/**} (mais refresh e logout); equipe e aluno ficam fora. A linha local de teste nasce sem contratação (V156).
 */
@AutoConfigureMockMvc
class TesteEncerradoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ContaLocalRepositorio contas;

    private ApiDeTeste api;
    private JsonNode admin;
    private String emailAdmin;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        emailAdmin = ApiDeTeste.emailUnico("admin");
        admin = api.cadastrarTreinador(emailAdmin);
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }

    /** Linha local de teste: sem contratação da Central e confirmada há 10 dias (o corte não depende do confirmadoEm). */
    private void direitos(String situacao, boolean liberado, String motivo, LocalDate vigenteAte) {
        contas.gravarDireitos(new DireitosLocais(consultoria, null, 1, situacao, liberado, motivo, vigenteAte, "TESTE", "Teste",
                Map.of(), List.of("MOBILIDADE", "PDF", "EQUIPE"), Instant.now().minus(10, ChronoUnit.DAYS)));
    }

    private JsonNode login(String email, int esperado) throws Exception {
        return api.post("/auth/login", null, Map.of("email", email, "senha", ApiDeTeste.SENHA), esperado);
    }

    private static void assertTesteEncerrado(JsonNode erro, String mensagem) {
        assertThat(erro.path("codigo").asString()).isEqualTo("ACESSO_BLOQUEADO");
        assertThat(erro.path("message").asString()).isEqualTo(mensagem);
        assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("TESTE_ENCERRADO");
    }

    private static List<String> campos(JsonNode erro) {
        List<String> campos = new java.util.ArrayList<>();
        erro.path("fieldErrors").forEach(f -> campos.add(f.path("field").asString()));
        return campos;
    }

    @Test
    void colunaDaContratacaoAceitaNuloEALinhaVoltaSemContratacao() {
        assertThat(jdbc.queryForObject("select is_nullable from information_schema.columns where table_name = 'direitos_locais' "
                + "and column_name = 'contratacao_id'", String.class)).isEqualTo("YES");
        direitos("TRIAL", true, null, hoje().plusDays(6));
        assertThat(contas.direitos(consultoria)).get().extracting(DireitosLocais::contratacaoId).isNull();
    }

    @Test
    void trialVencidoBloqueiaSemAChaveEOAdministradorSoUsaAAssinatura() throws Exception {
        UUID alunoId = api.criarAluno(admin, "Aluno Fictício Teste Encerrado");
        JsonNode aluno = api.convidarEEntrar(admin, alunoId);
        String perfil = null;
        for (JsonNode p : api.get("/perfis", admin, 200)) {
            if (p.path("nome").asString().equals("Assistente")) {
                perfil = p.path("id").asString();
            }
        }
        String emailMembro = ApiDeTeste.emailUnico("membro");
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro Fictício", "email", emailMembro,
                "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        direitos("TRIAL", true, null, hoje().minusDays(1));

        // Administrador: a sessão aberta continua, /eu diz o bloqueio e o resto dá 403 com o código estruturado.
        assertThat(api.get("/eu", admin, 200).path("bloqueio").path("motivo").asString()).isEqualTo("TESTE_ENCERRADO");
        assertTesteEncerrado(api.get("/alunos", admin, 403), AcessoPorDireitos.MENSAGEM_TESTE_ADMINISTRADOR);
        assertTesteEncerrado(api.put("/eu/modo-do-editor", admin, Map.of("modo", "SIMPLES"), 403),
                AcessoPorDireitos.MENSAGEM_TESTE_ADMINISTRADOR);
        var minhaConta = mvc.perform(get("/minha-conta").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                .header("X-Treinos-Cliente", "nativo")).andReturn().getResponse();
        assertThat(minhaConta.getStatus()).as(minhaConta.getContentAsString(StandardCharsets.UTF_8)).isNotIn(401, 403);

        // Login, refresh e logout do Administrador.
        JsonNode novo = login(emailAdmin, 200);
        assertThat(api.get("/eu", novo, 200).path("bloqueio").path("motivo").asString()).isEqualTo("TESTE_ENCERRADO");
        JsonNode renovado = api.post("/auth/refresh", novo, Map.of("refreshToken", novo.path("refreshToken").asString()), 200);
        api.post("/auth/logout", renovado, Map.of("refreshToken", renovado.path("refreshToken").asString()), 204);

        // Equipe sem CONTA_LER e aluno: a sessão cai (401) e o login dá 403 ACESSO_BLOQUEADO.
        api.get("/eu", membro, 401);
        assertTesteEncerrado(login(emailMembro, 403), AcessoPorDireitos.MENSAGEM_TESTE_EQUIPE);
        api.get("/aluno/painel", aluno, 401);
        String emailAluno = aluno.path("usuario").path("email").asString();
        JsonNode semContato = login(emailAluno, 403);
        assertTesteEncerrado(semContato, AcessoPorDireitos.MENSAGEM_ALUNO);
        assertThat(campos(semContato)).containsExactly("TESTE_ENCERRADO", "PAPEL");
        assertThat(campos(login(emailMembro, 403))).containsExactly("TESTE_ENCERRADO");

        // Contato público: só depois da credencial conferida; a renovação e a senha errada não o trazem.
        jdbc.update("update consultoria set whatsapp = '(45) 99999-8888' where id = ?", consultoria);
        JsonNode comContato = login(emailAluno, 403);
        assertThat(campos(comContato)).containsExactly("TESTE_ENCERRADO", "PAPEL", "WHATSAPP_DO_TREINADOR");
        assertThat(comContato.path("fieldErrors").get(1).path("message").asString()).isEqualTo("ALUNO");
        assertThat(comContato.path("fieldErrors").get(2).path("message").asString()).isEqualTo("45999998888");
        assertThat(api.post("/auth/login", null, Map.of("email", emailAluno, "senha", "Senha-errada-123"), 401).toString())
                .doesNotContain("99999");
        JsonNode renovacao = api.post("/auth/refresh", null, Map.of("refreshToken", aluno.path("refreshToken").asString()), 403);
        assertThat(campos(renovacao)).containsExactly("TESTE_ENCERRADO", "PAPEL");

        // Último dia vigente: tudo liberado de novo, sem bloqueio no /eu.
        direitos("TRIAL", true, null, hoje());
        assertThat(api.get("/eu", admin, 200).has("bloqueio")).isFalse();
        api.get("/alunos", admin, 200);
        login(emailMembro, 200);
    }

    @Test
    void resumoDeQuemSoVeOsPropriosAlunosNaoTrazNenhumTotal() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício de Outro Responsável");
        planoSemAluno("plano_treino", aluno, false);
        planoSemAluno("plano_dieta", aluno, false);
        String perfil = api.post("/perfis", admin, Map.of("nome", "Travado", "permissoes", List.of("ALUNO_LER", "CONTA_LER"),
                "soAlunosProprios", true), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("travado"), "perfilId", perfil), 200);
        JsonNode travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);

        // Teste em curso e teste encerrado: nos dois, o número não sai do servidor.
        for (LocalDate vigenteAte : List.of(hoje().plusDays(3), hoje().minusDays(1))) {
            direitos("TRIAL", true, null, vigenteAte);
            JsonNode resumo = api.get("/minha-conta/resumo", travado, 200);
            assertThat(resumo.path("treinos").isNull()).isTrue();
            assertThat(resumo.path("dietas").isNull()).isTrue();
            assertThat(resumo.path("alunos").isNull()).isTrue();
            JsonNode completo = api.get("/minha-conta/resumo", admin, 200);
            assertThat(completo.path("treinos").asInt()).isEqualTo(1);
            assertThat(completo.path("dietas").asInt()).isEqualTo(1);
        }
    }

    @Test
    void resumoSoContaOQueEDaConsultoriaEExigeContaLer() throws Exception {
        UUID ativo = api.criarAluno(admin, "Aluno Fictício do Resumo");
        api.criarAluno(admin, "Outro Aluno Fictício do Resumo");
        JsonNode aluno = api.convidarEEntrar(admin, ativo);
        String perfil = null;
        for (JsonNode p : api.get("/perfis", admin, 200)) {
            if (p.path("nome").asString().equals("Assistente")) {
                perfil = p.path("id").asString();
            }
        }
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("resumo"), "perfilId", perfil), 200);
        planoSemAluno("plano_treino", ativo, false);
        planoSemAluno("plano_treino", null, false);
        planoSemAluno("plano_treino", null, true);
        planoSemAluno("plano_dieta", ativo, false);

        // Outra consultoria: nada dela entra na conta.
        JsonNode outra = api.cadastrarTreinador(ApiDeTeste.emailUnico("outra"));
        api.criarAluno(outra, "Aluno de Outra Consultoria");
        assertThat(api.get("/minha-conta/resumo", outra, 200).path("alunos").asInt()).isEqualTo(1);
        assertThat(api.get("/minha-conta/resumo", outra, 200).path("treinos").asInt()).isZero();

        api.get("/minha-conta/resumo", aluno, 403);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get("/minha-conta/resumo", membro, 403);

        direitos("TRIAL", true, null, hoje().minusDays(1));
        JsonNode resumo = api.get("/minha-conta/resumo", admin, 200);
        assertThat(resumo.path("alunos").asInt()).isEqualTo(2);
        // O administrador e o membro que aceitou o convite.
        assertThat(resumo.path("equipe").asInt()).isEqualTo(2);
        assertThat(resumo.path("treinos").asInt()).as("plano do aluno e modelo; o removido fica de fora").isEqualTo(2);
        assertThat(resumo.path("dietas").asInt()).isEqualTo(1);
        assertThat(resumo.size()).as("só contagem").isEqualTo(4);
    }

    private void planoSemAluno(String tabela, UUID aluno, boolean arquivado) {
        jdbc.update("insert into " + tabela + " (id, consultoria_id, aluno_id, titulo, rascunho, rascunho_alterado_em, arquivado) "
                + "values (gen_random_uuid(), ?, ?, 'Plano fictício', '{}'::jsonb, now(), ?)", consultoria, aluno, arquivado);
    }

    @Test
    void trialVencidoDeOutroPlanoNaoBloqueiaEOAdministradorAceitaOsTermosComOTesteEncerrado() throws Exception {
        contas.gravarDireitos(new DireitosLocais(consultoria, null, 1, "TRIAL", true, null, hoje().minusDays(3), "PRO", "Pro",
                Map.of(), List.of(), Instant.now()));
        api.get("/alunos", admin, 200);

        direitos("TRIAL", true, null, hoje().minusDays(1));
        api.get("/alunos", admin, 403);
        JsonNode termos = api.get("/termos", admin, 200);
        api.post("/termos/aceite", admin, Map.of("versao", termos.path("versao").asString()), 200);
    }

    @Test
    void bloqueadaComTesteEncerradoBloqueiaETrialSemDataLibera() throws Exception {
        direitos("BLOQUEADA", false, "TESTE_ENCERRADO", null);
        assertTesteEncerrado(api.get("/alunos", admin, 403), AcessoPorDireitos.MENSAGEM_TESTE_ADMINISTRADOR);
        assertThat(api.get("/eu", admin, 200).path("bloqueio").path("motivo").asString()).isEqualTo("TESTE_ENCERRADO");

        direitos("TRIAL", true, null, null);
        api.get("/alunos", admin, 200);

        // Fora do teste, com a chave global desligada, uma linha bloqueada por outro motivo não muda nada (comportamento de antes).
        direitos("BLOQUEADA", false, "INADIMPLENCIA", null);
        api.get("/alunos", admin, 200);
        login(emailAdmin, 200);
    }
}
