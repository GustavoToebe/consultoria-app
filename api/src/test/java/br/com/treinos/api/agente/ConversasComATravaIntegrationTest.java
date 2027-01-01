package br.com.treinos.api.agente;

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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Conversas do assistente de quem tem a trava "só os próprios alunos": a que pode mostrar dado de aluno de colega não é listada, não
 * abre, não continua e não serve de caminho para proposta ou Desfazer; sem a trava, está tudo lá. Provedor simulado; dados fictícios.
 */
@AutoConfigureMockMvc
class ConversasComATravaIntegrationTest extends AbstractIntegrationTest {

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

    private static String usuarioId(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private JsonNode membro() throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes",
                Set.of("AGENTE_USAR", "ALUNO_LER", "INSCRICAO_LER", "AGENDA_LER", "TREINO_LER", "TREINO_ALTERAR", "BIBLIOTECA_LER")),
                200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** A permissão é lida do banco a cada requisição: vale já na próxima. */
    private void trava(JsonNode login, boolean ligada) {
        jdbc.update("update perfil set so_proprios_alunos = ? where id = (select perfil_id from usuario where id = ?::uuid)",
                ligada, usuarioId(login));
    }

    private UUID alunoDe(JsonNode responsavel, String nome) throws Exception {
        UUID aluno = api.criarAluno(admin, nome);
        jdbc.update("update aluno set responsavel_id = ?::uuid where id = ?", usuarioId(responsavel), aluno);
        return aluno;
    }

    private String conversa(JsonNode login, UUID aluno) throws Exception {
        return api.post("/agente/conversas", login, aluno == null ? Map.of() : Map.of("alunoId", aluno), 200).path("id").asString();
    }

    private JsonNode enviar(JsonNode login, String conversa, String texto, int esperado) throws Exception {
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", texto), esperado);
    }

