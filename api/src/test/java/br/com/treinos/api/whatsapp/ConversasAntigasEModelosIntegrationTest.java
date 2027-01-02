package br.com.treinos.api.whatsapp;

import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conversas.ConversasDaFila;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Mensagens, item 12: cadastro pela Meta, conversas antigas (histórico e contatos), respostas prontas e modelos, tudo com a Meta
 * de mentira. Os formatos do histórico seguem a documentação da Meta.
 */
class ConversasAntigasEModelosIntegrationTest extends WhatsAppIntegrationTestBase {

    private static final String CONEXAO = "/whatsapp/conversas/conexao";
    private static final String EMPRESA = "554590001234";
    private static final String CONTATO = "5545987650001";

    @Autowired private ConversasDaFila fila;

    private String numero;
    private String conta;

    /** O cadastro pela Meta inteiro, como o app faz. */
    private JsonNode cadastrar() throws Exception {
        numero = idDaMeta();
        conta = idDaMeta();
        META.numeroNaConta(numero, "+55 45 90000-1234");
        META.responder("/oauth/access_token", 200, "{\"access_token\":\"" + token + "\"}");
        JsonNode inicio = api.post(CONEXAO + "/inicio", admin, Map.of(), 200);
        return api.post(CONEXAO + "/cadastro", admin, pedidoDoCadastro(inicio.path("state").asString()), 200);
    }

    private Map<String, Object> pedidoDoCadastro(String state) {
        return Map.of("codigo", "codigo-ficticio", "state", state, "wabaId", conta);
    }

    private void aviso(String campo, Map<String, Object> resto) throws Exception {
        Map<String, Object> valor = new LinkedHashMap<>(resto);
        valor.put("messaging_product", "whatsapp");
        valor.put("metadata", Map.of("phone_number_id", numero));
        assertThat(avisar(json.writeValueAsString(Map.of("object", "whatsapp_business_account", "entry",
                List.of(Map.of("id", "1", "changes", List.of(Map.of("field", campo, "value", valor)))))))).isEqualTo(200);
    }

    private static Map<String, Object> texto(String de, String id, long hora, String corpo) {
        return Map.of("from", de, "id", id, "timestamp", String.valueOf(hora), "type", "text", "text", Map.of("body", corpo),
                "history_context", Map.of("status", "READ"));
    }

    private static Map<String, Object> conversaAntiga(String telefone, List<Map<String, Object>> mensagens) {
        return Map.of("id", telefone, "context", Map.of("wa_id", telefone), "messages", mensagens);
    }

    private void historico(int fase, int progresso, List<Map<String, Object>> conversas) throws Exception {
        aviso("history", Map.of("history", List.of(Map.of("metadata", Map.of("phase", fase, "chunk_order", 1, "progress", progresso),
                "threads", conversas))));
    }

    private static String wamid() {
        return "wamid." + UUID.randomUUID().toString().replace("-", "");
    }

    private JsonNode estado() throws Exception {
        return api.get("/whatsapp/conversas/historico", admin, 200);
    }

    private JsonNode unicaConversa() throws Exception {
        JsonNode lista = api.get("/whatsapp/conversas", admin, 200).path("conversas");
        assertThat(lista).hasSize(1);
        return lista.get(0);
    }

    private JsonNode mensagens(String conversa) throws Exception {
        return api.get("/whatsapp/conversas/" + conversa + "/mensagens", admin, 200).path("mensagens");
    }

    private int eventos() {
        return jdbc.queryForObject("select count(*) from whatsapp_conversas_evento where consultoria_id = ?", Integer.class,
                consultoriaDe(admin));
    }

