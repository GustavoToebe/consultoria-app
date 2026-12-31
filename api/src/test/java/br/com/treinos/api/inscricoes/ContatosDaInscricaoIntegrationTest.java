package br.com.treinos.api.inscricoes;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import java.time.Duration;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** {@code POST /inscricoes/{id}/contatos}: contagem de tentativas, repetição, histórico, indicadores e recusas. */
class ContatosDaInscricaoIntegrationTest extends CrmDoDiaTesteBase {

    private static Object pedido(UUID pedidoId, String canal, String resultado) {
        return mapa("pedidoId", pedidoId.toString(), "canal", canal, "resultado", resultado);
    }

    private JsonNode contato(String id, String canal, String resultado) throws Exception {
        return api.post("/inscricoes/" + id + "/contatos", admin, pedido(UUID.randomUUID(), canal, resultado), 200);
    }

    @Test
    void tentativasZeramNaRespostaNaoMudamEtapaERepetirNaoDuplica() throws Exception {
        String id = inscrever("Contato fictício");
        assertThat(api.get("/inscricoes/indicadores", admin, 200).path("contatos").path("taxa").isNull()).isTrue();

        UUID primeiro = UUID.randomUUID();
        api.post("/inscricoes/" + id + "/contatos", admin, pedido(primeiro, "WHATSAPP", "NAO_RESPONDEU"), 200);
        api.post("/inscricoes/" + id + "/contatos", admin, pedido(primeiro, "WHATSAPP", "NAO_RESPONDEU"), 200);
        // O mesmo pedido apontado para outra inscrição não vale como reenvio.
        String outra = inscrever("Outro contato fictício");
        assertThat(api.post("/inscricoes/" + outra + "/contatos", admin, pedido(primeiro, "WHATSAPP", "NAO_RESPONDEU"), 409)
                .path("codigo").asString()).isEqualTo("PEDIDO_JA_USADO");
        JsonNode depois = contato(id, "LIGACAO", "NAO_RESPONDEU");
        assertThat(depois.path("tentativasSemResposta").asInt()).isEqualTo(2);
        assertThat(depois.path("situacao").asString()).isEqualTo("NOVA");
        assertThat(api.get("/inscricoes", admin, 200).path("itens").valueStream().filter(i -> id.equals(i.path("id").asString()))
                .map(i -> i.path("tentativasSemResposta").asInt())).containsExactly(2);

        JsonNode respondeu = contato(id, "PRESENCIAL", "RESPONDEU");
        assertThat(respondeu.path("tentativasSemResposta").asInt()).isZero();
        assertThat(respondeu.path("situacao").asString()).isEqualTo("NOVA");
        assertThat(respondeu.path("eventos").valueStream().filter(e -> "CONTATO".equals(e.path("tipo").asString()))
                .map(e -> e.path("de").asString() + " " + e.path("para").asString()))
                .containsExactlyInAnyOrder("WHATSAPP NAO_RESPONDEU", "LIGACAO NAO_RESPONDEU", "PRESENCIAL RESPONDEU");

        JsonNode indicadores = api.get("/inscricoes/indicadores", admin, 200).path("contatos");
        assertThat(indicadores.path("registrados").asLong()).isEqualTo(3);
        assertThat(indicadores.path("respondidos").asLong()).isEqualTo(1);
        assertThat(indicadores.path("taxa").asDouble()).isBetween(0.33, 0.34);
    }

    @Test
    void novaJaContatadaSaiDoMotivoSemPrimeiroContato() throws Exception {
        String id = inscrever("Tentada fictícia");
        contato(id, "WHATSAPP", "NAO_RESPONDEU");
        envelhecer(id, Duration.ofDays(10));
        assertThat(api.get("/inscricoes/para-fazer", admin, 200).path("itens").get(0).path("motivo").asString())
                .isEqualTo("PARADA_SEM_RETORNO");
    }

    @Test
    void novaComWhatsappAbertoTambemSaiDoMotivo() throws Exception {
        String id = inscrever("Aberta fictícia");
        api.post("/inscricoes/" + id + "/mensagens", admin, mapa("acao", "WHATSAPP_ABERTO"), 204);
        envelhecer(id, Duration.ofDays(10));
        assertThat(api.get("/inscricoes/para-fazer", admin, 200).path("itens").get(0).path("motivo").asString())
                .isEqualTo("PARADA_SEM_RETORNO");
    }

    @Test
    void recusas() throws Exception {
        String id = inscrever("Recusas fictícia");
        String rota = "/inscricoes/" + id + "/contatos";
        api.post(rota, membro("INSCRICAO_LER"), pedido(UUID.randomUUID(), "WHATSAPP", "RESPONDEU"), 403);
        api.post(rota, api.novoTreinador(), pedido(UUID.randomUUID(), "WHATSAPP", "RESPONDEU"), 404);
        api.post(rota, admin, mapa("canal", "WHATSAPP", "resultado", "RESPONDEU"), 400);
        encerrar(id, "DESISTIU");
        assertThat(api.post(rota, admin, pedido(UUID.randomUUID(), "WHATSAPP", "RESPONDEU"), 409).path("codigo").asString())
                .isEqualTo("INSCRICAO_ENCERRADA");
        assertThat(api.get("/inscricoes/indicadores", admin, 200).path("contatos").path("registrados").asLong()).isZero();
    }
}
