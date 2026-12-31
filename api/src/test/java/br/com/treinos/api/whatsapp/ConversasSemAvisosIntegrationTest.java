package br.com.treinos.api.whatsapp;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/** Só as conversas ligadas (avisos desligados) e sem o token manual: o webhook funciona e trata só o que é das conversas. */
class ConversasSemAvisosIntegrationTest extends WhatsAppIntegrationTestBase {

    @DynamicPropertySource
    static void soAsConversas(DynamicPropertyRegistry registry) {
        registry.add("treinos.whatsapp.habilitado", () -> "false");
        registry.add("treinos.whatsapp-conversas.token-manual", () -> "false");
    }

    @Test
    void oTokenManualDesligadoRecusaSemChamarAMeta() throws Exception {
        JsonNode eu = api.get("/eu", admin, 200);
        assertThat(eu.path("whatsappHabilitado").asBoolean()).isFalse();
        assertThat(eu.path("whatsappConversasHabilitado").asBoolean()).isTrue();
        assertThat(api.get("/whatsapp/conversas/conexao", admin, 200).path("conexaoManual").asBoolean()).isFalse();
        assertThat(api.put("/whatsapp/conversas/conexao", admin,
                Map.of("phoneNumberId", "12345", "wabaId", "67890", "accessToken", token), 403).path("codigo").asString())
                .isEqualTo("WHATSAPP_CONEXAO_MANUAL_DESLIGADA");
        assertThat(META.chamadasDe(token)).isEmpty();
        api.get("/whatsapp/conexao", admin, 503);
    }

    @Test
    void oWebhookRespondeETrataSoOAccountUpdate() throws Exception {
        assertThat(mvc.perform(get("/publico/whatsapp/meta").param("hub.mode", "subscribe")
                        .param("hub.verify_token", "verify-token-so-de-teste").param("hub.challenge", "123"))
                .andReturn().getResponse().getStatus()).isEqualTo(200);

        String conta = conexaoDeConversasNoBanco(admin);
        assertThat(avisar(contaAtualizada(conta, Instant.now().getEpochSecond(), "ACCOUNT_DELETED", ""))).isEqualTo(200);
        assertThat(conversasDe(admin).get("situacao")).isEqualTo("DESCONECTADA");

        // Um status dos avisos (desligados) não toca na fila.
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Sem Avisos " + UUID.randomUUID());
        String idExterno = "wamid." + UUID.randomUUID();
        jdbc.update("insert into whatsapp_envio (id, consultoria_id, aluno_id, tipo, referencia_id, situacao, id_externo, enviado_em) "
                + "values (?, ?, ?, 'COMPROMISSO_NOVO', ?, 'ENVIADO', ?, now())", UUID.randomUUID(), consultoriaDe(admin), aluno,
                UUID.randomUUID(), idExterno);
        assertThat(avisar("{\"entry\":[{\"changes\":[{\"field\":\"messages\",\"value\":{\"statuses\":[{\"id\":\"" + idExterno
                + "\",\"status\":\"read\"}]}}]}]}")).isEqualTo(200);
        assertThat(envioDe(aluno).get("situacao")).isEqualTo("ENVIADO");
    }
}
