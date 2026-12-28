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
 * V238: começa ligado só para a consultoria que já pedia o registro em algum tipo de aquecimento ou preparação
 * ({@code somenteGuia = false} na metodologia). O banco é migrado até a V235 e só então recebe a V238. Só dados fictícios.
 */
class AlunosAnotamAquecimentoMigrationTest extends AbstractIntegrationTest {

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v238LigaSoParaQuemJaPediaORegistroEmAquecimentoOuPreparacao() throws Exception {
        String banco = "v238_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("235").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                String aquecimento = consultoria(st, "a", "METODOLOGIA", "{\"tipos\":[{\"papel\":\"TRABALHO\"},{\"papel\":\"AQUECIMENTO\",\"somenteGuia\":false}]}");
                String preparacao = consultoria(st, "b", "METODOLOGIA", "{\"tipos\":[{\"papel\":\"PREPARACAO\",\"somenteGuia\":false}]}");
                String guia = consultoria(st, "c", "METODOLOGIA", "{\"tipos\":[{\"papel\":\"AQUECIMENTO\"},{\"papel\":\"PREPARACAO\",\"somenteGuia\":true},{\"papel\":\"TRABALHO\",\"somenteGuia\":false}]}");
                String outraReceita = consultoria(st, "d", "SERIES", "{\"tipos\":[{\"papel\":\"AQUECIMENTO\",\"somenteGuia\":false}]}");

                flyway(banco).target("238").load().migrate();

                for (String ligada : new String[] {aquecimento, preparacao}) {
                    assertThat(texto(c, "select alunos_anotam_aquecimento from consultoria where id = '" + ligada + "'")).isEqualTo("t");
                }
                for (String desligada : new String[] {guia, outraReceita}) {
                    assertThat(texto(c, "select alunos_anotam_aquecimento from consultoria where id = '" + desligada + "'")).isEqualTo("f");
                }
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static String consultoria(Statement st, String letra, String tipo, String conteudo) throws SQLException {
        String id = UUID.randomUUID().toString();
        st.execute("insert into consultoria(id, nome, slug) values ('" + id + "', 'Consultoria fictícia " + letra + "', 'v238-" + letra + "')");
        st.execute("insert into receita(id, consultoria_id, tipo, nome, conteudo) values ('" + UUID.randomUUID() + "', '" + id + "', '"
                + tipo + "', 'Receita fictícia', '" + conteudo + "')");
        return id;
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
