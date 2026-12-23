package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.importacao.assistida.ChaveDoTermo;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V227: o Dicionário antigo vira um por tipo, com a chave igual à da API (sem acento, caixa nem pontuação; alimento sem
 * plural). Em repetidos fica o mais novo, tipo estranho e termo sem letra nem número saem, e cada consultoria fica com o seu.
 * Só dados fictícios.
 */
class DicionarioPorTipoMigrationTest extends AbstractIntegrationTest {

    private static final UUID A = UUID.randomUUID();
    private static final UUID B = UUID.randomUUID();

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void refazTiposEChavesEFicaComOMaisNovoDosRepetidos() throws Exception {
        String banco = "v227_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("226").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + A + "', 'Consultoria fictícia A', 'v227-" + A + "'), ('"
                        + B + "', 'Consultoria fictícia B', 'v227-" + B + "')");
                termo(st, A, "EXERCICIO_DESCONHECIDO", "Elevação  Máq. (Pés)", "antigo", "2026-01-01");
                termo(st, A, "EXERCICIO", "elevacao maq pes", "novo", "2026-02-01");
                termo(st, B, "EXERCICIO", "elevação máq pés", "da B", "2025-01-01");
                termo(st, A, "ALIMENTO_DESCONHECIDO", "Ovós Cozidos", "plural", "2026-01-01");
                termo(st, A, "ALIMENTO", "ovo cozido", "singular", "2026-02-01");
                termo(st, A, "MOBILIDADE", "Rotações", "plural fica fora do alimento", "2026-01-01");
                termo(st, A, "MARCADOR", "Açúcar no sangue", "Glicose", "2026-01-01");
                termo(st, A, "TIPO_DE_SERIE", "drop", "tipo estranho", "2026-01-01");
                termo(st, A, "EXERCICIO", "---", "sem chave", "2026-01-01");

                assertThat(flyway(banco).target("227").load().migrate().migrationsExecuted).isEqualTo(1);

                assertThat(linhas(c)).containsExactlyInAnyOrder(
                        linha(A, "EXERCICIO", "elevacao maq pes", "novo"),
                        linha(B, "EXERCICIO", "elevacao maq pes", "da B"),
                        linha(A, "ALIMENTO", "ovo cozido", "singular"),
                        linha(A, "MOBILIDADE", "rotacoes", "plural fica fora do alimento"),
                        linha(A, "MARCADOR", "acucar no sangue", "Glicose"));
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static void termo(Statement st, UUID consultoria, String tipo, String original, String valor, String criado)
            throws Exception {
        UUID id = UUID.randomUUID();
        st.execute("insert into importacao_apelido_consultoria(id, consultoria_id, tipo, termo_normalizado, termo_original, "
                + "valor_mapeado, criado_em) values ('" + id + "', '" + consultoria + "', '" + tipo + "', '" + id + "', '" + original
                + "', '" + valor + "', '" + criado + "T12:00:00Z')");
    }

    /** A chave esperada é conferida também contra a da API: as duas têm de dar o mesmo texto. */
    private static String linha(UUID consultoria, String tipo, String chave, String valor) {
        assertThat(ChaveDoTermo.de(tipo, chave)).isEqualTo(chave);
        return String.join("|", consultoria.toString(), tipo, chave, valor);
    }

    private static List<String> linhas(Connection c) throws Exception {
        List<String> lista = new ArrayList<>();
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(
                "select consultoria_id, tipo, termo_normalizado, valor_mapeado, termo_original from importacao_apelido_consultoria")) {
            while (rs.next()) {
                assertThat(ChaveDoTermo.de(rs.getString(2), rs.getString(5))).isEqualTo(rs.getString(3));
                lista.add(String.join("|", rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4)));
            }
        }
        return lista;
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
