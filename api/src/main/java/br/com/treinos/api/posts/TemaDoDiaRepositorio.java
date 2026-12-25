package br.com.treinos.api.posts;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.Optional;

/**
 * SQL dos temas de hoje ({@code tema_do_dia}, V381, tabela global sem {@code @TenantId}: são os mesmos para todas as consultorias
 * e não têm dado de ninguém). Liberada no {@code ArquiteturaTest}.
 */
@Component
class TemaDoDiaRepositorio {

    private final JdbcTemplate jdbc;

    TemaDoDiaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** {@code true} só para quem chegou primeiro no dia. */
    boolean reservar(LocalDate data) {
        return jdbc.update("insert into tema_do_dia (data) values (?) on conflict (data) do nothing", data) == 1;
    }

    void gravar(LocalDate data, String temas) {
        jdbc.update("update tema_do_dia set temas = ?::jsonb where data = ?", temas, data);
    }

    Optional<String> ler(LocalDate data) {
        return jdbc.queryForList("select temas::text from tema_do_dia where data = ?", String.class, data).stream().findFirst();
    }

    void apagarAntesDe(LocalDate data) {
        jdbc.update("delete from tema_do_dia where data < ?", data);
    }
}
