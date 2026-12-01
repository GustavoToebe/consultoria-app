package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationVersion;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * V129: {@code aluno.redes_na_comunidade} nasce {@code false} para quem já existia, é {@code boolean NOT NULL} e o default vale
 * para aluno novo. O banco novo é migrado até a versão anterior à V129 (V124 nesta árvore; V128 depois do merge do lote) e só então recebe a V129. Só dados fictícios.
 */
class RedesNaComunidadeMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000129");
    private static final UUID ANTIGO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000001d1");
    private static final UUID NOVO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000001d2");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v129OpcaoNasceDesligadaENaoAceitaNulo() throws Exception {
        String banco = "v129_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target(anteriorAV129(banco)).load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + CONSULTORIA + "', 'Consultoria fictícia V129', 'v129-" + banco + "')");
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ANTIGO + "', '" + CONSULTORIA + "', 'Aluno antigo fictício')");

                assertThat(flyway(banco).target("129").load().migrate().migrationsExecuted).isEqualTo(1);

                assertThat(texto(c, "select data_type || '|' || is_nullable || '|' || column_default from information_schema.columns"
                        + " where table_name = 'aluno' and column_name = 'redes_na_comunidade'")).isEqualTo("boolean|NO|false");
                assertThat(texto(c, "select redes_na_comunidade::text from aluno where id = '" + ANTIGO + "'")).isEqualTo("false");
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + NOVO + "', '" + CONSULTORIA + "', 'Aluno novo fictício')");
                assertThat(texto(c, "select redes_na_comunidade::text from aluno where id = '" + NOVO + "'")).isEqualTo("false");
                assertThatThrownBy(() -> st.execute("update aluno set redes_na_comunidade = null where id = '" + ANTIGO + "'"))
                        .hasMessageContaining("redes_na_comunidade");
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    /** A maior versão abaixo da 129: V125 a V128 são de outras frentes do lote e podem ainda não estar nesta árvore. */
    private String anteriorAV129(String banco) {
        MigrationVersion v129 = MigrationVersion.fromVersion("129");
        return Arrays.stream(flyway(banco).load().info().all()).map(MigrationInfo::getVersion)
                .filter(v -> v != null && v.compareTo(v129) < 0).max(Comparator.naturalOrder()).orElseThrow().getVersion();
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
