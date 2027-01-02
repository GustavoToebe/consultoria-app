package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.Situacao;
import br.com.treinos.api.whatsapp.NumeroDoWhatsApp;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

/**
 * SQL nativo do {@code account_update}, permitido no {@code ArquiteturaTest}: o webhook chega sem consultoria e só com a conta
 * (WABA), e roda na transação do webhook. A única consulta sem consultoria é a que acha as conexões com token daquela conta
 * (quem a informa é a Meta, assinando com o app secret); a escrita leva {@code consultoria_id}. Evento anterior à conexão atual
 * ou ao último aplicado não muda nada.
 */
@Component
class EventosDaContaRepositorio {

    private record Achada(UUID id, UUID consultoriaId, String exibicao) {
    }

    private final JdbcTemplate jdbc;

    EventosDaContaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** {@code numero}: só dígitos; vazio = todas as conexões da conta. */
    void desconectar(String wabaId, String numero, String motivo, Instant quando) {
        aplicar(wabaId, numero, Situacao.DESCONECTADA, motivo, quando);
    }

    void mudarSituacao(String wabaId, Situacao situacao, String motivo, Instant quando) {
        aplicar(wabaId, "", situacao, motivo, quando);
    }

    private void aplicar(String wabaId, String numero, Situacao situacao, String motivo, Instant quando) {
        boolean desconecta = situacao == Situacao.DESCONECTADA;
        OffsetDateTime hora = OffsetDateTime.ofInstant(quando, ZoneOffset.UTC);
        for (Achada c : jdbc.query("select id, consultoria_id, numero_exibicao from whatsapp_conversas_conexao "
                + "where waba_id = ? and token_cifrado is not null", (rs, i) -> new Achada(rs.getObject(1, UUID.class),
                rs.getObject(2, UUID.class), rs.getString(3)), wabaId)) {
            // Sem o número gravado (a Meta não o mandou ao conectar), vale o lado seguro: cai.
            if (!numero.isEmpty() && c.exibicao() != null
                    && !NumeroDoWhatsApp.variantes(numero).contains(c.exibicao().replaceAll("\\D", ""))) {
                continue;
            }
            // A hora da Meta vem em segundos: o evento do mesmo segundo da conexão ainda vale.
            jdbc.update("update whatsapp_conversas_conexao set situacao = ?, motivo = ?, meta_evento_em = ?, "
                    + "token_cifrado = case when ? then null else token_cifrado end, "
                    + "desconectada_em = case when ? then now() else desconectada_em end, "
                    + "atualizado_em = now(), versao = versao + 1 "
                    + "where consultoria_id = ? and id = ? and token_cifrado is not null and conectada_em < ? "
                    + "and (meta_evento_em is null or meta_evento_em <= ?)",
                    situacao.name(), motivo, hora, desconecta, desconecta, c.consultoriaId(), c.id(), hora.plusSeconds(1), hora);
        }
    }
}
