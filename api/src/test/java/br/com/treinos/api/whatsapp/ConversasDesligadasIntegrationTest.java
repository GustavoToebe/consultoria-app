package br.com.treinos.api.whatsapp;

import br.com.treinos.api.conversas.ConversasDaFila;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Avisos ligados e conversas desligadas, como será a produção quando só os avisos valerem: nada das conversas existe. */
class ConversasDesligadasIntegrationTest extends WhatsAppIntegrationTestBase {

    @Autowired private ConversasDaFila fila;
    @Autowired private WhatsAppDaFila avisos;

    @DynamicPropertySource
    static void semAsConversas(DynamicPropertyRegistry registry) {
        registry.add("treinos.whatsapp-conversas.habilitado", () -> "false");
    }

    @Test
    void eventoVencidoSaiDaCaixaMesmoComAChaveDesligada() {
        UUID consultoria = consultoriaDe(admin);
        for (String idade : new String[] {"8 days", "1 day"}) {
            jdbc.update("insert into whatsapp_conversas_evento (id, consultoria_id, phone_number_id, campo, corpo_cifrado, recebido_em) "
                    + "values (?, ?, '12345', 'messages', 'v1:conversas:AAAA:AAAA', now() - ?::interval)", UUID.randomUUID(), consultoria, idade);
        }
        try {
            fila.rodar();
            assertThat(jdbc.queryForList("select recebido_em > now() - interval '7 days' from whatsapp_conversas_evento "
                    + "where consultoria_id = ?", Boolean.class, consultoria)).containsExactly(true);
        } finally {
            jdbc.update("delete from whatsapp_conversas_evento where consultoria_id = ?", consultoria);
        }
    }

    @Test
    void euDizQueNaoRotasDao503EOAccountUpdateNaoMexeEmNada() throws Exception {
        JsonNode eu = api.get("/eu", admin, 200);
        assertThat(eu.path("whatsappHabilitado").asBoolean()).isTrue();
        assertThat(eu.path("whatsappConversasHabilitado").asBoolean()).isFalse();
        assertThat(api.get("/whatsapp/conversas/conexao", admin, 503).path("codigo").asString())
                .isEqualTo("WHATSAPP_CONVERSAS_INDISPONIVEL");
        api.put("/whatsapp/conversas/conexao", admin,
                Map.of("phoneNumberId", "12345", "wabaId", "67890", "accessToken", token), 503);
        api.delete("/whatsapp/conversas/conexao", admin, 503);
        api.post("/whatsapp/conversas/conexao/inicio", admin, Map.of(), 503);
        api.get("/whatsapp/conversas/historico", admin, 503);
        api.get("/whatsapp/conversas/respostas", admin, 503);
        api.get("/whatsapp/conversas/modelos", admin, 503);

        String conta = conexaoDeConversasNoBanco(admin);
        Map<String, Object> antes = conversasDe(admin);
        assertThat(avisar(contaAtualizada(conta, Instant.now().getEpochSecond(), "ACCOUNT_DELETED", ""))).isEqualTo(200);
        assertThat(conversasDe(admin)).isEqualTo(antes);
    }

    /** Com as conversas desligadas, o aviso segue como sempre, inclusive o envio agrupado de até 3 MB. */
    @Test
    void statusDoAvisoValeEOTetoContinuaDe3MiB() throws Exception {
        conectar(admin, token);
        modelo(admin, "COMPROMISSO_NOVO", "compromisso_novo");
        AlunoDeTeste aluno = alunoComTelefone(admin, "Aviso Fictício " + UUID.randomUUID());
        autorizar(aluno, true, 200);
        marcar(admin, aluno.id());
        avisos.rodar();

        String grande = "{\"enchimento\":\"" + "a".repeat(2 * 1024 * 1024) + "\",\"entry\":[{\"id\":\"1\",\"changes\":["
                + "{\"field\":\"messages\",\"value\":{\"statuses\":[{\"id\":\"" + envioDe(aluno.id()).get("id_externo")
                + "\",\"status\":\"read\"}]}}]}]}";
        assertThat(avisar(grande)).isEqualTo(200);
        assertThat(envioDe(aluno.id()).get("situacao")).isEqualTo("LIDO");
        assertThat(avisar("x".repeat(3 * 1024 * 1024 + 1))).isEqualTo(413);
    }
}
