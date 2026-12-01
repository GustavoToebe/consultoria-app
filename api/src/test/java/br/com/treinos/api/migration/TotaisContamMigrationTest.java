package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * V125: a consultoria que já existia fica com {@code TODAS} (ninguém muda sem escolher), {@code SO_TRABALHO}
 * grava e o CHECK recusa outro valor. O banco novo é migrado até a V124 e só então recebe a V125. Só dados fictícios.
 */
class TotaisContamMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000125");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v125ConsultoriaExistenteFicaComTodasEOCheckRecusaOutroValor() throws Exception {
        String banco = "v125_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("124").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + CONSULTORIA + "', 'Consultoria fictícia V125', 'v125-" + banco + "')");

                assertThat(flyway(banco).target("125").load().migrate().migrationsExecuted).isEqualTo(1);

                assertThat(texto(c, "select totais_contam from consultoria where id = '" + CONSULTORIA + "'")).isEqualTo("TODAS");
                st.execute("update consultoria set totais_contam = 'SO_TRABALHO' where id = '" + CONSULTORIA + "'");
                assertThat(texto(c, "select totais_contam from consultoria where id = '" + CONSULTORIA + "'")).isEqualTo("SO_TRABALHO");
                assertThatThrownBy(() -> st.execute("update consultoria set totais_contam = 'TRABALHO' where id = '" + CONSULTORIA + "'"))
                        .hasMessageContaining("ck_consultoria_totais_contam");
                assertThatThrownBy(() -> st.execute("update consultoria set totais_contam = null where id = '" + CONSULTORIA + "'"))
                        .hasMessageContaining("totais_contam");
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static String texto(Connection c, String sql) throws SQLException {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            return rs.getString(1);
        }
    }

    private FluentConfiguration flyway(String banco) {
        return Flyway.configure().dataSource(urlDe(banco), usuarioAdmin, senhaAdmin)
                .locations("classpath:db/migration").placeholders(Map.of("papelApp", ""));
    }

    private void admin(String banco, String comando) throws Exception {
        try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
            st.execute(comando);
        }
    }

    private String urlDe(String banco) {
        int barra = urlPadrao.indexOf('/', "jdbc:postgresql://".length());
        int interrogacao = urlPadrao.indexOf('?', barra);
        String resto = interrogacao < 0 ? "" : urlPadrao.substring(interrogacao);
        return urlPadrao.substring(0, barra + 1) + banco + resto;
    }
}
