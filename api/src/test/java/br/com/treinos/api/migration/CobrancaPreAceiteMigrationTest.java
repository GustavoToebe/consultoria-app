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
 * V212: tabela do link de pagamento antes do aceite, com no máximo um link aberto e um pago por inscrição, e os valores novos nos
 * CHECKs da inscrição e do histórico. O banco novo é migrado até a V200 e só então segue até a V212. Só dados fictícios.
 */
class CobrancaPreAceiteMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000270");
    private static final UUID INSCRICAO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002c0");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v212GuardaUmLinkAbertoEUmPagoPorInscricaoEAceitaPagoOnline() throws Exception {
        String banco = "v212_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("200").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + CONSULTORIA + "', 'Consultoria fictícia V212', 'v270-" + banco + "')");
                st.execute("insert into inscricao(id, consultoria_id, nome, whatsapp, pagamento) values ('" + INSCRICAO + "', '"
                        + CONSULTORIA + "', 'Inscrição antiga fictícia', '(11) 98765-4321', 'AGUARDANDO')");

                flyway(banco).target("212").load().migrate();

                assertThat(texto(c, "select pagamento from inscricao where id = '" + INSCRICAO + "'")).isEqualTo("AGUARDANDO");
                st.execute("update inscricao set pagamento = 'PAGO_ONLINE' where id = '" + INSCRICAO + "'");
                assertThatThrownBy(() -> st.execute("update inscricao set pagamento = 'OUTRO' where id = '" + INSCRICAO + "'"))
                        .hasMessageContaining("inscricao_pagamento_check");
                st.execute("insert into inscricao_evento(id, consultoria_id, inscricao_id, tipo, ciclo) values ('" + UUID.randomUUID()
                        + "', '" + CONSULTORIA + "', '" + INSCRICAO + "', 'PAGAMENTO_ONLINE_CONFIRMADO', 1)");

                st.execute(link("ABERTA", 1000));
                assertThatThrownBy(() -> st.execute(link("ABERTA", 1000))).hasMessageContaining("ux_inscricao_cobranca_aberta");
                assertThatThrownBy(() -> st.execute(link("CANCELADA", 0))).hasMessageContaining("ck_inscricao_cobranca_valor");
                assertThatThrownBy(() -> st.execute("update inscricao_cobranca set situacao = 'PAGA'"))
                        .hasMessageContaining("ck_inscricao_cobranca_paga");
                String pagar = "update inscricao_cobranca set situacao = 'PAGA', paga_em = current_date, forma = 'PIX', "
                        + "transacao = 'TX-FICTICIA' where situacao = 'ABERTA'";
                st.execute(pagar);
                st.execute(link("ABERTA", 1000));
                assertThatThrownBy(() -> st.execute(pagar)).hasMessageContaining("ux_inscricao_cobranca_paga");
                st.execute(link("CANCELADA", 1000));

                // A mesma transação não paga o link de outra inscrição.
                UUID outra = UUID.randomUUID();
                st.execute("insert into inscricao(id, consultoria_id, nome, whatsapp, pagamento) values ('" + outra + "', '"
                        + CONSULTORIA + "', 'Outra inscrição fictícia', '(11) 98765-4322', 'AGUARDANDO')");
                st.execute(link("ABERTA", 1000).replace(INSCRICAO.toString(), outra.toString()));
                assertThatThrownBy(() -> st.execute(pagar + " and inscricao_id = '" + outra + "'"))
                        .hasMessageContaining("ux_inscricao_cobranca_transacao");
                st.execute("delete from inscricao where id = '" + outra + "'");

                st.execute("delete from inscricao where id = '" + INSCRICAO + "'");
                assertThat(texto(c, "select count(*) from inscricao_cobranca")).isEqualTo("0");
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static String link(String situacao, long valor) {
        return "insert into inscricao_cobranca(id, consultoria_id, inscricao_id, provedor, referencia_externa, url_pagamento, "
                + "valor_centavos, situacao) values ('" + UUID.randomUUID() + "', '" + CONSULTORIA + "', '" + INSCRICAO
                + "', 'INFINITEPAY', '" + UUID.randomUUID() + "', 'https://link.falso.test/x', " + valor + ", '" + situacao + "')";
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