    private JsonNode comFerramenta(JsonNode login, String conversa, String nome, String entrada, String resposta) throws Exception {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), nome, entrada),
                ProvedorDoAgenteDeTeste.texto(resposta));
        return enviar(login, conversa, "Pergunta fictícia", 200);
    }

    private List<String> listadas(JsonNode login) throws Exception {
        return api.get("/agente/conversas", login, 200).findValuesAsString("id");
    }

    private int mensagens(String conversa) {
        return jdbc.queryForObject("select count(*) from agente_mensagem where conversa_id = ?::uuid", Integer.class, conversa);
    }

    /** Cópias da conversa, com as mensagens, direto no banco (sem gastar a franquia). */
    private void copiar(String conversa, int vezes) {
        jdbc.update("with novas as (insert into agente_conversa select p.* from agente_conversa c cross join generate_series(1, ?) n"
                + " cross join lateral jsonb_populate_record(c, jsonb_build_object('id', gen_random_uuid(), 'n', n)) p"
                + " where c.id = ?::uuid returning id)"
                + " insert into agente_mensagem select p.* from novas cross join agente_mensagem m"
                + " cross join lateral jsonb_populate_record(m, jsonb_build_object('id', gen_random_uuid(), 'conversa_id', novas.id)) p"
                + " where m.conversa_id = ?::uuid", vezes, conversa, conversa);
    }

    /** Fora da lista, 404 ao abrir e ao continuar: nada vai ao provedor nem é gravado. */
    private void trancada(JsonNode login, String conversa) throws Exception {
        assertThat(listadas(login)).doesNotContain(conversa);
        api.get("/agente/conversas/" + conversa, login, 404);
        int antes = mensagens(conversa);
        ProvedorDoAgenteDeTeste.limpar();
        enviar(login, conversa, "Outra pergunta", 404);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
        assertThat(mensagens(conversa)).isEqualTo(antes);
    }

    /** Listada, aberta com o texto e reenviada como histórico. */
    private void inteira(JsonNode login, String conversa, String resposta) throws Exception {
        assertThat(listadas(login)).contains(conversa);
        assertThat(api.get("/agente/conversas/" + conversa, login, 200).toString()).contains(resposta).doesNotContain("\"oculta\":true");
        ProvedorDoAgenteDeTeste.limpar();
        enviar(login, conversa, "E mais?", 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst()).contains(resposta);
    }

    /** Interessada com retorno de {@code responsavel}; devolve o id da inscrição. */
    private String retornoDe(JsonNode responsavel) throws Exception {
        JsonNode config = api.get("/inscricoes/configuracao", admin, 200);
        Map<String, Object> abrir = new HashMap<>();
        abrir.put("aberta", true);
        abrir.put("responsavelId", null);
        abrir.put("texto", null);
        abrir.put("versao", config.path("versao").isNull() ? null : config.path("versao").asLong());
        String codigo = api.put("/inscricoes/configuracao", admin, abrir, 200).path("codigo").asString();
        api.post("/publico/inscricoes/" + codigo, null, Map.of("nome", "Interessada Fictícia", "whatsapp", "11987654321"), 202);
        String id = api.get("/inscricoes?situacao=TODAS", admin, 200).path("itens").get(0).path("id").asString();
        api.post("/inscricoes/" + id + "/retornos", admin, Map.of("descricao", "Retorno fictício",
                "data", LocalDate.now(Fuso.BRASILIA).toString(), "responsavelId", usuarioId(responsavel)), 200);
        return id;
    }

    /** Tira a prova de que os retornos lidos eram os de quem pediu, só da primeira resposta. */
    private void semMarca(String conversa) {
        assertThat(jdbc.update("update agente_mensagem set permissoes_exigidas = permissoes_exigidas - 'RETORNOS_CONFERIDOS'"
                + " - 'TODOS_OS_ALUNOS' where id = (select id from agente_mensagem where conversa_id = ?::uuid and papel = 'ASSISTENTE'"
                + " order by criado_em limit 1)", conversa)).isOne();
    }

    // ---- testes ----

    @Test
    void comATravaSomeAConversaQueTrazAlunoDeColegaESemElaVoltaInteira() throws Exception {
        JsonNode membro = membro();
        alunoDe(admin, "Aluno Fictício Colega");
        UUID meu = alunoDe(membro, "Aluno Fictício Meu");
        String comColega = conversa(membro, null);
        comFerramenta(membro, comColega, "buscar_alunos", "{\"busca\":\"Colega\"}", "ACHADO-DO-COLEGA");
        String minha = conversa(membro, meu);
        comFerramenta(membro, minha, "ler_contexto_aluno", "{\"alunoId\":\"" + meu + "\"}", "RESUMO-DO-MEU");

        // sem a trava, nada muda
        inteira(membro, comColega, "ACHADO-DO-COLEGA");

        trava(membro, true);
        trancada(membro, comColega);
        // as trancadas, mais recentes, não gastam as vagas da lista
        copiar(comColega, 50);
        assertThat(listadas(membro)).containsExactly(minha);
        inteira(membro, minha, "RESUMO-DO-MEU");

        trava(membro, false);
        assertThat(listadas(membro)).hasSize(50);
        inteira(membro, comColega, "ACHADO-DO-COLEGA");
    }

    @Test
    void retornosLidosComATravaContinuamEOsSemProvaOuDeAlunoDeColegaSomem() throws Exception {
        JsonNode membro = membro();
        String inscricao = retornoDe(membro);
        String antiga = conversa(membro, null);
        comFerramenta(membro, antiga, "ver_retornos_de_interessados", "{}", "RETORNOS-DE-TODOS");
        trava(membro, true);
        trancada(membro, antiga);
        semMarca(antiga);
        trancada(membro, antiga);

        String nova = conversa(membro, null);
        comFerramenta(membro, nova, "ver_retornos_de_interessados", "{}", "RETORNOS-MEUS");
        inteira(membro, nova, "RETORNOS-MEUS");
        // a resposta que só recebeu o histórico herda a exigência e a marca
        inteira(membro, nova, "RETORNOS-MEUS");

        // uma resposta marcada depois não limpa a que não tem a marca
        semMarca(nova);
        trancada(membro, nova);

        // o interessado que virou aluno de um colega leva a conversa junto
        trava(membro, false);
        String outra = conversa(membro, null);
        trava(membro, true);
        comFerramenta(membro, outra, "ver_retornos_de_interessados", "{}", "MAIS-RETORNOS");
        assertThat(listadas(membro)).contains(outra);
        UUID doColega = alunoDe(admin, "Aluno Fictício Que Era Interessado");
        jdbc.update("update inscricao set situacao = 'ACEITA', aluno_id = ? where id = ?::uuid", doColega, inscricao);
        trancada(membro, outra);

        trava(membro, false);
        // sem enviar: a franquia de teste já foi quase toda (o reenvio do histórico está no primeiro teste)
        assertThat(listadas(membro)).contains(antiga, nova, outra);
        assertThat(api.get("/agente/conversas/" + antiga, membro, 200).toString()).contains("RETORNOS-DE-TODOS");
    }

    @Test
    void agendaComAlunoDeColegaNaoLevaONomeENaoTrancaAConversa() throws Exception {
        JsonNode membro = membro();
        trava(membro, true);
        UUID meu = alunoDe(membro, "Aluno Fictício Meu");
        UUID doColega = alunoDe(admin, "Aluno Fictício Colega");
        api.post("/agenda/compromissos", admin, Map.of("alunoIds", List.of(meu, doColega), "responsavelId", usuarioId(membro),
                "data", LocalDate.now(Fuso.BRASILIA).plusDays(1).toString(), "hora", "10:00", "duracaoMinutos", 60), 200);
        String conversa = conversa(membro, null);

        comFerramenta(membro, conversa, "ver_agenda", "{\"dias\":7}", "AGENDA-DA-SEMANA");

        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("10:00", "Aluno Fictício Meu")
                .doesNotContain("Aluno Fictício Colega");
        inteira(membro, conversa, "AGENDA-DA-SEMANA");
        assertThat(listadas(membro)).contains(conversa);
    }

    @Test
    void conversaTrancadaNaoDaPropostaNemDesfazer() throws Exception {
        JsonNode membro = membro();
        trava(membro, true);
        UUID meu = alunoDe(membro, "Aluno Fictício Meu");
        UUID doColega = alunoDe(admin, "Aluno Fictício Colega");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        String plano = api.publicarTreino(admin, meu, treino.conteudo()).at("/plano/id").asString();
        String conversa = conversa(membro, meu);
        JsonNode proposta = comFerramenta(membro, conversa, "alterar_cabecalho_sessao", json.writeValueAsString(
                Map.of("planoId", plano, "sessaoUid", treino.sessaoUid(), "observacao", "Observação fictícia")), "Prévia no cartão.")
                .path("proposta");
        String rota = "/agente/propostas/" + proposta.path("id").asString();
        String desfazer = "/agente/alteracoes/" + api.post(rota + "/confirmar", membro, null, 200).path("alteracaoId").asString()
                + "/desfazer";

        jdbc.update("update agente_mensagem set alunos_citados = ?::jsonb where conversa_id = ?::uuid and papel = 'ASSISTENTE'",
                "[\"" + doColega + "\"]", conversa);

        trancada(membro, conversa);
        api.get(rota, membro, 404);
        api.post(rota + "/confirmar", membro, null, 404);
        api.post(rota + "/recusar", membro, null, 404);
        api.post(desfazer, membro, null, 404);

        trava(membro, false);
        api.get(rota, membro, 200);
        api.post(desfazer, membro, null, 200);
    }
}