    @Test
    void cadastroTrocaOCodigoNoServidorESoValeUmaVezParaQuemPediu() throws Exception {
        numero = idDaMeta();
        conta = idDaMeta();
        META.numeroNaConta(numero, "+55 45 90000-1234");
        META.responder("/oauth/access_token", 200, "{\"access_token\":\"" + token + "\"}");
        JsonNode inicio = api.post(CONEXAO + "/inicio", admin, Map.of(), 200);
        assertThat(inicio.path("appId").asString()).isEqualTo("1000000000000001");
        assertThat(inicio.path("configId").asString()).isEqualTo("2000000000000002");
        String state = inicio.path("state").asString();

        // Outra consultoria não usa o state desta.
        JsonNode outro = novaConsultoria();
        assertThat(api.post(CONEXAO + "/cadastro", outro, pedidoDoCadastro(state), 409).path("codigo").asString())
                .isEqualTo("WHATSAPP_CADASTRO_EXPIRADO");

        JsonNode ligada = api.post(CONEXAO + "/cadastro", admin, pedidoDoCadastro(state), 200);
        assertThat(ligada.path("situacao").asString()).isEqualTo("CONECTADA");
        assertThat(ligada.path("cadastroDisponivel").asBoolean()).isTrue();
        assertThat(ligada.toString()).doesNotContain(token);
        assertThat(api.post(CONEXAO + "/cadastro", admin, pedidoDoCadastro(state), 409).path("codigo").asString())
                .isEqualTo("WHATSAPP_CADASTRO_EXPIRADO");

        // O job pede os contatos e depois o histórico, uma vez cada.
        fila.rodar();
        fila.rodar();
        assertThat(META.enviosDe(token).stream().filter(c -> c.caminho().endsWith("/smb_app_data")).map(MetaFalsa.Chamada::corpo))
                .satisfiesExactly(c -> assertThat(c).contains("smb_app_state_sync"), c -> assertThat(c).contains("history"));
        assertThat(estado().path("situacao").asString()).isEqualTo("PEDIDA");

        trocarPerfil(admin, "Treinador");
        api.post(CONEXAO + "/inicio", admin, Map.of(), 403);
        api.post(CONEXAO + "/cadastro", admin, pedidoDoCadastro(state), 403);
        api.post("/whatsapp/conversas/historico", admin, Map.of(), 403);
    }

    @Test
    void historicoForaDeOrdemEntraSemDuplicarENemVirarNaoLida() throws Exception {
        cadastrar();
        fila.rodar();
        long ontem = Instant.now().minusSeconds(90_000).getEpochSecond();
        String primeira = wamid();
        String midia = wamid();
        historico(1, 66, List.of(conversaAntiga(CONTATO, List.of(texto(EMPRESA, wamid(), ontem + 60, "resposta ficticia"),
                Map.of("from", CONTATO, "id", midia, "timestamp", String.valueOf(ontem + 120), "type", "media_placeholder")))));
        historico(0, 33, List.of(conversaAntiga(CONTATO, List.of(texto(CONTATO, primeira, ontem, "primeira ficticia")))));
        fila.rodar();
        assertThat(estado().path("situacao").asString()).isEqualTo("TRAZENDO");
        assertThat(estado().path("progresso").asInt()).isEqualTo(66);
        assertThat(estado().path("fase").asInt()).isEqualTo(1);

        // A mídia recente chega depois, e o bloco repetido não duplica.
        aviso("history", Map.of("messages", List.of(Map.of("from", CONTATO, "id", midia, "timestamp", String.valueOf(ontem + 120),
                "type", "image", "image", Map.of("id", idDaMeta(), "mime_type", "image/jpeg")))));
        historico(2, 100, List.of(conversaAntiga(CONTATO, List.of(texto(CONTATO, primeira, ontem, "primeira ficticia")))));
        fila.rodar();

        assertThat(estado().path("situacao").asString()).isEqualTo("CONCLUIDA");
        assertThat(estado().path("conversas").asInt()).isEqualTo(1);
        assertThat(eventos()).isZero();
        JsonNode conversa = unicaConversa();
        assertThat(conversa.path("naoLidas").asInt()).isZero();
        assertThat(conversa.hasNonNull("respostaLivreAte")).isFalse();
        JsonNode lista = mensagens(conversa.path("id").asString());
        assertThat(lista).hasSize(3);
        assertThat(lista.valueStream().map(m -> m.path("tipo").asString())).containsExactly("TEXTO", "TEXTO", "IMAGEM");
        assertThat(lista.valueStream().map(m -> m.path("importada").asBoolean())).containsOnly(true);

        // Os contatos do celular dão nome à conversa que já existe.
        aviso("smb_app_state_sync", Map.of("state_sync", List.of(Map.of("type", "contact", "action", "add",
                "contact", Map.of("full_name", "Contato Fictício", "phone_number", CONTATO)))));
        fila.rodar();
        assertThat(unicaConversa().path("nome").asString()).isEqualTo("Contato Fictício");
        assertThat(estado().path("contatos").asInt()).isEqualTo(1);
    }

