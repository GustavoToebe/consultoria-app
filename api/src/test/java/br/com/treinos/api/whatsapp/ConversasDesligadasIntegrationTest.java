package br.com.treinos.api.whatsapp;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Avisos ligados e conversas desligadas, como será a produção quando só os avisos valerem: nada das conversas existe. */
class ConversasDesligadasIntegrationTest extends WhatsAppIntegrationTestBase {

    @DynamicPropertySource
    static void semAsConversas(DynamicPropertyRegistry registry) {
        registry.add("treinos.whatsapp-conversas.habilitado", () -> "false");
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

        String conta = conexaoDeConversasNoBanco(admin);
        Map<String, Object> antes = conversasDe(admin);
        assertThat(avisar(contaAtualizada(conta, Instant.now().getEpochSecond(), "ACCOUNT_DELETED", ""))).isEqualTo(200);
        assertThat(conversasDe(admin)).isEqualTo(antes);
        // Sem as conversas, o webhook fica no teto dos avisos (64 KiB).
        assertThat(avisar("x".repeat(70 * 1024))).isEqualTo(413);
    }
}
