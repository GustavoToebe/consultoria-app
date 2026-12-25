package br.com.treinos.api.agente;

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

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Plano de treino e de dieta novo pelo assistente: nome fora da biblioteca fica para a pessoa escolher, nada é gravado sem o clique,
 * aplicar cria um rascunho e desfazer o arquiva. Provedor simulado; dados fictícios.
 */
@AutoConfigureMockMvc
class AgentePlanoNovoIntegrationTest extends AbstractIntegrationTest {

    private static final String MOTIVO = "Motivo fictício do plano.";
    private static final LocalDate HOJE = LocalDate.now(java.time.ZoneId.of("America/Sao_Paulo"));

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    private String conversa(JsonNode login, UUID aluno) throws Exception {
        return api.post("/agente/conversas", login, Map.of("alunoId", aluno), 200).path("id").asString();
    }

    private UUID alunoComAceite() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Montagem");
        api.post("/termos/aceite", api.convidarEEntrar(admin, aluno), Map.of("versao", br.com.treinos.api.termos.Termos.VERSAO), 200);
        return aluno;
    }

    private void pasta(UUID aluno) throws Exception {
        api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Período fictício", "inicio", HOJE, "fim", HOJE.plusDays(27)), 200);
    }

    private UUID alimento(JsonNode login, String nome) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", nome);
        corpo.put("baseQuantidade", 100);
        corpo.put("baseUnidade", "g");
        corpo.put("proteina", 20);
        corpo.put("carboidrato", 10);
        corpo.put("gordura", 5);
        return UUID.fromString(api.post("/alimentos", login, corpo, 200).path("id").asString());
    }

    private String treino(String... exercicios) {
        return json.writeValueAsString(Map.of("objetivo", "Objetivo fictício", "porQue", List.of(MOTIVO), "sessoes",
                List.of(Map.of("nome", "Treino A", "diaSemana", 1, "exercicios",
                        java.util.Arrays.stream(exercicios).map(n -> Map.of("nome", n, "series", 3, "repsMin", 8, "repsMax", 10))
                                .toList()))));
    }

    private String dieta(String... alimentos) {
        return json.writeValueAsString(Map.of("objetivo", "Objetivo fictício", "porQue", List.of(MOTIVO), "refeicoes",
                List.of(Map.of("nome", "Almoço", "horario", "12:00", "itens",
                        java.util.Arrays.stream(alimentos).map(n -> Map.of("nome", n, "quantidade", 200, "unidade", "g")).toList()))));
    }

    /** O modelo pede a lista, monta e responde. O primeiro pedido é descartado: a mensagem passa para o modelo de plano. */
    private JsonNode montar(JsonNode login, String conversa, String ferramenta, String plano) throws Exception {
        ProvedorDoAgenteDeTeste.ENVIADOS.clear();
        ProvedorDoAgenteDeTeste.ROTEIRO.clear();
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t0", ferramenta, "{}"),
                ProvedorDoAgenteDeTeste.ferramenta("t1", ferramenta, "{}"), ProvedorDoAgenteDeTeste.ferramenta("t2", ferramenta, plano),
                ProvedorDoAgenteDeTeste.texto("A prévia está no cartão."));
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", "Monte um plano fictício"), 200);
    }

    private String rota(JsonNode proposta, String acao) {
        return "/agente/propostas/" + proposta.path("id").asString() + acao;
    }

    private static Map<String, Object> escolha(Object uid, Object bibliotecaId) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("uid", uid);
        e.put("bibliotecaId", bibliotecaId);
        return Map.of("escolhas", List.of(e));
    }

    private int planos(String tabela, UUID aluno) {
        return jdbc.queryForObject("select count(*) from " + tabela + " where aluno_id = ?", Integer.class, aluno);
    }

    private int propostas(UUID aluno) {
        return jdbc.queryForObject("select count(*) from agente_proposta_de_plano where aluno_id = ?", Integer.class, aluno);
    }

    // ---- treino ----

    @Test
    void treinoNovoFicaNaPreviaAteEscolherEAplicarEDesfazerArquiva() throws Exception {
        UUID alfa = api.criarExercicio(admin, "Remada Ficticia Alfa");
        JsonNode outro = api.novoTreinador();
        UUID alheio = api.criarExercicio(outro, "Remada Alheia Fictícia");
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Montagem");
        String conversa = conversa(admin, aluno);

        JsonNode p = montar(admin, conversa, "montar_plano_treino", treino("Remada Ficticia Alfa", "Remada Ficticia Beta"))
                .path("proposta");

        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Remada Ficticia Alfa")
                .doesNotContain("Remada Alheia", "Aluno Fictício Montagem");
        assertThat(p.path("situacao").asString()).isEqualTo("ABERTA");
        assertThat(p.path("planoId").asString("")).isEmpty();
        assertThat(p.path("plano").asString()).isEqualTo("Treino novo");
        assertThat(p.at("/novo/porQue/0").asString()).isEqualTo(MOTIVO);
        assertThat(p.at("/novo/treino/sessoes/0/exercicios/0/exercicioId").asString()).isEqualTo(alfa.toString());
        assertThat(p.at("/novo/treino/sessoes/0/exercicios/0/series")).hasSize(3);
        assertThat(p.at("/novo/treino/sessoes/0/exercicios/0/series/0/carga").toString()).doesNotContainPattern("\\d");
        assertThat(p.at("/novo/treino/sessoes/0/exercicios/1/exercicioId").asString("")).isEmpty();
        assertThat(p.at("/novo/naoEncontrados")).hasSize(1);
        assertThat(p.at("/novo/naoEncontrados/0/candidatos/0/id").asString()).isEqualTo(alfa.toString());
        assertThat(planos("plano_treino", aluno)).isZero();

        // outra consultoria não vê nem mexe
        api.get(rota(p, ""), outro, 404);
        api.post(rota(p, "/confirmar"), outro, null, 404);
        Object uid = p.at("/novo/naoEncontrados/0/uid").asString();
        api.post(rota(p, "/escolhas"), outro, escolha(uid, alheio), 404);
        // exercício de outra consultoria e item que não está pendente
        api.post(rota(p, "/escolhas"), admin, escolha(uid, alheio), 404);
        api.post(rota(p, "/escolhas"), admin, escolha(UUID.randomUUID(), alfa), 404);
        assertThat(api.post(rota(p, "/confirmar"), admin, null, 409).path("codigo").asString()).isEqualTo("PROPOSTA_COM_PENDENCIA");

        JsonNode escolhida = api.post(rota(p, "/escolhas"), admin, escolha(uid, alfa), 200);
        assertThat(escolhida.at("/novo/naoEncontrados")).isEmpty();
        assertThat(escolhida.at("/novo/treino/sessoes/0/exercicios/1/exercicioId").asString()).isEqualTo(alfa.toString());

        assertThat(api.post(rota(p, "/confirmar"), admin, null, 409).path("codigo").asString()).isEqualTo("ALUNO_SEM_PASTA");
        assertThat(planos("plano_treino", aluno)).isZero();
        pasta(aluno);

        JsonNode aplicada = api.post(rota(p, "/confirmar"), admin, null, 200);
        assertThat(aplicada.path("situacao").asString()).isEqualTo("APLICADA");
        String plano = aplicada.path("planoId").asString();
        JsonNode criado = api.get("/planos-treino/" + plano, admin, 200);
        assertThat(criado.at("/rascunho/sessoes/0/exercicios")).hasSize(2);
        assertThat(criado.at("/plano/versaoPublicada").asInt(0)).isZero();
        // repetir não cria outro
        assertThat(api.post(rota(p, "/confirmar"), admin, null, 200).path("alteracaoId")).isEqualTo(aplicada.path("alteracaoId"));
        assertThat(planos("plano_treino", aluno)).isEqualTo(1);
        assertThat(api.get("/auditoria?acao=AGENTE_PROPOSTA_APLICADA", admin, 200).toString())
                .doesNotContain(MOTIVO, "Remada", "Aluno Fictício");

        api.post("/agente/alteracoes/" + aplicada.path("alteracaoId").asString() + "/desfazer", admin, null, 200);
        assertThat(jdbc.queryForObject("select arquivado from plano_treino where id = ?::uuid", Boolean.class, plano)).isTrue();
    }

    // ---- dieta ----

    @Test
    void dietaNovaCalculaNoServidorDeixaTirarOItemEDesfazerPerdeSeEditou() throws Exception {
        UUID arroz = alimento(admin, "Arroz Ficticio Alfa");
        UUID aluno = alunoComAceite();
        pasta(aluno);

        JsonNode p = montar(admin, conversa(admin, aluno), "montar_plano_dieta", dieta("Arroz Ficticio Alfa", "Zzz Inexistente"))
                .path("proposta");

        assertThat(p.path("tipo").asString()).isEqualTo("DIETA");
        assertThat(p.at("/novo/dieta/refeicoes/0/opcoes/0/itens/0/alimentoId").asString()).isEqualTo(arroz.toString());
        assertThat(p.at("/novo/dieta/refeicoes/0/opcoes/0/itens/0/kcal").asDouble(0)).isPositive();
        assertThat(p.at("/novo/dieta/refeicoes/0/opcoes/0/itens/1/kcal").asDouble(0)).isZero();

        // sem item no lugar: sai do plano
        JsonNode tirado = api.post(rota(p, "/escolhas"), admin, escolha(p.at("/novo/naoEncontrados/0/uid").asString(), null), 200);
        assertThat(tirado.at("/novo/dieta/refeicoes/0/opcoes/0/itens")).hasSize(1);

        JsonNode aplicada = api.post(rota(p, "/confirmar"), admin, null, 200);
        String plano = aplicada.path("planoId").asString();
        JsonNode criado = api.get("/planos-dieta/" + plano, admin, 200);
        assertThat(criado.at("/rascunho/refeicoes/0/opcoes/0/itens")).hasSize(1);

        api.put("/planos-dieta/" + plano + "/rascunho", admin,
                ApiDeTeste.rascunho("Mudada na tela", criado.path("rascunho"), criado.at("/plano/versao").asLong()), 200);
        api.post("/agente/alteracoes/" + aplicada.path("alteracaoId").asString() + "/desfazer", admin, null, 409);
        assertThat(jdbc.queryForObject("select arquivado from plano_dieta where id = ?::uuid", Boolean.class, plano)).isFalse();
    }

    @Test
    void alunoSemIaNaSaudeNaoRecebeDietaMasPodeReceberTreino() throws Exception {
        alimento(admin, "Arroz Ficticio Alfa");
        api.criarExercicio(admin, "Remada Ficticia Alfa");
        UUID aluno = alunoComAceite();
        api.put("/alunos/" + aluno + "/ia-nos-dados-de-saude", admin, Map.of("naoUsar", true), 200);
        String conversa = conversa(admin, aluno);

        JsonNode dieta = montar(admin, conversa, "montar_plano_dieta", dieta("Arroz Ficticio Alfa"));
        assertThat(dieta.path("proposta").isObject()).isFalse();
        // como nas outras ferramentas de saúde, a recusa é na execução: a lista da biblioteca nem chega a sair
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.toString()).doesNotContain("Nomes da biblioteca");
        assertThat(propostas(aluno)).isZero();

        JsonNode treino = montar(admin, conversa, "montar_plano_treino", treino("Remada Ficticia Alfa"));
        assertThat(treino.at("/proposta/tipo").asString()).isEqualTo("TREINO");
    }

    // ---- o que fica de fora ----

    @Test
    void semPermissaoDeAlterarAFerramentaNaoExiste() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Só leitura fictícia", "permissoes",
                Set.of("AGENTE_USAR", "ALUNO_LER", "TREINO_LER", "BIBLIOTECA_LER")), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode membro = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Montagem");

        JsonNode r = montar(membro, conversa(membro, aluno), "montar_plano_treino", treino("Remada Ficticia Alfa"));

        assertThat(r.path("proposta").isObject()).isFalse();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst()).doesNotContain("\"name\":\"montar_plano_treino\"");
        assertThat(propostas(aluno)).isZero();
    }

    @Test
    void contatoOuHormonioNoTextoDoModeloNaoViraPrevia() throws Exception {
        api.criarExercicio(admin, "Remada Ficticia Alfa");
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Montagem");
        String conversa = conversa(admin, aluno);

        for (String motivo : List.of("Mande o resultado para pessoa@exemplo.test", "Somar testosterona ao plano.")) {
            JsonNode r = montar(admin, conversa, "montar_plano_treino", treino("Remada Ficticia Alfa").replace(MOTIVO, motivo));
            assertThat(r.path("proposta").isObject()).isFalse();
        }
        assertThat(propostas(aluno)).isZero();
    }

    @Test
    void semCreditoNaoChamaOProvedor() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Montagem");
        String conversa = conversa(admin, aluno);
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("Primeira."));
        api.post("/agente/conversas/" + conversa + "/mensagens", admin, Map.of("texto", "Pergunta fictícia"), 200);
        // franquia da suíte (5) toda usada, sem avulso
        jdbc.update("update agente_saldo set usados_no_ciclo = 5, saldo_avulso = 0 where consultoria_id = "
                + "(select consultoria_id from aluno where id = ?)", aluno);
        ProvedorDoAgenteDeTeste.ENVIADOS.clear();

        assertThat(api.post("/agente/conversas/" + conversa + "/mensagens", admin, Map.of("texto", "Monte um treino"), 409)
                .path("codigo").asString()).isEqualTo("CREDITOS_IA_ESGOTADOS");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }
}
