package br.com.treinos.api.agente.fontes;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * A fila no banco das fontes (leitura de imagem e resumo) e a retenção dos bytes temporários. SQL nativo pelo {@code FOR UPDATE SKIP
 * LOCKED}: duas instâncias nunca pegam a mesma. Toda consulta filtra {@code consultoria_id}. As escritas sobem a {@code versao}, para
 * uma edição carregada antes não apagar a reserva.
 */
@Component
class FilaDasFontes {

    private final JdbcTemplate jdbc;

    FilaDasFontes(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Reserva a próxima fonte com trabalho; vazio = nada a fazer. Reserva vencida (processo morto) volta à fila. */
    Optional<UUID> reservar(UUID consultoriaId, UUID reservaId, Instant agora, Duration prazo) {
        return jdbc.queryForList("update agente_fonte set reserva_id = ?, reservada_ate = ?, tentativas = tentativas + 1, "
                        + "versao = versao + 1 where consultoria_id = ? and id = (select id from agente_fonte "
                        + "where consultoria_id = ? and tarefa is not null and (reservada_ate is null or reservada_ate < ?) "
                        + "order by enviada_em limit 1 for update skip locked) returning id",
                UUID.class, reservaId, Timestamp.from(agora.plus(prazo)), consultoriaId, consultoriaId, Timestamp.from(agora))
                .stream().findFirst();
    }

    /** Apaga os bytes guardados antes de {@code limite}; a leitura que ainda os esperava falha com {@code motivo}. */
    void apagarArquivosAte(UUID consultoriaId, Instant limite, String motivo) {
        jdbc.update("with vencidos as (delete from agente_fonte_arquivo where consultoria_id = ? and criado_em < ? returning fonte_id) "
                        + "update agente_fonte set situacao = 'FALHOU', motivo = ?, tarefa = null, reserva_id = null, reservada_ate = null, "
                        + "versao = versao + 1 where consultoria_id = ? and situacao = 'LENDO' and id in (select fonte_id from vencidos)",
                consultoriaId, Timestamp.from(limite), motivo, consultoriaId);
    }
}
