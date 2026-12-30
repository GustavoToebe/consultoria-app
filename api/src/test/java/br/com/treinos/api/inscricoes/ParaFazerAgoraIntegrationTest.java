package br.com.treinos.api.inscricoes;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

/** {@code GET /inscricoes/para-fazer}: ordem, uma vez por inscrição, páginas, meus, permissão e isolamento. */
class ParaFazerAgoraIntegrationTest extends CrmDoDiaTesteBase {

    private JsonNode paraFazer(JsonNode quem, String consulta) throws Exception {
        return api.get("/inscricoes/para-fazer?" + consulta, quem, 200);
    }

    @Test
    void cadaUmaVezPeloMotivoMaisUrgenteNaOrdemComPaginasEContagem() throws Exception {
        JsonNode membro = membro("INSCRICAO_LER");
        String parada = inscrever("Parada fictícia");
        api.put("/inscricoes/" + parada + "/etapa", admin, mapa("situacao", "EM_CONTATO", "versao", versao(parada)), 200);
        envelhecer(parada, Duration.ofDays(30));
        String hoje = inscrever("Hoje fictícia");
        retorno(hoje, 0, membro);
        String nova = inscrever("Nova fictícia");
        envelhecer(nova, Duration.ofDays(10));
        String atrasada = inscrever("Atrasada fictícia");
        retorno(atrasada, -3, null);
        // Pagou e ainda tem retorno atrasado: aparece uma vez só, por ter pago.
        String pagou = inscrever("Pagou fictícia");
        andamento(pagou, "CONFIRMADO_MANUAL", null);
        retorno(pagou, -1, null);
        inscrever("Recente fictícia");

        JsonNode tudo = paraFazer(admin, "tamanho=100");
        assertThat(textos(tudo.path("itens"), "inscricaoId")).containsExactly(pagou, atrasada, nova, hoje, parada);
        assertThat(textos(tudo.path("itens"), "motivo")).containsExactly("PAGOU_FALTA_APROVAR", "RETORNO_ATRASADO",
                "NOVA_SEM_CONTATO", "RETORNO_HOJE", "PARADA_SEM_RETORNO");
        assertThat(textos(tudo.path("itens"), "acao")).containsExactly("APROVAR", "ABRIR_WHATSAPP", "ABRIR_WHATSAPP",
                "ABRIR_WHATSAPP", "MARCAR_RETORNO");
        assertThat(tudo.path("total").asLong()).isEqualTo(5);
        assertThat(tudo.path("itens").get(3).path("responsavelNome").asString()).isEqualTo("Membro fictício");
        assertThat(tudo.path("itens").get(1).path("retornoId").asString()).isNotEmpty();

        JsonNode segunda = paraFazer(admin, "tamanho=2&pagina=1");
        assertThat(textos(segunda.path("itens"), "inscricaoId")).containsExactly(nova, hoje);
        assertThat(segunda.path("total").asLong()).isEqualTo(5);
        assertThat(paraFazer(admin, "").path("itens")).hasSize(5);

        // "Meus": o retorno conta pelo responsável dele, mesmo sem responsável na inscrição.
        JsonNode meus = paraFazer(membro, "meus=true");
        assertThat(textos(meus.path("itens"), "inscricaoId")).containsExactly(hoje);
        assertThat(meus.path("total").asLong()).isEqualTo(1);
    }

    @Test
    void semNadaSemPermissaoEOutraConsultoria() throws Exception {
        assertThat(paraFazer(admin, "").path("total").asLong()).isZero();
        String nova = inscrever("Só daqui fictícia");
        envelhecer(nova, Duration.ofDays(10));
        assertThat(paraFazer(admin, "").path("total").asLong()).isEqualTo(1);
        api.get("/inscricoes/para-fazer", membro("ALUNO_LER"), 403);
        JsonNode outro = api.novoTreinador();
        assertThat(paraFazer(outro, "").path("total").asLong()).isZero();
        assertThat(paraFazer(outro, "").path("itens")).isEmpty();
    }
}
