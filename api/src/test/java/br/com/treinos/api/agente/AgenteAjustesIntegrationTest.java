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

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Ajustes rápidos do Over (docs/planos/over-ajustes-rapidos.md): envio repetido pelo {@code pedidoId}, Parar, ferramentas por conversa,
 * medidas por mensagem, Ajudou / Não ajudou, provedor em pausa e resultado da proposta. Provedor simulado; dados fictícios.
 */
@AutoConfigureMockMvc
class AgenteAjustesIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private DisjuntorDoProvedor disjuntor;
    @Autowired private AgenteRetencao retencao;
    @Autowired private AgenteProperties propriedades;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    private String conversa(UUID aluno) throws Exception {
        return api.post("/agente/conversas", admin, aluno == null ? Map.of() : Map.of("alunoId", aluno), 200).path("id").asString();
    }

    private JsonNode enviar(String conversa, String texto, UUID pedidoId, int esperado) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("texto", texto);
        if (pedidoId != null) corpo.put("pedidoId", pedidoId);
        return api.post("/agente/conversas/" + conversa + "/mensagens", admin, corpo, esperado);
    }

    /** Toca em Parar enquanto o envio está no ar: noutra thread, como o navegador faria. */
    private void parar(String conversa, UUID pedidoId) {
        CompletableFuture.runAsync(() -> {
            try {
                api.post("/agente/conversas/" + conversa + "/parar", admin, Map.of("pedidoId", pedidoId), 204);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }).join();
    }

    private long usadosNoCiclo() {
        return jdbc.queryForObject("select coalesce(sum(usados_no_ciclo), 0) from agente_saldo where consultoria_id ="
                + " (select consultoria_id from usuario where id = ?::uuid)", Long.class, admin.at("/usuario/id").asString());
    }

    private Map<String, Object> mensagem(JsonNode resposta) {
        return jdbc.queryForMap("select resultado, forca, modelo, versao_instrucao, tokens_entrada, tokens_saida, motivo_parada, voltas,"
                + " ferramentas::text as ferramentas, ajudou, ajudou_motivo, ajudou_comentario from agente_mensagem where id = ?::uuid",
                resposta.path("mensagemId").asString());
    }

    // ---- envio repetido ----

    @Test
    void pedidoRepetidoDevolveAMesmaRespostaSemCobrarDeNovo() throws Exception {
        String conversa = conversa(null);
        UUID pedido = UUID.randomUUID();
        JsonNode primeira = enviar(conversa, "Pergunta fictícia", pedido, 200);
        long usados = usadosNoCiclo();

        JsonNode segunda = enviar(conversa, "Pergunta fictícia", pedido, 200);

        assertThat(segunda.path("mensagemId")).isEqualTo(primeira.path("mensagemId"));
        assertThat(segunda.path("resposta")).isEqualTo(primeira.path("resposta"));
        assertThat(segunda.at("/creditos/consumidos")).isEqualTo(primeira.at("/creditos/consumidos"));
        assertThat(usadosNoCiclo()).isEqualTo(usados);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(api.get("/agente/conversas/" + conversa, admin, 200).path("mensagens")).hasSize(2);
    }

    @Test
    void falhaDoProvedorSoltaOPedidoEOMesmoIdTentaDeNovo() throws Exception {
        String conversa = conversa(null);
        UUID pedido = UUID.randomUUID();
        ProvedorDoAgenteDeTeste.enfileirarFalha();
        enviar(conversa, "Pergunta fictícia", pedido, 503);

        assertThat(enviar(conversa, "Pergunta fictícia", pedido, 200).path("resposta").asString()).isEqualTo("Pronto.");
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(2);
    }

    // ---- Parar ----

    @Test
    void pararDuranteUmaVoltaImpedeAProximaECobraSoOGasto() throws Exception {
        String conversa = conversa(api.criarAluno(admin, "Aluno Fictício Parar"));
        UUID pedido = UUID.randomUUID();
        ProvedorDoAgenteDeTeste.ROTEIRO.addLast(p -> {
            parar(conversa, pedido);
            return ProvedorDoAgenteDeTeste.ferramenta("t1", "ler_contexto_aluno", "{}");
        });

        JsonNode r = enviar(conversa, "Pergunta fictícia", pedido, 200);

        assertThat(r.path("resposta").asString()).isEqualTo(AgenteService.TEXTO_PARADA);
        assertThat(r.at("/creditos/consumidos").asLong()).isPositive();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).hasSize(1);
        assertThat(mensagem(r)).containsEntry("resultado", "PARADA").containsEntry("ferramentas", "[]").containsEntry("voltas", 1);
        // o Parar vale só para aquele envio
        assertThat(enviar(conversa, "Outra fictícia", UUID.randomUUID(), 200).path("resposta").asString()).isEqualTo("Pronto.");
    }

    @Test
    void pararAntesDaPrimeiraChamadaNaoCobra() throws Exception {
        String conversa = conversa(null);
        UUID pedido = UUID.randomUUID();
        ProvedorDoAgenteDeTeste.AO_CLASSIFICAR.set(() -> parar(conversa, pedido));

        JsonNode r = enviar(conversa, "Pergunta fictícia", pedido, 200);

        assertThat(r.path("resposta").asString()).isEqualTo(AgenteService.TEXTO_PARADA);
        assertThat(r.at("/creditos/consumidos").asLong()).isZero();
        assertThat(usadosNoCiclo()).isZero();
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
    }

    // ---- ferramentas por conversa ----

    @Test
    void cadaConversaSoRecebeAsFerramentasUteisAEla() throws Exception {
        enviar(conversa(null), "Pergunta fictícia", null, 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("\"name\":\"buscar_alunos\"")
                .doesNotContain("\"name\":\"ler_plano_treino\"", "\"name\":\"montar_plano_treino\"");

        String doAluno = conversa(api.criarAluno(admin, "Aluno Fictício Ferramentas"));
        enviar(doAluno, "Pedido fictício", null, 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("\"name\":\"substituir_exercicio_treino\"",
                "\"name\":\"substituir_item_refeicao\"");

        ProvedorDoAgenteDeTeste.ASSUNTOS.add("ALTERACAO TREINO");
        enviar(doAluno, "Troque um exercício", null, 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast())
                .contains("\"name\":\"substituir_exercicio_treino\"", "\"name\":\"ler_plano_dieta\"")
                .doesNotContain("\"name\":\"substituir_item_refeicao\"", "\"name\":\"montar_plano_dieta\"");
    }

    // ---- medidas e avaliação ----

    @Test
    void cadaRespostaGuardaSoAsMedidas() throws Exception {
        JsonNode r = enviar(conversa(null), "Pergunta fictícia", null, 200);

        Map<String, Object> m = mensagem(r);
        assertThat(m).containsEntry("versao_instrucao", "2").containsEntry("motivo_parada", "end_turn").containsEntry("voltas", 1)
                .containsEntry("ferramentas", "[]")
                .containsEntry("tokens_entrada", (int) ProvedorDoAgenteDeTeste.USO.entrada())
                .containsEntry("tokens_saida", (int) ProvedorDoAgenteDeTeste.USO.saida());
        assertThat(m.get("forca")).isNotNull();
        assertThat((String) m.get("modelo")).startsWith("claude-");
    }

    @Test
    void avaliacaoFicaNaRespostaESoQuemConversouAvalia() throws Exception {
        String conversa = conversa(null);
        JsonNode r = enviar(conversa, "Pergunta fictícia", null, 200);
        String rota = "/agente/mensagens/" + r.path("mensagemId").asString() + "/avaliacao";

        api.put(rota, api.novoTreinador(), Map.of("ajudou", true), 404);
        api.put(rota, admin, Map.of("ajudou", false, "motivo", "ERROU_O_DADO", "comentario", "Comentário fictício"), 204);
        assertThat(mensagem(r)).containsEntry("ajudou", false).containsEntry("ajudou_motivo", "ERROU_O_DADO")
                .containsEntry("ajudou_comentario", "Comentário fictício");
        JsonNode mensagens = api.get("/agente/conversas/" + conversa, admin, 200).path("mensagens");
        assertThat(mensagens.get(1).path("ajudou").asBoolean(true)).isFalse();

        // de novo: vale a última, e o "Ajudou" não guarda motivo
        api.put(rota, admin, Map.of("ajudou", true, "motivo", "DEMOROU"), 204);
        assertThat(mensagem(r)).containsEntry("ajudou", true).containsEntry("ajudou_motivo", null).containsEntry("ajudou_comentario", null);
        // o pedido da pessoa não se avalia
        api.put("/agente/mensagens/" + mensagens.get(0).path("id").asString() + "/avaliacao", admin, Map.of("ajudou", true), 404);
    }

    @Test
    void pararDeOutraConsultoriaNaoExiste() throws Exception {
        String conversa = conversa(null);
        api.post("/agente/conversas/" + conversa + "/parar", api.novoTreinador(), Map.of("pedidoId", UUID.randomUUID()), 404);
    }

    @Test
    void aInstrucaoAnteriorVoltaPorConfiguracao() throws Exception {
        propriedades.setInstrucaoAnterior(true);
        try {
            assertThat(mensagem(enviar(conversa(null), "Pergunta fictícia", null, 200))).containsEntry("versao_instrucao", "1");
        } finally {
            propriedades.setInstrucaoAnterior(false); // as propriedades são uma só para a suíte inteira
        }
    }

    // ---- permissão nas rotas novas ----

    @Test
    void pararEAvaliarPedemOAssistenteESerQuemConversou() throws Exception {
        String conversa = conversa(null);
        JsonNode r = enviar(conversa, "Pergunta fictícia", null, 200);
        String parar = "/agente/conversas/" + conversa + "/parar";
        String avaliar = "/agente/mensagens/" + r.path("mensagemId").asString() + "/avaliacao";

        JsonNode semAssistente = membroCom("ALUNO_LER");
        api.post(parar, semAssistente, Map.of("pedidoId", UUID.randomUUID()), 403);
        api.put(avaliar, semAssistente, Map.of("ajudou", true), 403);

        JsonNode colega = membroCom("AGENTE_USAR", "ALUNO_LER");
        api.post(parar, colega, Map.of("pedidoId", UUID.randomUUID()), 404);
        api.put(avaliar, colega, Map.of("ajudou", true), 404);
        assertThat(mensagem(r)).containsEntry("ajudou", null);
    }

    private JsonNode membroCom(String... permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", Set.of(permissoes),
                "soAlunosProprios", false), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    // ---- provedor em pausa ----

    @Test
    void provedorEmPausaNaoReservaCreditoNemChama() throws Exception {
        String conversa = conversa(null);
        for (int i = 0; i < 5; i++) disjuntor.falhou();
        try {
            assertThat(enviar(conversa, "Pergunta fictícia", null, 503).path("codigo").asString()).isEqualTo("AGENTE_FORA_DO_AR");
            assertThat(usadosNoCiclo()).isZero();
            assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
            assertThat(api.get("/agente/conversas/" + conversa, admin, 200).path("mensagens")).isEmpty();
        } finally {
            disjuntor.respondeu(); // o componente é um só para a suíte inteira
        }
    }

    // ---- resultado da proposta ----

    @Test
    void oResultadoDaPropostaFicaSoComONome() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Resultado");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        String plano = api.publicarTreino(admin, aluno, treino.conteudo()).at("/plano/id").asString();
        String conversa = conversa(aluno);

        // aplicada como veio e, depois, mexida no rascunho
        String aplicada = propor(conversa, plano, treino, "Nota fictícia um");
        api.post("/agente/propostas/" + aplicada + "/confirmar", admin, null, 200);
        assertThat(resultado(aplicada)).isEqualTo("COMO_VEIO");
        retencao.limpar(Instant.now());
        assertThat(resultado(aplicada)).isEqualTo("COMO_VEIO");
        JsonNode atual = api.get("/planos-treino/" + plano, admin, 200);
        api.put("/planos-treino/" + plano + "/rascunho", admin,
                ApiDeTeste.rascunho(atual.at("/plano/titulo").asString(), treino.conteudo(), atual.at("/plano/versao").asLong()), 200);
        retencao.limpar(Instant.now());
        assertThat(resultado(aplicada)).isEqualTo("EDITADA");

        String desfeita = propor(conversa, plano, treino, "Nota fictícia dois");
        String alteracao = api.post("/agente/propostas/" + desfeita + "/confirmar", admin, null, 200).path("alteracaoId").asString();
        api.post("/agente/alteracoes/" + alteracao + "/desfazer", admin, null, 200);
        assertThat(resultado(desfeita)).isEqualTo("RECUSADA");

        String recusada = propor(conversa, plano, treino, "Nota fictícia três");
        api.post("/agente/propostas/" + recusada + "/recusar", admin, null, 200);
        assertThat(resultado(recusada)).isEqualTo("RECUSADA");

        String vencida = propor(conversa, plano, treino, "Nota fictícia quatro");
        jdbc.update("update agente_proposta_de_plano set expira_em = now() - interval '1 second' where id = ?::uuid", vencida);
        retencao.limpar(Instant.now());
        assertThat(resultado(vencida)).isEqualTo("VENCIDA");
    }

    @Test
    void propostaVencidaEMensagemAlemDoPrazoSaemNaMesmaLimpeza() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Limpeza");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        String plano = api.publicarTreino(admin, aluno, treino.conteudo()).at("/plano/id").asString();
        String antiga = conversa(aluno);
        String apagada = propor(antiga, plano, treino, "Nota fictícia antiga");
        String recente = propor(conversa(aluno), plano, treino, "Nota fictícia recente");
        jdbc.update("update agente_mensagem set criado_em = now() - interval '400 days' where conversa_id = ?::uuid", antiga);
        jdbc.update("update agente_proposta_de_plano set expira_em = now() - interval '1 second' where id in (?::uuid, ?::uuid)",
                apagada, recente);

        retencao.limpar(Instant.now());

        assertThat(jdbc.queryForObject("select count(*) from agente_mensagem where conversa_id = ?::uuid", Long.class, antiga)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from agente_proposta_de_plano where id = ?::uuid", Long.class, apagada)).isZero();
        assertThat(resultado(recente)).isEqualTo("VENCIDA");
    }

    private String propor(String conversa, String plano, ApiDeTeste.TreinoDeTeste treino, String nota) throws Exception {
        String entrada = json.writeValueAsString(Map.of("planoId", plano, "sessaoUid", treino.sessaoUid(), "observacao", nota));
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), "alterar_cabecalho_sessao", entrada),
                ProvedorDoAgenteDeTeste.texto("A prévia está no cartão."));
        return enviar(conversa, "Pedido fictício", null, 200).at("/proposta/id").asString();
    }

    private String resultado(String proposta) {
        return jdbc.queryForObject("select resultado from agente_proposta_de_plano where id = ?::uuid", String.class, proposta);
    }
}