    /** Reinício no meio (o mesmo bloco de novo) e a mensagem importada que a Meta ainda entrega ao vivo. */
    @Test
    void historicoRepetidoNaoDuplicaEOQueChegaAoVivoContaComoNaoLido() throws Exception {
        cadastrar();
        fila.rodar();
        // Um pouco à frente: o servidor corta no agora, e assim fica depois da conexão (a Meta manda segundos inteiros).
        long hora = Instant.now().getEpochSecond() + 5;
        String id = wamid();
        List<Map<String, Object>> bloco = List.of(conversaAntiga(CONTATO, List.of(texto(CONTATO, id, hora, "nova ficticia"))));
        historico(0, 33, bloco);
        fila.rodar();
        historico(0, 33, bloco);
        fila.rodar();
        assertThat(estado().path("conversas").asInt()).isEqualTo(1);

        aviso("messages", Map.of("messages", List.of(Map.of("from", CONTATO, "id", id, "timestamp", String.valueOf(hora),
                "type", "text", "text", Map.of("body", "nova ficticia")))));
        fila.rodar();
        JsonNode conversa = unicaConversa();
        assertThat(conversa.path("naoLidas").asInt()).isEqualTo(1);
        assertThat(conversa.hasNonNull("respostaLivreAte")).isTrue();
        assertThat(mensagens(conversa.path("id").asString())).hasSize(1);
    }

    @Test
    void recusaDoCelularAparecEHistoricoNaoPedidoENaoEntra() throws Exception {
        numero = idDaMeta();
        META.numeroNaConta(numero, "+55 45 90000-1234");
        api.put(CONEXAO, admin, Map.of("phoneNumberId", numero, "wabaId", idDaMeta(), "accessToken", token), 200);
        historico(0, 33, List.of(conversaAntiga(CONTATO, List.of(texto(CONTATO, wamid(), 1_700_000_000L, "ficticia")))));
        fila.rodar();
        assertThat(api.get("/whatsapp/conversas", admin, 200).path("conversas")).isEmpty();
        assertThat(estado().path("situacao").asString()).isEqualTo("NENHUMA");

        api.post("/whatsapp/conversas/historico", admin, Map.of(), 200);
        fila.rodar();
        aviso("history", Map.of("history", List.of(Map.of("errors", List.of(Map.of("code", 2593109))))));
        fila.rodar();
        assertThat(estado().path("situacao").asString()).isEqualTo("RECUSADA");
    }

