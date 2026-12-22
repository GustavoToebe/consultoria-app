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
 * V200: quem já existia é do link público e sem autor; a origem do cadastro só aceita os dois valores. O banco novo é
 * migrado até a V183 e só então segue até a V200. Só dados fictícios.
 */
class InscricaoCadastroManualMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000200");
    private static final UUID ANTIGA = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002b1");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v200AsAntigasSaoDoLinkESoValemAsDuasOrigensDeCadastro() throws Exception {
        String banco = "v200_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("183").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + CONSULTORIA + "', 'Consultoria fictícia V200', 'v200-" + banco + "')");
                st.execute("insert into inscricao(id, consultoria_id, nome, whatsapp) values ('" + ANTIGA + "', '" + CONSULTORIA
                        + "', 'Inscrição antiga fictícia', '(11) 98765-4321')");

                flyway(banco).target("200").load().migrate();

                assertThat(texto(c, "select origem_cadastro from inscricao where id = '" + ANTIGA + "'")).isEqualTo("LINK_PUBLICO");
                assertThat(texto(c, "select criada_por from inscricao where id = '" + ANTIGA + "'")).isNull();
                st.execute("update inscricao set origem_cadastro = 'MANUAL' where id = '" + ANTIGA + "'");
                assertThatThrownBy(() -> st.execute("update inscricao set origem_cadastro = 'OUTRO' where id = '" + ANTIGA + "'"))
                        .hasMessageContaining("ck_inscricao_origem_cadastro");
                assertThatThrownBy(() -> st.execute("update inscricao set criada_por = '" + UUID.randomUUID() + "' where id = '" + ANTIGA + "'"))
                        .hasMessageContaining("fk_inscricao_criada_por");

                // Quem cadastrou sai da equipe: só o autor zera; a inscrição fica na consultoria.
                UUID autor = UUID.randomUUID();
                st.execute("insert into usuario(id, consultoria_id, email, nome, senha_hash, papel) values ('" + autor + "', '"
                        + CONSULTORIA + "', 'autor-v200@exemplo.invalid', 'Autor fictício', 'x', 'TREINADOR')");
                st.execute("update inscricao set criada_por = '" + autor + "' where id = '" + ANTIGA + "'");
                st.execute("delete from usuario where id = '" + autor + "'");
                assertThat(texto(c, "select criada_por from inscricao where id = '" + ANTIGA + "'")).isNull();
                assertThat(texto(c, "select consultoria_id from inscricao where id = '" + ANTIGA + "'")).isEqualTo(CONSULTORIA.toString());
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
