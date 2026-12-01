package br.com.treinos.api.agenda;

import br.com.treinos.api.AbstractIntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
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
 * V123 (agenda: lembretes do evento e histórico do compromisso): o evento que já existia fica com lembretes {@code '{}'}, o
 * CHECK da lista vale, o compromisso antigo fica sem histórico e a tabela nova fecha o tipo, o aluno e o início anterior, só
 * aceita compromisso, membro e aluno da mesma consultoria e some com o compromisso (CASCADE), com o aluno (CASCADE) e sem o
 * nome do membro que saiu (SET NULL). O banco novo é migrado até a V122 e só então recebe a V123 (se ela for renumerada no
 * merge, trocar o "199" pelo número anterior). Só dados fictícios.
 */
class AgendaLembretesEHistoricoMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000200");
    private static final UUID OUTRA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000201");
    private static final UUID ALUNO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002a1");
    private static final UUID OUTRO_ALUNO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002a2");
    private static final UUID MEMBRO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002a3");
    private static final UUID AGENDA = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002a4");
    private static final UUID EVENTO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002a5");
    private static final UUID COMPROMISSO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002a6");
    private static final UUID OUTRO_COMPROMISSO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000002a7");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v200DeixaOEventoAntigoSemLembreteOCompromissoAntigoSemHistoricoEFechaAsRegrasDasTabelas() throws Exception {
        String banco = "v200_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("122").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                for (UUID consultoria : new UUID[] {CONSULTORIA, OUTRA}) {
                    st.execute("insert into consultoria(id, nome, slug) values ('" + consultoria + "', 'Consultoria fictícia V123', 'v200-"
                            + consultoria + "')");
                }
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ALUNO + "', '" + CONSULTORIA + "', 'Aluno fictício')");
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + OUTRO_ALUNO + "', '" + OUTRA + "', 'Outro aluno fictício')");
                st.execute("insert into usuario(id, consultoria_id, email, nome, senha_hash, papel) values ('" + MEMBRO + "', '" + CONSULTORIA
                        + "', 'v200-" + banco + "@teste.local', 'Membro fictício', 'x', 'ALUNO')");
                st.execute("insert into agenda_pessoal(id, consultoria_id, dono_id, nome, cor) values ('" + AGENDA + "', '" + CONSULTORIA
                        + "', '" + MEMBRO + "', 'Pessoal', 'AZUL')");
                st.execute("insert into evento_agenda(id, consultoria_id, dono_id, agenda_id, titulo, data_inicio) values ('" + EVENTO + "', '"
                        + CONSULTORIA + "', '" + MEMBRO + "', '" + AGENDA + "', 'Evento fictício', current_date)");
                for (UUID compromisso : new UUID[] {COMPROMISSO, OUTRO_COMPROMISSO}) {
                    st.execute("insert into compromisso(id, consultoria_id, inicio, duracao_minutos, fim) values ('" + compromisso + "', '"
                            + CONSULTORIA + "', now(), 30, now() + interval '30 minutes')");
                }

                flyway(banco).target(MigrationVersion.LATEST).load().migrate();

                // Lembretes do evento: o que já existia fica vazio; o CHECK é o do compromisso (0 a 5 itens, de 1 a 40320).
                assertThat(texto(c, "select lembretes_minutos::text from evento_agenda where id = '" + EVENTO + "'")).isEqualTo("{}");
                for (String invalida : new String[] {"{0}", "{40321}", "{1,2,3,4,5,6}", "{NULL}"}) {
                    assertThatThrownBy(() -> st.execute("update evento_agenda set lembretes_minutos = '" + invalida + "' where id = '" + EVENTO + "'"))
                            .as(invalida).hasMessageContaining("ck_evento_agenda_lembretes");
                }
                st.execute("update evento_agenda set lembretes_minutos = '{1,40320,2,3,4}' where id = '" + EVENTO + "'");

                // Histórico: o compromisso antigo não tem linha (sem retroativo).
                assertThat(texto(c, "select count(*)::text from compromisso_historico where compromisso_id in ('" + COMPROMISSO + "', '"
                        + OUTRO_COMPROMISSO + "')")).isEqualTo("0");

                String insere = "insert into compromisso_historico(id, consultoria_id, compromisso_id, tipo, usuario_id, aluno_id, de_inicio) "
                        + "values (gen_random_uuid(), '" + CONSULTORIA + "', '" + COMPROMISSO + "', %s, %s, %s, %s)";
                // Tipo fechado; aluno só em REALIZADO e FALTOU; início anterior só em REMARCADO (e obrigatório nele).
                assertThatThrownBy(() -> st.execute(String.format(insere, "'LIDO'", "null", "null", "null")))
                        .hasMessageContaining("ck_compromisso_historico_tipo");
                assertThatThrownBy(() -> st.execute(String.format(insere, "'CRIADO'", "null", "'" + ALUNO + "'", "null")))
                        .hasMessageContaining("ck_compromisso_historico_aluno");
                assertThatThrownBy(() -> st.execute(String.format(insere, "'REMARCADO'", "null", "null", "null")))
                        .hasMessageContaining("ck_compromisso_historico_de_inicio");
                assertThatThrownBy(() -> st.execute(String.format(insere, "'CANCELADO'", "null", "null", "now()")))
                        .hasMessageContaining("ck_compromisso_historico_de_inicio");
                // Membro e aluno de outra consultoria não casam com as FKs compostas.
                assertThatThrownBy(() -> st.execute(String.format(insere, "'FALTOU'", "null", "'" + OUTRO_ALUNO + "'", "null")))
                        .hasMessageContaining("fk_compromisso_historico_aluno");
                assertThatThrownBy(() -> st.execute("insert into compromisso_historico(id, consultoria_id, compromisso_id, tipo) values "
                        + "(gen_random_uuid(), '" + OUTRA + "', '" + COMPROMISSO + "', 'CRIADO')"))
                        .hasMessageContaining("fk_compromisso_historico_compromisso");

                st.execute(String.format(insere, "'CRIADO'", "'" + MEMBRO + "'", "null", "null"));
                st.execute(String.format(insere, "'REMARCADO'", "null", "null", "now()"));
                st.execute(String.format(insere, "'REALIZADO'", "null", "'" + ALUNO + "'", "null"));
                st.execute("insert into compromisso_historico(id, consultoria_id, compromisso_id, tipo) values (gen_random_uuid(), '"
                        + CONSULTORIA + "', '" + OUTRO_COMPROMISSO + "', 'REATIVADO')");
                // A ordem sai do banco e cresce com a inserção.
                assertThat(texto(c, "select string_agg(tipo, ',' order by ordem) from compromisso_historico where compromisso_id = '"
                        + COMPROMISSO + "'")).isEqualTo("CRIADO,REMARCADO,REALIZADO");

                // Membro que saiu: a linha fica, sem o nome (SET NULL só da coluna).
                st.execute("delete from usuario where id = '" + MEMBRO + "'");
                assertThat(texto(c, "select count(*)::text from compromisso_historico where compromisso_id = '" + COMPROMISSO
                        + "' and usuario_id is null")).isEqualTo("3");

                // Aluno apagado: some a linha dele (REALIZADO), as outras ficam.
                st.execute("delete from aluno where id = '" + ALUNO + "'");
                assertThat(texto(c, "select string_agg(tipo, ',' order by ordem) from compromisso_historico where compromisso_id = '"
                        + COMPROMISSO + "'")).isEqualTo("CRIADO,REMARCADO");

                // Compromisso apagado: o histórico dele vai junto; o do outro fica.
                st.execute("delete from compromisso where id = '" + COMPROMISSO + "'");
                assertThat(texto(c, "select count(*)::text from compromisso_historico where compromisso_id = '" + COMPROMISSO + "'"))
                        .isEqualTo("0");
                assertThat(texto(c, "select count(*)::text from compromisso_historico where compromisso_id = '" + OUTRO_COMPROMISSO + "'"))
                        .isEqualTo("1");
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
