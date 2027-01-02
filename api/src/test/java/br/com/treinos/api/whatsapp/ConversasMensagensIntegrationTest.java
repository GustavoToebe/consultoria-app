package br.com.treinos.api.whatsapp;

import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conversas.ConversasDaFila;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Receber e responder texto (Mensagens, PR 2) com a Meta de mentira: repetido, fora de ordem e desconhecido não duplicam nem
 * derrubam; texto cifrado no banco e fora do log; resultado incerto nunca reenvia sozinho; sem cadastro só o dono vê; só aluno é
 * ligado sozinho (inscrição é sugestão que o dono confirma); consultoria suspensa não guarda nada; anonimizar,
 * "Excluir minha conta", exportar e desativar o dono.
 */
@ExtendWith(OutputCaptureExtension.class)
class ConversasMensagensIntegrationTest extends WhatsAppIntegrationTestBase {

    private static final String SEGREDO = "Texto ficticio que nao pode vazar";

    @Autowired private ConversasDaFila fila;

    private String numero;

    private void ligar() throws Exception {
        numero = idDaMeta();
        META.numeroNaConta(numero, "+55 45 90000-1234");
        api.put("/whatsapp/conversas/conexao", admin, Map.of("phoneNumberId", numero, "wabaId", idDaMeta(), "accessToken", token), 200);
    }

    private static String wamid() {
        return "wamid." + UUID.randomUUID().toString().replace("-", "");
    }

    private static String telefoneQualquer() {
        return "554598" + ThreadLocalRandom.current().nextInt(1_000_000, 9_999_999);
    }

    /** Como a Meta costuma mandar o número brasileiro: sem o nono dígito. */
    private static String semONono(String destino) {
        return destino.substring(0, 4) + destino.substring(5);
    }

