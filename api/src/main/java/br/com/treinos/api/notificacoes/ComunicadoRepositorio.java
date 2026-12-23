package br.com.treinos.api.notificacoes;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.OffsetDateTime;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * SQL nativo dos comunicados da Central (V174), permitido no {@code ArquiteturaTest}. {@code comunicado} é global (o retrato que a
 * Central devolve é o mesmo para todas as consultorias; o job grava sem {@code TenantContext}); {@code comunicado_leitura} é por
 * usuário e leva {@code consultoria_id} e {@code usuario_id} explícitos em toda consulta. O texto nunca vai a log.
 */
@Component
class ComunicadoRepositorio {

    /** Um comunicado visível a um usuário, com a marca de lido dele. */
    record Visivel(UUID id, String titulo, String resumo, String corpo, String destino, boolean urgente, Instant publicarEm, boolean lido) { }

    /** Vivo e no horário (relógio da API), para o público do usuário ({@code ?1} = papel, {@code ?2} = agora, {@code ?3} = agora). */
    private static final String VISIVEL = "c.encerrado_em is null and c.publico in (?, 'TODOS') and c.publicar_em <= ? "
            + "and (c.expira_em is null or c.expira_em > ?)";

    private final JdbcTemplate jdbc;

    ComunicadoRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Upsert pelo id da Central; o que reaparece no retrato volta a ficar vivo. */
    void gravar(ComunicadoDaCentral c) {
        jdbc.update("insert into comunicado (id, titulo, resumo, corpo, publico, urgente, publicar_em, expira_em, destino) "
                + "values (?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do update set titulo = excluded.titulo, resumo = excluded.resumo, "
                + "corpo = excluded.corpo, publico = excluded.publico, urgente = excluded.urgente, publicar_em = excluded.publicar_em, "
                + "expira_em = excluded.expira_em, destino = excluded.destino, encerrado_em = null, atualizado_em = now()",
                c.id(), c.titulo(), c.resumo(), c.corpo(), c.publico(), c.urgente(), Timestamp.from(c.publicarEm()),
                c.expiraEm() == null ? null : Timestamp.from(c.expiraEm()), c.destino());
    }

    List<UUID> idsVivos() {
        return jdbc.queryForList("select id from comunicado where encerrado_em is null", UUID.class);
    }

    /** Os que sumiram do retrato (arquivados ou expirados na Central). */
    void encerrar(Collection<UUID> ids) {
        for (UUID id : ids) {
            jdbc.update("update comunicado set encerrado_em = now() where id = ? and encerrado_em is null", id);
        }
    }

    /** Retenção: o comunicado encerrado há mais de {@code dias} dias sai, com as leituras (cascade). */
    int limparEncerrados(int dias) {
        return jdbc.update("delete from comunicado where encerrado_em is not null and encerrado_em < now() - make_interval(days => ?)", dias);
    }

    /** Os mais novos depois do cursor ({@code antes}, {@code antesId}), até {@code limite}, com a marca de lido do usuário. */
    List<Visivel> visiveis(UUID consultoriaId, UUID usuarioId, String papel, Instant agora, Instant antes, UUID antesId, int limite) {
        return jdbc.query("select c.id, c.titulo, c.resumo, c.corpo, c.destino, c.urgente, c.publicar_em, (l.usuario_id is not null) as lido "
                + "from comunicado c left join comunicado_leitura l on l.comunicado_id = c.id and l.usuario_id = ? and l.consultoria_id = ? "
                + "where " + VISIVEL + " and (c.publicar_em < ? or (c.publicar_em = ? and c.id < ?)) "
                + "order by c.publicar_em desc, c.id desc limit ?",
                (rs, n) -> new Visivel(rs.getObject("id", UUID.class), rs.getString("titulo"), rs.getString("resumo"), rs.getString("corpo"),
                        rs.getString("destino"), rs.getBoolean("urgente"), rs.getObject("publicar_em", OffsetDateTime.class).toInstant(),
                        rs.getBoolean("lido")),
                usuarioId, consultoriaId, papel, Timestamp.from(agora), Timestamp.from(agora), Timestamp.from(antes), Timestamp.from(antes), antesId, limite);
    }

    long naoLidos(UUID consultoriaId, UUID usuarioId, String papel, Instant agora) {
        Long total = jdbc.queryForObject("select count(*) from comunicado c where " + VISIVEL + " and not exists "
                + "(select 1 from comunicado_leitura l where l.comunicado_id = c.id and l.usuario_id = ? and l.consultoria_id = ?)",
                Long.class, papel, Timestamp.from(agora), Timestamp.from(agora), usuarioId, consultoriaId);
        return total == null ? 0 : total;
    }

    boolean visivel(UUID comunicadoId, String papel, Instant agora) {
        Integer n = jdbc.queryForObject("select count(*) from comunicado c where c.id = ? and " + VISIVEL, Integer.class,
                comunicadoId, papel, Timestamp.from(agora), Timestamp.from(agora));
        return n != null && n > 0;
    }

    /** Idempotente: quem já leu continua lido, com a data da primeira leitura. */
    void marcarLido(UUID consultoriaId, UUID usuarioId, UUID comunicadoId) {
        jdbc.update("insert into comunicado_leitura (usuario_id, comunicado_id, consultoria_id) values (?, ?, ?) "
                + "on conflict (usuario_id, comunicado_id) do nothing", usuarioId, comunicadoId, consultoriaId);
    }

    void desmarcarLido(UUID consultoriaId, UUID usuarioId, UUID comunicadoId) {
        jdbc.update("delete from comunicado_leitura where usuario_id = ? and comunicado_id = ? and consultoria_id = ?",
                usuarioId, comunicadoId, consultoriaId);
    }

    void marcarTodosLidos(UUID consultoriaId, UUID usuarioId, String papel, Instant agora) {
        jdbc.update("insert into comunicado_leitura (usuario_id, comunicado_id, consultoria_id) select ?, c.id, ? from comunicado c "
                + "where " + VISIVEL + " on conflict (usuario_id, comunicado_id) do nothing",
                usuarioId, consultoriaId, papel, Timestamp.from(agora), Timestamp.from(agora));
    }
}
