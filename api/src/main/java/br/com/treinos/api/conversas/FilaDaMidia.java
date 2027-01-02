package br.com.treinos.api.conversas;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

/**
 * SQL nativo do job da mídia, permitido no {@code ArquiteturaTest}: ele roda sem consultoria. Só ids saem daqui; o resto se lê
 * pela JPA na consultoria da linha, e a única escrita (apagar a linha já sem mensagem) leva {@code consultoria_id}.
 */
@Component
class FilaDaMidia {

    record Item(UUID id, UUID consultoriaId) {
    }

    private final JdbcTemplate jdbc;

    FilaDaMidia(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    List<Item> paraBaixar(int limite) {
        return itens("situacao = 'BAIXAR' and mensagem_id is not null", limite);
    }

    /** O app pediu para enviar e o arquivo não foi concluído no prazo, com a mensagem ainda em {@code ENVIANDO}. */
    List<Item> enviosAbandonados(int limite) {
        return itens("situacao = 'ENVIAR' and exists (select 1 from whatsapp_mensagem m where m.consultoria_id = d.consultoria_id "
                + "and m.id = d.mensagem_id and m.situacao = 'ENVIANDO')", limite);
    }

    List<Item> paraApagar(int limite) {
        return itens("mensagem_id is null", limite);
    }

    void apagarSemMensagem(Item i) {
        jdbc.update("delete from whatsapp_midia where consultoria_id = ? and id = ? and mensagem_id is null", i.consultoriaId(), i.id());
    }

    /** O relógio é o da aplicação, o mesmo que grava o {@code proxima_em}: o do banco pode estar atrás e a linha nova esperar à toa. */
    private List<Item> itens(String filtro, int limite) {
        return jdbc.query("select d.id, d.consultoria_id from whatsapp_midia d where d.proxima_em <= ? and " + filtro
                        + " order by d.proxima_em limit ?", (rs, i) -> new Item(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)),
                OffsetDateTime.now(ZoneOffset.UTC), limite);
    }
}