    private static Map<String, Object> mensagem(String de, String id, long hora, String tipo, Object conteudo) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("from", de);
        m.put("id", id);
        m.put("timestamp", String.valueOf(hora));
        m.put("type", tipo);
        m.put(tipo, conteudo);
        return m;
    }

    private static Map<String, Object> texto(String de, String id, String corpo) {
        return mensagem(de, id, Instant.now().getEpochSecond(), "text", Map.of("body", corpo));
    }

    private void aviso(String campo, String doNumero, Map<String, Object> resto) throws Exception {
        Map<String, Object> valor = new LinkedHashMap<>(resto);
        valor.put("messaging_product", "whatsapp");
        valor.put("metadata", Map.of("phone_number_id", doNumero));
        assertThat(avisar(json.writeValueAsString(Map.of("object", "whatsapp_business_account", "entry",
                List.of(Map.of("id", "1", "changes", List.of(Map.of("field", campo, "value", valor)))))))).isEqualTo(200);
    }

    private void receber(Map<String, Object> mensagem) throws Exception {
        aviso("messages", numero, Map.of("messages", List.of(mensagem)));
    }

    private void status(String idMeta, String situacao) throws Exception {
        aviso("messages", numero, Map.of("statuses", List.of(Map.of("id", idMeta, "status", situacao))));
    }

    private List<JsonNode> conversas(JsonNode quem) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/whatsapp/conversas", quem, 200).path("conversas").forEach(lista::add);
        return lista;
    }

    private List<JsonNode> mensagens(String conversa) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/whatsapp/conversas/" + conversa + "/mensagens", admin, 200).path("mensagens").forEach(lista::add);
        return lista;
    }

    private void avisoComContatos(List<Map<String, Object>> contatos, List<Map<String, Object>> mensagens) throws Exception {
        aviso("messages", numero, Map.of("contacts", contatos, "messages", mensagens));
    }

    private JsonNode enviar(String conversa, String corpo, int esperado) throws Exception {
        return api.post("/whatsapp/conversas/" + conversa + "/mensagens", admin,
                Map.of("idDoAparelho", UUID.randomUUID(), "texto", corpo), esperado);
    }

    private JsonNode mensagemDe(String conversa, JsonNode enviada) throws Exception {
        return mensagens(conversa).stream().filter(m -> m.path("id").equals(enviada.path("id"))).findFirst().orElseThrow();
    }

    private List<MetaFalsa.Chamada> saidas() {
        return META.enviosDe(token).stream().filter(c -> c.caminho().endsWith("/messages")).toList();
    }

    private int linhas(String tabela, UUID consultoria) {
        return jdbc.queryForObject("select count(*) from " + tabela + " where consultoria_id = ?", Integer.class, consultoria);
    }

    private JsonNode membro(boolean soProprios, String... permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", Set.of(permissoes),
                "soAlunosProprios", soProprios), 200).path("id").asString();
        return entrar(perfil);
    }

    private JsonNode outroAdministrador() throws Exception {
        return entrar(perfilAdministrador());
    }

    private String perfilAdministrador() {
        return jdbc.queryForObject("select id::text from perfil where consultoria_id = ? and nome = 'Administrador'", String.class,
                consultoriaDe(admin));
    }

    private JsonNode entrar(String perfil) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void recebeListaERespondeSemDuplicarNemVazar(CapturedOutput saida) throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        AlunoDeTeste aluno = alunoComTelefone(admin, "Aluno Fictício Caixa " + UUID.randomUUID());
        String de = semONono(aluno.destino());
        String entrada = wamid();

        receber(texto(de, entrada, SEGREDO));
        receber(texto(de, entrada, SEGREDO));
        receber(mensagem(de, wamid(), Instant.now().minusSeconds(3600).getEpochSecond(), "text", Map.of("body", "antiga")));
        String desconhecido = idDaMeta();
        aviso("messages", desconhecido, Map.of("messages", List.of(texto(de, wamid(), SEGREDO))));

        assertThat(jdbc.queryForObject("select count(*) from whatsapp_conversas_evento where phone_number_id = ?", Integer.class,
                desconhecido)).isZero();
        assertThat(jdbc.queryForList("select corpo_cifrado from whatsapp_conversas_evento where consultoria_id = ?", String.class,
                consultoria)).hasSize(3).allSatisfy(c -> assertThat(c).doesNotContain(SEGREDO).doesNotContain(de));
        fila.rodar();
        assertThat(linhas("whatsapp_conversas_evento", consultoria)).isZero();

        List<JsonNode> lista = conversas(admin);
        assertThat(lista).hasSize(1);
        JsonNode conversa = lista.getFirst();
        String id = conversa.path("id").asString();
        assertThat(conversa.path("vinculo").asString()).isEqualTo("ALUNO");
        assertThat(conversa.path("alunoId").asString()).isEqualTo(aluno.id().toString());
        assertThat(conversa.path("naoLidas").asInt()).isEqualTo(1);
        assertThat(conversa.path("previa").path("texto").asString()).isEqualTo(SEGREDO);
        assertThat(conversa.path("respostaLivreAte").asString()).isNotBlank();
        assertThat(mensagens(id)).hasSize(1);
        assertThat(api.get("/whatsapp/conversas?filtro=NAO_LIDAS", admin, 200).path("conversas")).hasSize(1);
        assertThat(api.get("/whatsapp/conversas?filtro=ALUNOS", admin, 200).path("conversas")).hasSize(1);
        assertThat(api.get("/whatsapp/conversas?filtro=SEM_CADASTRO", admin, 200).path("conversas")).isEmpty();
        assertThat(api.get("/whatsapp/conversas?filtro=INTERESSADOS", admin, 200).path("conversas")).isEmpty();
        api.get("/whatsapp/conversas?cursor=torto", admin, 422);
        assertThat(api.post("/whatsapp/conversas/buscar", admin, Map.of("termo", "caixa"), 200).path("conversas")).hasSize(1);
        assertThat(api.post("/whatsapp/conversas/buscar", admin, Map.of("termo", "%%%"), 200).path("conversas")).isEmpty();
        api.put("/whatsapp/conversas/" + id + "/lida", admin, null, 204);
        assertThat(api.get("/whatsapp/conversas/contadores", admin, 200).path("naoLidas").asInt()).isZero();

        String citada = mensagens(id).getFirst().path("id").asString();
        Map<String, Object> pedido = Map.of("idDoAparelho", UUID.randomUUID(), "texto", "Resposta ficticia", "respondeA", citada);
        JsonNode enviada = api.post("/whatsapp/conversas/" + id + "/mensagens", admin, pedido, 200);
        assertThat(enviada.path("situacao").asString()).isEqualTo("ENVIANDO");
        assertThat(api.post("/whatsapp/conversas/" + id + "/mensagens", admin, pedido, 200).path("id")).isEqualTo(enviada.path("id"));
        String desde = api.get("/whatsapp/conversas/" + id + "/mensagens", admin, 200).path("sincronizadoAte").asString();
        fila.rodar();
        fila.rodar();
        assertThat(saidas()).hasSize(1);
        assertThat(saidas().getFirst().para()).isEqualTo(de);
        assertThat(saidas().getFirst().corpo()).contains("Resposta ficticia").contains(entrada);
        assertThat(mensagemDe(id, enviada).path("situacao").asString()).isEqualTo("ENVIADA");
        assertThat(mensagemDe(id, enviada).path("respondeA").asString()).isEqualTo(citada);
        assertThat(api.get("/whatsapp/conversas/" + id + "/mensagens?depois=" + desde, admin, 200).path("mensagens").toString())
                .contains(enviada.path("id").asString());

        String saiu = jdbc.queryForObject("select id_meta from whatsapp_mensagem where id = ?::uuid", String.class,
                enviada.path("id").asString());
        status(saiu, "read");
        status(saiu, "delivered");
        fila.rodar();
        assertThat(mensagemDe(id, enviada).path("situacao").asString()).isEqualTo("LIDA");
        assertThat(api.get("/whatsapp/conversas/situacao", admin, 200).path("usoDoMes").path("enviadas").asInt()).isEqualTo(1);

        // Pelo celular (eco), editada, apagada, apagada antes da original e quem não mandou tentando apagar.
        String doCelular = wamid();
        Map<String, Object> eco = texto("5545900001234", doCelular, "Do celular ficticio");
        eco.put("to", de);
        aviso("smb_message_echoes", numero, Map.of("message_echoes", List.of(eco)));
        receber(mensagem(de, wamid(), Instant.now().getEpochSecond(), "edit",
                Map.of("original_message_id", entrada, "message", Map.of("type", "text", "text", Map.of("body", "Editada ficticia")))));
        String atrasada = wamid();
        receber(mensagem(de, wamid(), Instant.now().getEpochSecond(), "revoke", Map.of("original_message_id", atrasada)));
        receber(texto(de, atrasada, SEGREDO));
        receber(mensagem(de, wamid(), Instant.now().getEpochSecond(), "revoke", Map.of("original_message_id", saiu)));
        fila.rodar();
        List<JsonNode> todas = mensagens(id);
        assertThat(todas).extracting(m -> m.path("origem").asString()).containsExactlyInAnyOrder("CONTATO", "CONTATO", "APP", "CELULAR");
        assertThat(mensagemDe(id, enviada).path("apagadaEm").isNull()).isTrue();
        assertThat(todas).anySatisfy(m -> {
            assertThat(m.path("texto").asString()).isEqualTo("Editada ficticia");
            assertThat(m.path("editadaEm").isNull()).isFalse();
        });
        assertThat(todas).anySatisfy(m -> {
            assertThat(m.path("apagadaEm").isNull()).isFalse();
            assertThat(m.path("texto").isNull()).isTrue();
        });
        api.put("/whatsapp/conversas/" + id + "/arquivada", admin, Map.of("arquivada", true), 204);
        assertThat(conversas(admin)).isEmpty();

        // O corpo grande (até 3 MB) entra com as conversas ligadas.
        aviso("messages", numero, Map.of("sobra", "a".repeat(1536 * 1024)));
        fila.rodar();
        // As outras rotas seguem no limite geral de 1 MiB.
        api.post("/whatsapp/conversas/buscar", admin, Map.of("termo", "a".repeat(1100 * 1024)), 413);

        assertThat(jdbc.queryForList("select texto_cifrado from whatsapp_mensagem where consultoria_id = ? and texto_cifrado is not null",
                String.class, consultoria)).isNotEmpty().allSatisfy(t -> assertThat(t).doesNotContain("ficticia").doesNotContain(SEGREDO));
        for (String segredo : new String[] {SEGREDO, "Resposta ficticia", "Editada ficticia", de, token}) {
            assertThat(saida.getAll()).doesNotContain(segredo);
            assertThat(jdbc.queryForObject("select count(*) from auditoria a where a.consultoria_id = ? and a::text like ?",
                    Integer.class, consultoria, "%" + segredo + "%")).isZero();
        }
    }

    @Test
    void quemVeCadaConversa() throws Exception {
        ligar();
        AlunoDeTeste aluno = alunoComTelefone(admin, "Aluno Fictício Visível " + UUID.randomUUID());
        AlunoDeTeste repetido = alunoComTelefone(admin, "Aluno Fictício Repetido " + UUID.randomUUID());
        api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Gêmeo " + UUID.randomUUID(), "telefone", repetido.telefone()), 200);
        receber(texto(aluno.destino(), wamid(), "do aluno"));
        receber(texto(repetido.destino(), wamid(), "de dois cadastros"));
        receber(texto(telefoneQualquer(), wamid(), "sem cadastro"));
        fila.rodar();

        assertThat(conversas(admin)).hasSize(3);
        assertThat(api.get("/whatsapp/conversas?filtro=SEM_CADASTRO", admin, 200).path("conversas")).hasSize(2);
        String doAluno = api.get("/whatsapp/conversas?filtro=ALUNOS", admin, 200).path("conversas").get(0).path("id").asString();
        String semCadastro = api.get("/whatsapp/conversas?filtro=SEM_CADASTRO", admin, 200).path("conversas").get(0).path("id").asString();

        JsonNode segundo = outroAdministrador();
        assertThat(conversas(segundo)).hasSize(1);
        api.get("/whatsapp/conversas/" + semCadastro, segundo, 404);
        api.get("/whatsapp/conversas/" + semCadastro + "/mensagens", segundo, 404);
        assertThat(api.get("/whatsapp/conversas/contadores", segundo, 200).path("naoLidas").asInt()).isEqualTo(1);

        api.get("/whatsapp/conversas", membro(false, "ALUNO_LER"), 403);
        api.get("/whatsapp/conversas", aluno.login(), 403);
        JsonNode soVe = membro(false, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER");
        assertThat(conversas(soVe)).hasSize(1);
        api.post("/whatsapp/conversas/" + doAluno + "/mensagens", soVe,
                Map.of("idDoAparelho", UUID.randomUUID(), "texto", "oi"), 403);
        api.put("/whatsapp/conversas/" + doAluno + "/arquivada", soVe, Map.of("arquivada", true), 403);

        JsonNode proprios = membro(true, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER", "WHATSAPP_CONVERSAS_RESPONDER");
        assertThat(conversas(proprios)).isEmpty();
        api.get("/whatsapp/conversas/" + doAluno, proprios, 404);
        api.post("/whatsapp/conversas/" + doAluno + "/mensagens", proprios,
                Map.of("idDoAparelho", UUID.randomUUID(), "texto", "oi"), 404);
        jdbc.update("update aluno set responsavel_id = ?::uuid where id = ?", proprios.path("usuario").path("id").asString(), aluno.id());
        assertThat(conversas(proprios)).hasSize(1);
        api.get("/whatsapp/conversas/" + doAluno, proprios, 200);

        JsonNode outro = novaConsultoria();
        assertThat(conversas(outro)).isEmpty();
        api.get("/whatsapp/conversas/" + doAluno, outro, 404);
        api.get("/whatsapp/conversas/" + doAluno + "/mensagens", outro, 404);
        api.put("/whatsapp/conversas/" + doAluno + "/lida", outro, null, 404);
        enviarComo(outro, doAluno, 404);
    }

    private void enviarComo(JsonNode quem, String conversa, int esperado) throws Exception {
        api.post("/whatsapp/conversas/" + conversa + "/mensagens", quem,
                Map.of("idDoAparelho", UUID.randomUUID(), "texto", "oi"), esperado);
    }

    @Test
    void resultadoIncertoNaoReenviaSozinhoEAJanelaFecha() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        receber(texto(telefoneQualquer(), wamid(), "oi"));
        fila.rodar();
        String id = conversas(admin).getFirst().path("id").asString();

        META.modo(MetaFalsa.Modo.LENTO);
        JsonNode incerta = enviar(id, "um", 200);
        fila.rodar();
        fila.rodar();
        assertThat(mensagemDe(id, incerta).path("situacao").asString()).isEqualTo("CONFERIR");
        assertThat(saidas()).hasSize(1);
        META.modo(MetaFalsa.Modo.OK);
        Thread.sleep(1_500); // a Meta de mentira atende um por vez: deixa o pedido lento terminar
        api.post("/whatsapp/conversas/" + id + "/mensagens/" + incerta.path("id").asString() + "/reenviar", admin, null, 200);
        fila.rodar();
        assertThat(mensagemDe(id, incerta).path("situacao").asString()).isEqualTo("ENVIADA");
        assertThat(saidas()).hasSize(2);

        // Cabeçalhos na hora e corpo que não chega: o tempo máximo vale para a chamada inteira.
        META.modo(MetaFalsa.Modo.CORPO_LENTO);
        JsonNode semCorpo = enviar(id, "corpo lento", 200);
        fila.rodar();
        assertThat(mensagemDe(id, semCorpo).path("situacao").asString()).isEqualTo("CONFERIR");
        META.modo(MetaFalsa.Modo.OK);
        Thread.sleep(1_500);

        META.modo(MetaFalsa.Modo.TOKEN_INVALIDO);
        JsonNode recusada = enviar(id, "dois", 200);
        fila.rodar();
        assertThat(mensagemDe(id, recusada).path("situacao").asString()).isEqualTo("NAO_ENVIADA");
        assertThat(mensagemDe(id, recusada).path("motivo").asString()).contains("190");

        // A Meta aceitou e depois disse que falhou: no reenvio, o status atrasado do primeiro envio não conta.
        String antigo = jdbc.queryForObject("select id_meta from whatsapp_mensagem where id = ?::uuid", String.class,
                incerta.path("id").asString());
        status(antigo, "failed");
        fila.rodar();
        assertThat(mensagemDe(id, incerta).path("situacao").asString()).isEqualTo("NAO_ENVIADA");
        api.post("/whatsapp/conversas/" + id + "/mensagens/" + incerta.path("id").asString() + "/reenviar", admin, null, 200);
        status(antigo, "sent");
        int antes = saidas().size();
        fila.rodar();
        assertThat(saidas()).hasSize(antes + 1);

        META.modo(MetaFalsa.Modo.LIMITE_DE_TAXA);
        JsonNode naFila = enviar(id, "três", 200);
        fila.rodar();
        assertThat(mensagemDe(id, naFila).path("situacao").asString()).isEqualTo("ENVIANDO");
        META.modo(MetaFalsa.Modo.OK);
        jdbc.update("update whatsapp_conversas_envio set proxima_em = now() where consultoria_id = ?", consultoria);
        fila.rodar();
        assertThat(mensagemDe(id, naFila).path("situacao").asString()).isEqualTo("ENVIADA");

        // O processo caiu com o envio começado: não repete.
        int ate = saidas().size();
        JsonNode interrompida = enviar(id, "quatro", 200);
        jdbc.update("update whatsapp_conversas_envio set iniciado_em = now() - interval '10 minutes' where consultoria_id = ?",
                consultoria);
        fila.rodar();
        assertThat(mensagemDe(id, interrompida).path("situacao").asString()).isEqualTo("CONFERIR");
        assertThat(saidas()).hasSize(ate);

        JsonNode tarde = enviar(id, "cinco", 200);
        jdbc.update("update whatsapp_conversa set ultima_recebida_em = now() - interval '25 hours' where id = ?::uuid", id);
        fila.rodar();
        assertThat(mensagemDe(id, tarde).path("motivo").asString()).isEqualTo("FORA_DA_JANELA");
        assertThat(saidas()).hasSize(ate);
        assertThat(enviar(id, "seis", 409).path("codigo").asString()).isEqualTo("WHATSAPP_FORA_DA_JANELA");
        api.delete("/whatsapp/conversas/conexao", admin, 204);
        assertThat(enviar(id, "sete", 409).path("codigo").asString()).isEqualTo("WHATSAPP_DESCONECTADO");
    }

    @Test
    void varioContatosNoMesmoAvisoEEdicaoAntesDaOriginal() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String a = telefoneQualquer();
        String b = telefoneQualquer();
        avisoComContatos(List.of(Map.of("wa_id", a, "profile", Map.of("name", "Fictício A")),
                        Map.of("wa_id", b, "profile", Map.of("name", "Fictícia B"))),
                List.of(texto(b, wamid(), "sou b"), texto(a, wamid(), "sou a")));
        // Editada antes da original: é a mensagem (abre a janela e fica não lida); a original depois é ignorada.
        String c = telefoneQualquer();
        String original = wamid();
        receber(mensagem(c, wamid(), Instant.now().getEpochSecond(), "edit",
                Map.of("original_message_id", original, "message", Map.of("type", "text", "text", Map.of("body", "editada")))));
        receber(texto(c, original, "antes da edição"));
        fila.rodar();
        assertThat(conversas(admin)).hasSize(3).allSatisfy(x -> {
            assertThat(x.path("naoLidas").asInt()).isEqualTo(1);
            assertThat(x.path("respostaLivreAte").isNull()).isFalse();
        });
        assertThat(conversas(admin)).anySatisfy(x -> {
            assertThat(x.path("telefone").asString()).isEqualTo(a);
            assertThat(x.path("nome").asString()).isEqualTo("Fictício A");
        }).anySatisfy(x -> {
            assertThat(x.path("telefone").asString()).isEqualTo(b);
            assertThat(x.path("nome").asString()).isEqualTo("Fictícia B");
        }).anySatisfy(x -> assertThat(x.path("previa").path("texto").asString()).isEqualTo("editada"));

        // A mesma pessoa primeiro só pelo id de usuário, depois só pelo telefone, depois com os dois.
        String usuario = "BR." + UUID.randomUUID();
        Map<String, Object> soId = texto(a, wamid(), "só o id");
        soId.remove("from");
        soId.put("from_user_id", usuario);
        receber(soId);
        String d = telefoneQualquer();
        receber(texto(d, wamid(), "só o telefone"));
        Map<String, Object> osDois = texto(d, wamid(), "os dois");
        osDois.put("from_user_id", usuario);
        receber(osDois);
        fila.rodar();
        assertThat(linhas("whatsapp_conversas_evento", consultoria)).isZero();
        assertThat(conversas(admin)).hasSize(5);
    }

    private static String celular(String ddd) {
        return "(45) " + ddd + ThreadLocalRandom.current().nextInt(100, 999) + "-" + ThreadLocalRandom.current().nextInt(1000, 9999);
    }

    private static String destino(String telefone) {
        return "55" + telefone.replaceAll("\\D", "");
    }

    private JsonNode inscrever(String telefone) throws Exception {
        return api.post("/inscricoes", admin, Map.of("pedidoId", UUID.randomUUID(),
                "nome", "Interessada Fictícia " + UUID.randomUUID(), "whatsapp", telefone), 201);
    }

    /** Uma mensagem daquele número; devolve o id da conversa dele. */
    private String escreveDe(String telefone) throws Exception {
        receber(texto(destino(telefone), wamid(), "quero saber"));
        fila.rodar();
        return conversas(admin).stream().filter(c -> c.path("telefone").asString().equals(destino(telefone))).findFirst()
                .orElseThrow().path("id").asString();
    }

    private JsonNode conversa(String id, JsonNode quem) throws Exception {
        return api.get("/whatsapp/conversas/" + id, quem, 200);
    }

    private JsonNode vincular(String id, JsonNode quem, JsonNode inscricao, int esperado) throws Exception {
        return api.put("/whatsapp/conversas/" + id + "/vinculo", quem, Map.of("inscricaoId", inscricao.path("id").asString()), esperado);
    }

    private String perfilNovo(boolean soProprios, String... permissoes) throws Exception {
        return api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", Set.of(permissoes),
                "soAlunosProprios", soProprios), 200).path("id").asString();
    }

    /** Troca o perfil do dono do número (a permissão vem do banco a cada pedido). */
    private void donoPassaA(String perfil) {
        jdbc.update("update usuario set perfil_id = ?::uuid where id = ?::uuid", perfil, admin.path("usuario").path("id").asString());
    }

    @Test
    void interessadoSoComInscricoesEViraAlunoNoAceite() throws Exception {
        ligar();
        String telefone = celular("98");
        JsonNode inscricao = inscrever(telefone);
        String id = escreveDe(telefone);

        assertThat(conversas(admin).getFirst().path("vinculo").asString()).isEqualTo("SEM_CADASTRO");
        assertThat(conversas(admin).getFirst().path("sugestoes")).isEmpty();
        JsonNode sugestao = conversa(id, admin).path("sugestoes").get(0);
        assertThat(sugestao.path("inscricaoId").asString()).isEqualTo(inscricao.path("id").asString());
        assertThat(sugestao.path("nome").asString()).startsWith("Interessada Fictícia");
        assertThat(sugestao.path("jaEhAluno").asBoolean()).isFalse();
        JsonNode segundo = outroAdministrador();
        assertThat(conversas(segundo)).isEmpty();
        vincular(id, segundo, inscricao, 404);
        vincular(id, novaConsultoria(), inscricao, 404);
        vincular(id, admin, inscrever(celular("94")), 404);

        JsonNode ligada = vincular(id, admin, inscricao, 200);
        assertThat(ligada.path("vinculo").asString()).isEqualTo("INTERESSADO");
        assertThat(ligada.path("inscricaoId").asString()).isEqualTo(inscricao.path("id").asString());
        assertThat(ligada.path("sugestoes")).isEmpty();
        vincular(id, admin, inscricao, 404);
        assertThat(auditorias(consultoriaDe(admin), "WHATSAPP_CONVERSA_VINCULADA")).isEqualTo(1);
        assertThat(conversas(segundo)).hasSize(1);
        assertThat(conversas(membro(false, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER"))).isEmpty();
        assertThat(conversas(membro(true, "ALUNO_LER", "INSCRICAO_LER", "WHATSAPP_CONVERSAS_VER"))).hasSize(1);

        api.post("/inscricoes/" + inscricao.path("id").asString() + "/aceitar", admin,
                Map.of("convidar", false, "versao", inscricao.path("versao").asLong(), "semCobranca", true), 200);
        assertThat(conversas(admin).getFirst().path("vinculo").asString()).isEqualTo("ALUNO");

        // "Aprovar aluno" em um passo também leva a conversa já confirmada.
        String outroTelefone = celular("97");
        JsonNode outra = inscrever(outroTelefone);
        String outraConversa = escreveDe(outroTelefone);
        vincular(outraConversa, admin, outra, 200);
        api.post("/inscricoes/" + outra.path("id").asString() + "/aprovar", admin,
                Map.of("versao", outra.path("versao").asLong(), "modoFinanceiro", "CORTESIA"), 200);
        assertThat(conversas(admin)).hasSize(2).allSatisfy(x -> assertThat(x.path("vinculo").asString()).isEqualTo("ALUNO"));
    }

    @Test
    void aceiteAntesDaConfirmacaoETravaDosProprios() throws Exception {
        ligar();
        String telefone = celular("93");
        JsonNode inscricao = inscrever(telefone);
        String id = escreveDe(telefone);
        String semInscricoes = perfilNovo(false, "ALUNO_LER", "WHATSAPP_CONVERSAS_VER", "WHATSAPP_CONVERSAS_RESPONDER");
        String soProprios = perfilNovo(true, "ALUNO_LER", "INSCRICAO_LER", "WHATSAPP_CONVERSAS_VER", "WHATSAPP_CONVERSAS_RESPONDER");
        api.post("/inscricoes/" + inscricao.path("id").asString() + "/aceitar", admin,
                Map.of("convidar", false, "versao", inscricao.path("versao").asLong(), "semCobranca", true), 200);
        UUID aluno = jdbc.queryForObject("select aluno_id from inscricao where id = ?::uuid", UUID.class, inscricao.path("id").asString());
        assertThat(conversa(id, admin).path("vinculo").asString()).isEqualTo("SEM_CADASTRO");
        assertThat(conversa(id, admin).path("sugestoes").get(0).path("jaEhAluno").asBoolean()).isTrue();

        donoPassaA(semInscricoes);
        assertThat(conversa(id, admin).path("sugestoes")).isEmpty();
        vincular(id, admin, inscricao, 403);

        donoPassaA(soProprios);
        jdbc.update("update aluno set responsavel_id = null where id = ?", aluno);
        assertThat(conversa(id, admin).path("sugestoes")).isEmpty();
        vincular(id, admin, inscricao, 404);
        jdbc.update("update aluno set responsavel_id = ?::uuid where id = ?", admin.path("usuario").path("id").asString(), aluno);
        JsonNode ligada = vincular(id, admin, inscricao, 200);
        assertThat(ligada.path("vinculo").asString()).isEqualTo("ALUNO");
        assertThat(ligada.path("alunoId").asString()).isEqualTo(aluno.toString());
    }

    @Test
    void alunoSeLigaSozinhoMesmoComInscricaoDoMesmoNumero() throws Exception {
        ligar();
        AlunoDeTeste aluno = alunoComTelefone(admin, "Aluno Fictício Inscrito " + UUID.randomUUID());
        inscrever(aluno.telefone());
        String id = escreveDe(aluno.telefone());
        assertThat(conversa(id, admin).path("vinculo").asString()).isEqualTo("ALUNO");
        assertThat(conversa(id, admin).path("sugestoes")).isEmpty();
    }

    @Test
    void numeroQueJaEDeAlunoNaoSugereInscricaoDeOutro() throws Exception {
        ligar();
        String telefone = celular("92");
        JsonNode inscricao = inscrever(telefone);
        String id = escreveDe(telefone);
        assertThat(conversa(id, admin).path("sugestoes")).hasSize(1);
        api.post("/alunos", admin, Map.of("nome", "Aluno Fictício À Mão " + UUID.randomUUID(), "telefone", telefone), 200);
        assertThat(conversa(id, admin).path("sugestoes")).isEmpty();
        vincular(id, admin, inscricao, 404);
        api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Gêmeo " + UUID.randomUUID(), "telefone", telefone), 200);
        assertThat(conversa(id, admin).path("sugestoes")).isEmpty();

        // O número já é de um aluno e chega pelo link público uma inscrição com ele, com outro nome.
        String outro = celular("91");
        String outraConversa = escreveDe(outro);
        api.post("/alunos", admin, Map.of("nome", "Aluno Fictício do Número " + UUID.randomUUID(), "telefone", outro), 200);
        String nome = "Outra Pessoa Fictícia " + UUID.randomUUID();
        inscreverPeloLink(nome, outro);
        String publica = jdbc.queryForObject("select id::text from inscricao where consultoria_id = ? and nome = ?", String.class,
                consultoriaDe(admin), nome);
        assertThat(conversa(outraConversa, admin).path("sugestoes")).isEmpty();
        api.put("/whatsapp/conversas/" + outraConversa + "/vinculo", admin, Map.of("inscricaoId", publica), 404);

        // O número saiu do cadastro do aluno, mas a inscrição aceita dele ainda conta: a de outra pessoa não é sugerida.
        String antigo = celular("90");
        JsonNode aceita = inscrever(antigo);
        String conversaAntiga = escreveDe(antigo);
        api.post("/inscricoes/" + aceita.path("id").asString() + "/aceitar", admin,
                Map.of("convidar", false, "versao", aceita.path("versao").asLong(), "semCobranca", true), 200);
        jdbc.update("update aluno set telefone_sem_acesso = null where id = (select aluno_id from inscricao where id = ?::uuid)",
                aceita.path("id").asString());
        JsonNode aberta = inscrever(antigo);
        assertThat(conversa(conversaAntiga, admin).path("sugestoes")).isEmpty();
        vincular(conversaAntiga, admin, aberta, 404);
    }

    private void inscreverPeloLink(String nome, String telefone) throws Exception {
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        Map<String, Object> link = new LinkedHashMap<>();
        link.put("aberta", true);
        link.put("responsavelId", admin.path("usuario").path("id").asString());
        link.put("texto", "");
        link.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        String codigo = api.put("/inscricoes/configuracao", admin, link, 200).path("codigo").asString();
        String versao = api.get("/publico/inscricoes/" + codigo, null, 200).path("perguntas").path("versaoId").asString();
        api.post("/publico/inscricoes/" + codigo, null, Map.of("nome", nome, "whatsapp", telefone,
                "email", ApiDeTeste.emailUnico("publica"), "objetivo", "Objetivo fictício", "questionarioVersaoId", versao,
                "respostas", Map.of("observacao", "Observação fictícia")), 202);
    }

    @Test
    void consultoriaSuspensaNaoEnviaPeloApp() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        receber(texto(telefoneQualquer(), wamid(), "oi"));
        fila.rodar();
        String id = conversas(admin).getFirst().path("id").asString();
        JsonNode naFila = enviar(id, "estava na fila", 200);
        direitos(consultoria, "BLOQUEADA", false);
        fila.rodar();
        assertThat(saidas()).isEmpty();
        assertThat(mensagemDe(id, naFila).path("situacao").asString()).isEqualTo("NAO_ENVIADA");
        assertThat(mensagemDe(id, naFila).path("motivo").asString()).isEqualTo("SUSPENSA");
        assertThat(enviar(id, "nova", 409).path("codigo").asString()).isEqualTo("WHATSAPP_CONSULTORIA_SUSPENSA");
        api.post("/whatsapp/conversas/" + id + "/mensagens/" + naFila.path("id").asString() + "/reenviar", admin, null, 409);
        assertThat(api.get("/whatsapp/conversas/situacao", admin, 200).path("situacao").asString()).isEqualTo("SUSPENSA");

        direitos(consultoria, "ATIVA", true);
        assertThat(api.get("/whatsapp/conversas/situacao", admin, 200).path("situacao").asString()).isEqualTo("CONECTADA");
        api.post("/whatsapp/conversas/" + id + "/mensagens/" + naFila.path("id").asString() + "/reenviar", admin, null, 200);
        fila.rodar();
        assertThat(saidas()).hasSize(1);
    }

    private void direitos(UUID consultoria, String situacao, boolean acessoLiberado) {
        jdbc.update("""
                insert into direitos_locais (consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo,
                    plano_nome, confirmado_em) values (?, ?, 1, ?, ?, 'PLANO_FICTICIO', 'Plano Fictício', now())
                on conflict (consultoria_id) do update set situacao = excluded.situacao, acesso_liberado = excluded.acesso_liberado""",
                consultoria, UUID.randomUUID(), situacao, acessoLiberado);
    }

    @Test
    void consultoriaSuspensaNaoGuardaOQueChega() throws Exception {
        ligar();
        UUID suspensa = consultoriaDe(admin);
        String doSuspenso = numero;
        JsonNode primeiro = admin;
        admin = novaConsultoria();
        token = tokenNovo();
        ligar();
        UUID ativa = consultoriaDe(admin);
        String doAtivo = numero;

        // O que já esperava na caixa quando a consultoria foi suspensa sai sem virar conversa.
        numero = doSuspenso;
        receber(texto(telefoneQualquer(), wamid(), "na caixa"));
        direitos(suspensa, "BLOQUEADA", false);
        receber(texto(telefoneQualquer(), wamid(), SEGREDO));
        assertThat(linhas("whatsapp_conversas_evento", suspensa)).isEqualTo(1);
        numero = doAtivo;
        receber(texto(telefoneQualquer(), wamid(), "da ativa"));
        assertThat(linhas("whatsapp_conversas_evento", ativa)).isEqualTo(1);
        fila.rodar();
        assertThat(linhas("whatsapp_conversas_evento", suspensa)).isZero();
        assertThat(linhas("whatsapp_conversa", suspensa)).isZero();
        assertThat(linhas("whatsapp_mensagem", suspensa)).isZero();
        assertThat(linhas("whatsapp_conversa", ativa)).isEqualTo(1);

        direitos(suspensa, "ATIVA", true);
        numero = doSuspenso;
        receber(texto(telefoneQualquer(), wamid(), "de volta"));
        fila.rodar();
        assertThat(conversas(primeiro)).hasSize(1);
    }

    @Test
    void conversaSemCadastroQueJaExisteContinuaSoDoDono() throws Exception {
        ligar();
        String telefone = "(45) 96" + ThreadLocalRandom.current().nextInt(100, 999) + "-"
                + ThreadLocalRandom.current().nextInt(1000, 9999);
        String destino = "55" + telefone.replaceAll("\\D", "");
        receber(texto(destino, wamid(), "antes do cadastro"));
        fila.rodar();
        api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Depois " + UUID.randomUUID(), "telefone", telefone), 200);
        receber(texto(destino, wamid(), "depois do cadastro"));
        fila.rodar();
        assertThat(conversas(admin)).hasSize(1).allSatisfy(x -> assertThat(x.path("vinculo").asString()).isEqualTo("SEM_CADASTRO"));
        assertThat(conversas(outroAdministrador())).isEmpty();
    }

    @Test
    void eventoQueFalhaEsperaCadaVezMaisESoVenceEmSeteDias() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        receber(texto(telefoneQualquer(), wamid(), "oi"));
        jdbc.update("update whatsapp_conversas_evento set corpo_cifrado = 'v1:conversas:AAAA:AAAA' where consultoria_id = ?", consultoria);
        fila.rodar();
        jdbc.update("update whatsapp_conversas_evento set tentativas = 30, proxima_em = now() where consultoria_id = ?", consultoria);
        fila.rodar();
        assertThat(jdbc.queryForObject("select count(*) from whatsapp_conversas_evento where consultoria_id = ? and tentativas = 31 "
                + "and proxima_em > now() + interval '50 minutes'", Integer.class, consultoria)).isEqualTo(1);
        jdbc.update("update whatsapp_conversas_evento set recebido_em = now() - interval '8 days' where consultoria_id = ?", consultoria);
        fila.rodar();
        assertThat(linhas("whatsapp_conversas_evento", consultoria)).isZero();
    }

    @Test
    void exportaAnonimizaEApagaNaExclusaoDaConta() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String nome = "Aluno Fictício Lgpd " + UUID.randomUUID();
        AlunoDeTeste um = alunoComTelefone(admin, nome);
        AlunoDeTeste dois = alunoComTelefone(admin, "Aluno Fictício Sai " + UUID.randomUUID());
        receber(texto(um.destino(), wamid(), SEGREDO));
        receber(texto(dois.destino(), wamid(), "outro"));
        fila.rodar();
        assertThat(linhas("whatsapp_conversa", consultoria)).isEqualTo(2);

        JsonNode exportado = api.get("/alunos/" + um.id() + "/exportacao", admin, 200).path("conversasDoWhatsApp").path("itens");
        assertThat(exportado).hasSize(1);
        assertThat(exportado.get(0).path("texto").asString()).isEqualTo(SEGREDO);

        api.patch("/alunos/" + um.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + um.id() + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
        assertThat(linhas("whatsapp_conversa", consultoria)).isEqualTo(1);
        api.post("/aluno/conta/excluir", dois.login(), Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        assertThat(linhas("whatsapp_conversa", consultoria)).isZero();
        assertThat(linhas("whatsapp_mensagem", consultoria)).isZero();

        // Sem vínculo (dois cadastros no mesmo número): achada pelo telefone, sai com a anonimização de um deles.
        String outroNome = "Aluno Fictício Telefone " + UUID.randomUUID();
        AlunoDeTeste tres = alunoComTelefone(admin, outroNome);
        api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Gêmeo " + UUID.randomUUID(), "telefone", tres.telefone()), 200);
        receber(texto(semONono(tres.destino()), wamid(), "sem vínculo"));
        fila.rodar();
        assertThat(conversas(admin).getFirst().path("vinculo").asString()).isEqualTo("SEM_CADASTRO");
        JsonNode deDoisCadastros = api.get("/alunos/" + tres.id() + "/exportacao", admin, 200);
        assertThat(deDoisCadastros.path("conversasDoWhatsApp").path("itens")).hasSize(1);
        assertThat(deDoisCadastros.path("secoesOmitidas").toString()).doesNotContain("conversasDoWhatsApp");
        api.patch("/alunos/" + tres.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + tres.id() + "/anonimizar", admin, Map.of("nomeConfirmado", outroNome), 200);
        assertThat(linhas("whatsapp_conversa", consultoria)).isZero();

        // Inscrição de outra pessoa com o mesmo telefone: não sai na exportação do aluno; a anonimização apaga (conservador).
        String telefone = "(45) 95" + ThreadLocalRandom.current().nextInt(100, 999) + "-"
                + ThreadLocalRandom.current().nextInt(1000, 9999);
        api.post("/inscricoes", admin, Map.of("pedidoId", UUID.randomUUID(), "nome", "Interessada Fictícia " + UUID.randomUUID(),
                "whatsapp", telefone), 201);
        receber(texto("55" + telefone.replaceAll("\\D", ""), wamid(), "de quem se inscreveu"));
        fila.rodar();
        String quartoNome = "Aluno Fictício Mesmo Número " + UUID.randomUUID();
        UUID quatro = UUID.fromString(api.post("/alunos", admin, Map.of("nome", quartoNome, "telefone", telefone), 200)
                .path("id").asString());
        JsonNode comRetida = api.get("/alunos/" + quatro + "/exportacao", admin, 200);
        assertThat(comRetida.path("conversasDoWhatsApp").path("itens")).isEmpty();
        assertThat(comRetida.path("secoesOmitidas").toString()).contains("conversasDoWhatsApp");
        api.patch("/alunos/" + quatro + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + quatro + "/anonimizar", admin, Map.of("nomeConfirmado", quartoNome), 200);
        assertThat(linhas("whatsapp_conversa", consultoria)).isZero();
    }

    @Test
    void anonimizarTiraDaCaixaSoOQueEDoAluno() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String nome = "Aluno Fictício Caixa " + UUID.randomUUID();
        AlunoDeTeste aluno = alunoComTelefone(admin, nome);
        String outro = telefoneQualquer();
        // O job ainda não rodou: um aviso só do aluno e outro com ele e mais uma pessoa.
        receber(texto(aluno.destino(), wamid(), SEGREDO));
        avisoComContatos(List.of(Map.of("wa_id", semONono(aluno.destino())), Map.of("wa_id", outro)),
                List.of(texto(semONono(aluno.destino()), wamid(), SEGREDO), texto(outro, wamid(), "de outra pessoa")));
        assertThat(linhas("whatsapp_conversas_evento", consultoria)).isEqualTo(2);

        api.patch("/alunos/" + aluno.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno.id() + "/anonimizar", admin, Map.of("nomeConfirmado", nome), 200);
        assertThat(linhas("whatsapp_conversas_evento", consultoria)).isEqualTo(1);
        fila.rodar();

        assertThat(conversas(admin)).singleElement()
                .satisfies(c -> assertThat(c.path("telefone").asString()).isEqualTo(outro));
        assertThat(linhas("whatsapp_mensagem", consultoria)).isEqualTo(1);
    }

    @Test
    void renovarOTokenDoMesmoNumeroNaoDescartaOQueEstavaNaCaixa() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String conta = jdbc.queryForObject("select waba_id from whatsapp_conversas_conexao where consultoria_id = ?", String.class,
                consultoria);
        jdbc.update("update whatsapp_conversas_conexao set conectada_em = now() - interval '1 hour', "
                + "recebe_desde = now() - interval '1 hour' where consultoria_id = ?", consultoria);
        long antes = Instant.now().minusSeconds(1800).getEpochSecond();
        receber(mensagem(telefoneQualquer(), wamid(), antes, "text", Map.of("body", "antes da renovação")));
        reconectar(conta);
        fila.rodar();
        assertThat(conversas(admin)).hasSize(1);

        // Desconectou e voltou: o que era de antes pode ser de quando o número era de outra consultoria.
        jdbc.update("update whatsapp_conversas_conexao set recebe_desde = now() - interval '1 hour' where consultoria_id = ?", consultoria);
        receber(mensagem(telefoneQualquer(), wamid(), antes, "text", Map.of("body", "antes da volta")));
        api.delete("/whatsapp/conversas/conexao", admin, 204);
        reconectar(conta);
        fila.rodar();
        assertThat(linhas("whatsapp_conversas_evento", consultoria)).isZero();
        assertThat(conversas(admin)).hasSize(1);
    }

    private void reconectar(String conta) throws Exception {
        long versao = api.get("/whatsapp/conversas/conexao", admin, 200).path("versao").asLong();
        api.put("/whatsapp/conversas/conexao", admin,
                Map.of("phoneNumberId", numero, "wabaId", conta, "accessToken", token, "versao", versao), 200);
    }

    @Test
    void envioParadoMaisDe15MinutosNaoSaiSozinho() throws Exception {
        ligar();
        receber(texto(telefoneQualquer(), wamid(), "oi"));
        fila.rodar();
        String id = conversas(admin).getFirst().path("id").asString();
        JsonNode velha = enviar(id, "ficou na fila", 200);
        jdbc.update("update whatsapp_conversas_envio set criado_em = now() - interval '16 minutes' where consultoria_id = ?",
                consultoriaDe(admin));
        fila.rodar();
        assertThat(mensagemDe(id, velha).path("situacao").asString()).isEqualTo("NAO_ENVIADA");
        assertThat(mensagemDe(id, velha).path("motivo").asString()).isEqualTo("DEMOROU");
        assertThat(saidas()).isEmpty();

        api.post("/whatsapp/conversas/" + id + "/mensagens/" + velha.path("id").asString() + "/reenviar", admin, null, 200);
        fila.rodar();
        assertThat(mensagemDe(id, velha).path("situacao").asString()).isEqualTo("ENVIADA");
        assertThat(saidas()).hasSize(1);
    }

    @Test
    void desativarODonoApagaOToken() throws Exception {
        ligar();
        JsonNode segundo = outroAdministrador();
        api.put("/usuarios/" + admin.path("usuario").path("id").asString(), segundo,
                Map.of("nome", "Dono fictício", "perfilId", perfilAdministrador(), "ativo", false), 200);
        Map<String, Object> linha = conversasDe(admin);
        assertThat(linha.get("situacao")).isEqualTo("DESCONECTADA");
        assertThat(linha.get("motivo")).isEqualTo("DONO_DESATIVADO");
        assertThat(linha.get("token_cifrado")).isNull();
    }

    @Test
    void semCadastroDeDonoDesativadoPassaAQuemReconectaOMesmoNumero() throws Exception {
        ligar();
        UUID consultoria = consultoriaDe(admin);
        String telefone = telefoneQualquer();
        receber(texto(telefone, wamid(), "oi"));
        fila.rodar();
        JsonNode segundo = outroAdministrador();

        // Outra consultoria com conversa antiga no MESMO número (fica livre ao desconectar), também de dono desativado.
        JsonNode outra = novaConsultoria();
        UUID deFora = UUID.fromString(outra.path("usuario").path("id").asString());
        UUID conversaDeFora = UUID.randomUUID();
        jdbc.update("insert into whatsapp_conversa (id, consultoria_id, phone_number_id, dono_id, contato_telefone) "
                + "values (?, ?, ?, ?, '5545900000009')", conversaDeFora, consultoriaDe(outra), numero, deFora);
        jdbc.update("update usuario set ativo = false where id = ?", deFora);

        // Dono ainda ativo: reconectar o mesmo número não entrega a conversa a outro Administrador.
        api.delete("/whatsapp/conversas/conexao", segundo, 204);
        conectarNumero(segundo, numero);
        assertThat(conversas(segundo)).isEmpty();

        api.put("/usuarios/" + admin.path("usuario").path("id").asString(), segundo,
                Map.of("nome", "Dono fictício", "perfilId", perfilAdministrador(), "ativo", false), 200);
        conectarNumero(segundo, idDaMeta());
        assertThat(conversas(segundo)).isEmpty();
        assertThat(auditorias(consultoria, "WHATSAPP_CONVERSAS_DONO_ALTERADO")).isZero();

        conectarNumero(segundo, numero);
        assertThat(conversas(segundo)).singleElement()
                .satisfies(c -> assertThat(c.path("telefone").asString()).isEqualTo(telefone));
        assertThat(auditorias(consultoria, "WHATSAPP_CONVERSAS_DONO_ALTERADO")).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from auditoria a where a.consultoria_id = ? and a::text like ?",
                Integer.class, consultoria, "%" + telefone + "%")).isZero();
        assertThat(jdbc.queryForObject("select dono_id from whatsapp_conversa where id = ?", UUID.class, conversaDeFora))
                .isEqualTo(deFora);
    }

    private void conectarNumero(JsonNode quem, String phoneNumberId) throws Exception {
        META.numeroNaConta(phoneNumberId, "+55 45 90000-1234");
        Map<String, Object> pedido = new LinkedHashMap<>();
        pedido.put("phoneNumberId", phoneNumberId);
        pedido.put("wabaId", idDaMeta());
        pedido.put("accessToken", token);
        JsonNode versao = api.get("/whatsapp/conversas/conexao", quem, 200).path("versao");
        if (versao.isNumber()) {
            pedido.put("versao", versao.asLong());
        }
        api.put("/whatsapp/conversas/conexao", quem, pedido, 200);
    }
}
