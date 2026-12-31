package br.com.treinos.api.posts;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;

/**
 * SQL dos temas de hoje ({@code tema_do_dia}, V299, tabela global sem {@code @TenantId}: são os mesmos para todas as consultorias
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

    record Guardado(LocalDate data, Instant atualizadoEm, String temas) {
    }

    /** O último dia que teve tema: a linha sem nenhum é busca em andamento, que falhou ou que não achou nada. */
    Optional<Guardado> ultimos() {
        return jdbc.query("select data, criada_em, temas::text from tema_do_dia where temas <> '[]'::jsonb order by data desc limit 1",
                (r, i) -> new Guardado(r.getObject(1, LocalDate.class), r.getTimestamp(2).toInstant(), r.getString(3))).stream().findFirst();
    }

    /** O último dia com tema fica, por mais velho que seja: é o que a tela mostra enquanto a busca falha. */
    void apagarAntesDe(LocalDate data) {
        jdbc.update("delete from tema_do_dia where data < ? "
                + "and data is distinct from (select max(data) from tema_do_dia where temas <> '[]'::jsonb)", data);
    }
}
