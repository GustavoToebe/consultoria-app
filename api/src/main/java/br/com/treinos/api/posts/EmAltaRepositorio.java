package br.com.treinos.api.posts;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

/**
 * SQL do "Em alta" (V623): {@code em_alta_do_dia} e {@code em_alta_da_equipe}, tabelas globais sem {@code @TenantId} e sem dado de
 * ninguém. Liberada no {@code ArquiteturaTest}.
 */
@Component
class EmAltaRepositorio {

    private final JdbcTemplate jdbc;

    EmAltaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** {@code true} só para quem chegou primeiro no dia. */
    boolean reservar(LocalDate data) {
        return jdbc.update("insert into em_alta_do_dia (data) values (?) on conflict (data) do nothing", data) == 1;
    }

    void gravar(LocalDate data, String itens) {
        jdbc.update("update em_alta_do_dia set itens = ?::jsonb where data = ?", itens, data);
    }

    record Guardado(LocalDate data, Instant atualizadoEm, String itens) {
    }

    /** O último dia com itens a partir de {@code desde}. */
    Optional<Guardado> ultimos(LocalDate desde) {
        return jdbc.query("select data, criada_em, itens::text from em_alta_do_dia where itens <> '[]'::jsonb and data >= ? "
                        + "order by data desc limit 1",
                (r, i) -> new Guardado(r.getObject(1, LocalDate.class), r.getTimestamp(2).toInstant(), r.getString(3)), desde)
                .stream().findFirst();
    }

    /** Sem exceção para o último: o que passou do prazo sai, mesmo sem nada no lugar. */
    void apagarAntesDe(LocalDate data) {
        jdbc.update("delete from em_alta_do_dia where data < ?", data);
    }

    void gravarDaEquipe(String itens) {
        jdbc.update("insert into em_alta_da_equipe (itens) values (?::jsonb) on conflict (unica) do update set itens = excluded.itens",
                itens);
    }

    Optional<String> daEquipe() {
        return jdbc.queryForList("select itens::text from em_alta_da_equipe", String.class).stream().findFirst();
    }
}
