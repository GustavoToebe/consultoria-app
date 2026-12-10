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

/**
 * V147: o convite de equipe pendente de antes (o código dele já tinha ido a quem convidou) vence; o já usado e o do sistema
 * (Central, {@code criado_por} nulo) não mudam. O banco novo é migrado até a V146 e só então recebe a V147. Só dados fictícios.
 */
class ConvitesDeEquipeSoPeloEmailMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000147");
    private static final UUID ADMIN = UUID.fromString("eeeeeeee-0000-0000-0001-000000000147");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v147VenceSoOConviteDeEquipePendente() throws Exception {
        String banco = "v147_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("146").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + CONSULTORIA + "', 'Consultoria fictícia V147', 'v147-" + banco + "')");
                String perfil = texto(c, "select id from perfil where consultoria_id = '" + CONSULTORIA + "' limit 1");
                st.execute("insert into usuario(id, consultoria_id, email, nome, senha_hash, papel, perfil_id) values ('" + ADMIN + "', '"
                        + CONSULTORIA + "', 'admin-v147@teste.local', 'Admin Fictício', 'x', 'TREINADOR', '" + perfil + "')");
                convite(st, "pendente", perfil, "'" + ADMIN + "'", "null");
                convite(st, "usado", perfil, "'" + ADMIN + "'", "now() - interval '1 day'");
                convite(st, "sistema", perfil, "null", "null");

                assertThat(flyway(banco).target("147").load().migrate().migrationsExecuted).isEqualTo(1);

                assertThat(texto(c, "select expira_em <= now() from usuario_convite where nome = 'pendente'")).isEqualTo("t");
                assertThat(texto(c, "select expira_em > now() from usuario_convite where nome = 'usado'")).isEqualTo("t");
                assertThat(texto(c, "select expira_em > now() from usuario_convite where nome = 'sistema'")).isEqualTo("t");
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static void convite(Statement st, String nome, String perfil, String criadoPor, String usadoEm) throws SQLException {
        st.execute("insert into usuario_convite(id, consultoria_id, email, nome, perfil_id, codigo_hash, expira_em, criado_por, usado_em) values ('"
                + UUID.randomUUID() + "', '" + CONSULTORIA + "', '" + nome + "-v147@teste.local', '" + nome + "', '" + perfil + "', '"
                + "0".repeat(63) + nome.length() + "', now() + interval '7 days', " + criadoPor + ", " + usadoEm + ")");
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
