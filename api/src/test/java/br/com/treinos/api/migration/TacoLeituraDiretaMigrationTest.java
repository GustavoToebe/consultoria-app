package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.biblioteca.FatoresDeRendimento;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V161 (TACO como base de leitura direta): banco próprio na mesma instância, migra até a V160, grava uma linha fictícia
 * de outra fonte com o mesmo {@code codigo_fonte} de um {@code NA} da TACO e um alimento da biblioteca vindo do catálogo,
 * aplica a V161 e confere a regra: {@code NA} gravado como 0 vira nulo só na TACO, {@code Tr} continua 0 com a marca,
 * o sódio entra, o 472 e o 540 ("Feijoada") são criados, os quatro {@code *} ficam de fora e o INSERT é idempotente.
 * Nada em {@code alimento} muda. Dados fictícios.
 */
class TacoLeituraDiretaMigrationTest extends AbstractIntegrationTest {

    private static final String TACO = "fonte = 'TACO 4ª ed. (2011), NEPA/UNICAMP'";

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void naViraNuloSoNaTacoTrContinuaMarcadoESodioEOsDoisItensEntram() throws Exception {
        String banco = "v161_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        UUID consultoria = UUID.fromString("cccccccc-cccc-cccc-cccc-ccccccccc161");
        UUID copiaDoSal = UUID.fromString("cccccccc-cccc-cccc-cccc-cccccccc1611");
        try {
            admin("CREATE DATABASE " + banco);
            flyway(banco).target("160").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin)) {
                // Antes: a V002 gravou o NA do sal como 0 kcal.
                assertThat(escalar(c, "select kcal::text from catalogo_alimento where " + TACO + " and codigo_fonte = '516'"))
                        .isEqualTo("0.00");
                // Linha de outra fonte com o mesmo código e 0 gravado: a V161 não pode tocá-la.
                execute(c, """
                        insert into catalogo_alimento(id, nome, base_quantidade, base_unidade, kcal, proteina, carboidrato,
                            gordura, fonte, codigo_fonte, nome_busca, fator_correcao, fator_coccao)
                        values (gen_random_uuid(), 'Sal fictício de outra fonte', 100, 'g', 0, 0, 0, 0, 'Fonte fictícia',
                            '516', 'sal ficticio de outra fonte', 1.00, 1.00)
                        """);
                try (PreparedStatement ps = c.prepareStatement(
                        "insert into consultoria(id, nome, slug) values (?, 'Consultoria fictícia V161', ?)")) {
                    ps.setObject(1, consultoria);
                    ps.setString(2, "v161-" + banco);
                    ps.executeUpdate();
                }
                try (PreparedStatement ps = c.prepareStatement(
                        "insert into alimento(id, consultoria_id, nome, kcal, proteina, origem) values (?, ?, 'Sal, grosso', 0, 0, 'CATALOGO')")) {
                    ps.setObject(1, copiaDoSal);
                    ps.setObject(2, consultoria);
                    ps.executeUpdate();
                }
            }