    /** A anonimização tira do que ainda não foi aplicado também as conversas antigas daquela pessoa. */
    @Test
    void anonimizarTiraAPessoaDoHistoricoQueEsperaNaCaixa() throws Exception {
        cadastrar();
        fila.rodar();
        String nome = "Aluno Fictício Historico " + UUID.randomUUID();
        AlunoDeTeste aluno = alunoComTelefone(admin, nome);
        historico(0, 100, List.of(
                conversaAntiga(aluno.destino(), List.of(texto(aluno.destino(), wamid(), 1_700_000_000L, "sai ficticio"))),
                conversaAntiga(CONTATO, List.of(texto(CONTATO, wamid(), 1_700_000_000L, "fica ficticio")))));

        api.patch("/alunos/" + aluno.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno.id() + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
        fila.rodar();

        assertThat(unicaConversa().path("telefone").asString()).contains("0001");
        assertThat(estado().path("situacao").asString()).isEqualTo("CONCLUIDA");
    }

    private static Map<String, Object> antiga(String telefone) {
        return conversaAntiga(telefone, List.of(texto(telefone, wamid(), 1_700_000_000L, "antiga ficticia")));
    }

    /** {@code para} nulo: a Meta não disse o destinatário. */
    private static Map<String, Object> fotoDaEmpresa(String para) {
        Map<String, Object> foto = new LinkedHashMap<>(Map.of("from", EMPRESA, "id", wamid(), "timestamp", "1700000100",
                "type", "image", "image", Map.of("id", idDaMeta(), "mime_type", "image/jpeg")));
        if (para != null) {
            foto.put("to", para);
        }
        return foto;
    }

    @Test
    void midiaAvulsaDaEmpresaVaiParaAConversaDoDestinatario() throws Exception {
        cadastrar();
        fila.rodar();
        aviso("history", Map.of("messages", List.of(fotoDaEmpresa(CONTATO), fotoDaEmpresa(null))));
        fila.rodar();
        historico(0, 100, List.of(antiga(CONTATO)));
        fila.rodar();
        assertThat(mensagens(unicaConversa().path("id").asString())).hasSize(2);
    }

    @Test
    void historicoDeQuemFoiRemovidoNaoVolta() throws Exception {
        cadastrar();
        fila.rodar();
        String nome = "Aluno Fictício Removido " + UUID.randomUUID();
        AlunoDeTeste aluno = alunoComTelefone(admin, nome);
        api.patch("/alunos/" + aluno.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno.id() + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
        AlunoDeTeste segundo = alunoComTelefone(admin, "Aluno Fictício Removido " + UUID.randomUUID());
        api.post("/aluno/conta/excluir", segundo.login(), Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);

        // Sem o nono dígito e com outro DDD (mesmo final de 8): nenhum dos dois entra.
        String semNono = aluno.destino().substring(0, 4) + aluno.destino().substring(5);
        String outroDdd = "5511" + aluno.destino().substring(4);
        historico(0, 33, List.of(antiga(semNono), antiga(outroDdd), antiga(segundo.destino()), antiga(CONTATO)));
        fila.rodar();
        assertThat(unicaConversa().path("telefone").asString()).contains("0001");
        // Mídia que a empresa mandou ao removido: não volta nem vira conversa com o número da empresa.
        aviso("history", Map.of("messages", List.of(fotoDaEmpresa(aluno.destino()))));
        fila.rodar();
        unicaConversa();

        api.delete("/whatsapp/conversas/" + unicaConversa().path("id").asString(), admin, 204);
        historico(1, 100, List.of(antiga(CONTATO)));
        fila.rodar();
        aviso("smb_app_state_sync", Map.of("state_sync", List.of(Map.of("type", "contact", "action", "add",
                "contact", Map.of("full_name", "Contato Fictício", "phone_number", CONTATO)))));
        fila.rodar();
        assertThat(api.get("/whatsapp/conversas", admin, 200).path("conversas")).isEmpty();
        assertThat(estado().path("contatos").asInt()).isZero();
        // Só o hash fica.
        assertThat(jdbc.queryForList("select marca from whatsapp_conversas_removido where consultoria_id = ?", String.class,
                consultoriaDe(admin))).isNotEmpty().allMatch(m -> m.matches("[0-9a-f]{64}"));
    }

    @Test
    void respostasProntasSaoDaConsultoriaEDeQuemResponde() throws Exception {
        String rota = "/whatsapp/conversas/respostas";
        JsonNode criada = api.post(rota, admin, Map.of("titulo", "Boas-vindas", "texto", "Oi {primeiro_nome}!"), 200);
        String uma = rota + "/" + criada.path("id").asString();
        assertThat(api.get(rota, admin, 200)).hasSize(1);
        JsonNode alterada = api.put(uma, admin,
                Map.of("titulo", "Olá", "texto", "Oi!", "versao", criada.path("versao").asLong()), 200);
        assertThat(alterada.path("titulo").asString()).isEqualTo("Olá");
        api.put(uma, admin, Map.of("titulo", "Velha", "texto", "Oi!", "versao", criada.path("versao").asLong()), 409);

        JsonNode outro = novaConsultoria();
        assertThat(api.get(rota, outro, 200)).isEmpty();
        api.put(uma, outro, Map.of("titulo", "X", "texto", "Y", "versao", 0), 404);
        api.delete(uma, outro, 404);
        api.get(rota, alunoComTelefone(admin, "Aluno Fictício " + UUID.randomUUID()).login(), 403);

        api.delete(uma, admin, 204);
        assertThat(api.get(rota, admin, 200)).isEmpty();
    }

    @Test
    void modeloAprovadoSaiForaDaJanelaComTodosOsCamposPreenchidos() throws Exception {
        META.responder("/message_templates", 200, "{\"data\":["
                + "{\"name\":\"retomar\",\"language\":\"pt_BR\",\"status\":\"APPROVED\",\"category\":\"UTILITY\","
                + "\"components\":[{\"type\":\"BODY\",\"text\":\"Oi {{1}}, tudo bem?\"}]},"
                + "{\"name\":\"pendente\",\"language\":\"pt_BR\",\"status\":\"PENDING\",\"components\":[{\"type\":\"BODY\",\"text\":\"x\"}]},"
                + "{\"name\":\"com_foto\",\"language\":\"pt_BR\",\"status\":\"APPROVED\",\"components\":["
                + "{\"type\":\"HEADER\",\"format\":\"IMAGE\"},{\"type\":\"BODY\",\"text\":\"x\"}]}]}");
        cadastrar();
        fila.rodar();
        historico(0, 100, List.of(conversaAntiga(CONTATO, List.of(texto(CONTATO, wamid(), 1_700_000_000L, "antiga ficticia")))));
        fila.rodar();
        String conversa = "/whatsapp/conversas/" + unicaConversa().path("id").asString();

        JsonNode modelos = api.get("/whatsapp/conversas/modelos", admin, 200);
        assertThat(modelos).hasSize(1);
        assertThat(modelos.get(0).path("variaveis").asInt()).isEqualTo(1);
        api.post(conversa + "/mensagens", admin, Map.of("idDoAparelho", UUID.randomUUID(), "texto", "oi"), 409);

        UUID idDoAparelho = UUID.randomUUID();
        Map<String, Object> pedido = Map.of("idDoAparelho", idDoAparelho, "nome", "retomar", "idioma", "pt_BR",
                "variaveis", List.of("Maria"));
        api.post(conversa + "/modelos", admin, Map.of("idDoAparelho", UUID.randomUUID(), "nome", "retomar", "idioma", "pt_BR",
                "variaveis", List.of(" ")), 422);
        api.post(conversa + "/modelos", novaConsultoria(), pedido, 404);
        JsonNode enviada = api.post(conversa + "/modelos", admin, pedido, 200);
        assertThat(enviada.path("tipo").asString()).isEqualTo("MODELO");
        assertThat(enviada.path("texto").asString()).isEqualTo("Oi Maria, tudo bem?");
        assertThat(api.post(conversa + "/modelos", admin, pedido, 200).path("id")).isEqualTo(enviada.path("id"));

        fila.rodar();
        assertThat(META.enviosDe(token).stream().filter(c -> c.caminho().endsWith("/messages")))
                .singleElement().satisfies(c -> assertThat(c.corpo()).contains("\"retomar\"").contains("Maria"));
    }
}
