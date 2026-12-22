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
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V185: o laudo que já existia (PDF ou JPEG) vira a primeira linha de exame_arquivo com o id do exame (a chave no bucket não muda), na
 * mesma consultoria e no mesmo aluno; exame sem arquivo não ganha linha; apagar o exame leva os arquivos. Só dados fictícios.
 */
class ExameArquivosMigrationTest extends AbstractIntegrationTest {

    private static final UUID A = UUID.randomUUID();
    private static final UUID B = UUID.randomUUID();
    private static final UUID ALUNO_A = UUID.randomUUID();
    private static final UUID ALUNO_B = UUID.randomUUID();
    private static final UUID COM_PDF = UUID.randomUUID();
    private static final UUID COM_JPEG = UUID.randomUUID();
    private static final UUID SEM_ARQUIVO = UUID.randomUUID();

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void copiaOArquivoDeCadaExameComOMesmoIdEIgnoraOQueNaoTem() throws Exception {
        String banco = "v185_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("184").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + A + "', 'Consultoria fictícia A', 'v185-" + A + "'), ('"
                        + B + "', 'Consultoria fictícia B', 'v185-" + B + "')");
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ALUNO_A + "', '" + A + "', 'Aluno fictício A'), ('"
                        + ALUNO_B + "', '" + B + "', 'Aluno fictício B')");
                exame(st, COM_PDF, A, ALUNO_A, "'PDF', 420000");
                exame(st, COM_JPEG, B, ALUNO_B, "'JPEG', 1300000");
                exame(st, SEM_ARQUIVO, A, ALUNO_A, "null, null");

                assertThat(flyway(banco).target("185").load().migrate().migrationsExecuted).isEqualTo(1);

                assertThat(linhas(c)).containsExactlyInAnyOrder(
                        String.join("|", COM_PDF.toString(), COM_PDF.toString(), A.toString(), ALUNO_A.toString(), "PDF", "420000", "t"),
                        String.join("|", COM_JPEG.toString(), COM_JPEG.toString(), B.toString(), ALUNO_B.toString(), "JPEG", "1300000", "t"));
                st.execute("delete from exame where id = '" + COM_PDF + "'");
                assertThat(linhas(c)).hasSize(1).allMatch(l -> l.startsWith(COM_JPEG.toString()));
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static void exame(Statement st, UUID id, UUID consultoria, UUID aluno, String arquivo) throws SQLException {
        st.execute("insert into exame(id, consultoria_id, aluno_id, data_coleta, origem, situacao, criado_em, arquivo_tipo, arquivo_tamanho) values ('"
                + id + "', '" + consultoria + "', '" + aluno + "', '2026-09-10', 'ALUNO', 'ENVIADO_PELO_ALUNO', '2026-09-11T10:00:00Z', " + arquivo + ")");
    }

    /** Id, exame, consultoria, aluno, tipo, tamanho e se a data de criação é a do exame. */
    private static List<String> linhas(Connection c) throws SQLException {
        List<String> lista = new ArrayList<>();
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("select concat_ws('|', a.id, a.exame_id, a.consultoria_id, a.aluno_id, "
                + "a.tipo, a.tamanho, a.criado_em = e.criado_em) from exame_arquivo a join exame e on e.id = a.exame_id")) {
            while (rs.next()) {
                lista.add(rs.getString(1));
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