            assertThat(flyway(banco).target("161").load().migrate().migrationsExecuted).isEqualTo(1);
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin)) {
                // NA (e vazio) = nulo, nunca 0, só nas linhas da TACO.
                assertThat(escalar(c, "select coalesce(kcal::text, 'nulo') || '|' || coalesce(proteina::text, 'nulo') || '|'"
                        + " || sodio::text from catalogo_alimento where " + TACO + " and codigo_fonte = '516'"))
                        .isEqualTo("nulo|nulo|23431.52");
                assertThat(escalar(c, "select count(*)::text from catalogo_alimento where " + TACO
                        + " and codigo_fonte in ('516', '517') and kcal is null")).isEqualTo("2");
                assertThat(escalar(c, "select kcal::text from catalogo_alimento where fonte = 'Fonte fictícia'"))
                        .isEqualTo("0.00");
                // Azeite de oliva: proteína e carboidrato NA viram nulos, a gordura fica; a fibra NA também vira nula.
                assertThat(escalar(c, "select coalesce(proteina::text, 'nulo') || '|' || coalesce(carboidrato::text, 'nulo')"
                        + " || '|' || gordura::text || '|' || coalesce(fibra::text, 'nulo') from catalogo_alimento where "
                        + TACO + " and codigo_fonte = '260'")).isEqualTo("nulo|nulo|100.00|nulo");
                assertThat(escalar(c, "select count(*)::text from catalogo_alimento where " + TACO + " and fibra is null"))
                        .isEqualTo(String.valueOf(12 + 218 + 1)); // 12 sem análise (V089) + 218 NA + a aguardente

                // Tr continua 0 com a marca; o sódio Tr entra no fim de `tracos`, depois da fibra.
                assertThat(escalar(c, "select gordura::text || '|' || fibra::text || '|' || sodio::text || '|' || tracos"
                        + " from catalogo_alimento where " + TACO + " and codigo_fonte = '209'"))
                        .isEqualTo("0.00|0.00|0.00|gordura,fibra,sodio");
                assertThat(escalar(c, "select sodio::text || '|' || coalesce(tracos, 'sem marca') from catalogo_alimento where "
                        + TACO + " and codigo_fonte = '1'")).isEqualTo("1.24|sem marca");
                assertThat(escalar(c, "select count(*)::text from catalogo_alimento where " + TACO + " and sodio is null"))
                        .isEqualTo("8");

                // 472 só com a kcal (o resto nulo), 540 com o nome corrigido; os quatro `*` continuam de fora.
                assertThat(escalar(c, "select nome || '|' || kcal::text || '|' || coalesce(proteina::text, 'nulo') || '|'"
                        + " || coalesce(gordura::text, 'nulo') || '|' || coalesce(carboidrato::text, 'nulo') || '|'"
                        + " || coalesce(fibra::text, 'nulo') || '|' || nome_busca from catalogo_alimento where id ="
                        + " md5('catalogo-alimento:taco:472')::uuid"))
                        .isEqualTo("Cana, aguardente|215.66|nulo|nulo|nulo|nulo|cana, aguardente");
                assertThat(escalar(c, "select nome || '|' || codigo_fonte || '|' || nome_busca from catalogo_alimento where id ="
                        + " md5('catalogo-alimento:taco:540')::uuid")).isEqualTo("Feijoada|540|feijoada");
                for (String codigo : new String[] {"472", "540"}) {
                    conferirFatores(c, codigo);
                }
                assertThat(escalar(c, "select count(*)::text from catalogo_alimento where " + TACO)).isEqualTo("593");
                assertThat(escalar(c, "select count(*)::text from catalogo_alimento where " + TACO
                        + " and codigo_fonte in ('450', '457', '458', '591')")).isEqualTo("0");

                // A biblioteca da consultoria não muda.
                assertThat(escalar(c, "select kcal::text || '|' || proteina::text from alimento where id = '" + copiaDoSal + "'"))
                        .isEqualTo("0.00|0.00");

                // O INSERT é idempotente: repetido, não duplica nem falha.
                execute(c, insertDaMigration());
                assertThat(escalar(c, "select count(*)::text from catalogo_alimento where " + TACO)).isEqualTo("593");
            }
        } finally {
            admin("DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    /** Os fatores gravados pelo gerador são os da estimativa nativa (como a V060 e a V130 fazem no catálogo). */
    private static void conferirFatores(Connection c, String codigo) throws Exception {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(
                "select nome, grupo, kcal, fator_correcao, fator_coccao from catalogo_alimento where id = md5('catalogo-alimento:taco:"
                        + codigo + "')::uuid")) {
            assertThat(rs.next()).isTrue();
            var esperado = FatoresDeRendimento.estimar(rs.getString("nome"), rs.getString("grupo"), rs.getBigDecimal("kcal"),
                    new BigDecimal("100"), "g");
            assertThat(rs.getBigDecimal("fator_correcao")).as(codigo).isEqualByComparingTo(esperado.fatorCorrecao());
            assertThat(rs.getBigDecimal("fator_coccao")).as(codigo).isEqualByComparingTo(esperado.fatorCoccao());
        }
    }

    /** O INSERT da migration (o último comando do arquivo gerado). */
    private static String insertDaMigration() throws Exception {
        String sql = new ClassPathResource("db/migration/V161__taco_leitura_direta.sql").getContentAsString(StandardCharsets.UTF_8);
        int inicio = sql.indexOf("insert into catalogo_alimento");
        assertThat(inicio).isPositive();
        return sql.substring(inicio);
    }

    private static void execute(Connection c, String sql) throws Exception {
        try (Statement st = c.createStatement()) {
            st.execute(sql);
        }
    }

    private FluentConfiguration flyway(String banco) {
        return Flyway.configure().dataSource(urlDe(banco), usuarioAdmin, senhaAdmin)
                .locations("classpath:db/migration").placeholders(Map.of("papelApp", ""));
    }

    private void admin(String comando) throws Exception {
        try (Connection c = DriverManager.getConnection(urlDe("postgres"), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
            st.execute(comando);
        }
    }

    private String urlDe(String banco) {
        int barra = urlPadrao.indexOf('/', "jdbc:postgresql://".length());
        int interrogacao = urlPadrao.indexOf('?', barra);
        String resto = interrogacao < 0 ? "" : urlPadrao.substring(interrogacao);
        return urlPadrao.substring(0, barra + 1) + banco + resto;
    }

    private static String escalar(Connection c, String sql) throws Exception {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            assertThat(rs.next()).isTrue();
            return rs.getString(1);
        }
    }
}
