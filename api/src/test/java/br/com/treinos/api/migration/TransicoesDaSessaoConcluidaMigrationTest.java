package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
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
 * V236: só o que já contava como treino concluído ganha transição, com a hora da última gravação e {@code em_exato} falso (o
 * instante da conclusão não existe e não é inventado). Reaberta, só de guia e recusada ficam sem. Só dados fictícios.
 */
class TransicoesDaSessaoConcluidaMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000236");
    private static final UUID ALUNO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000236a1");
    private static final UUID PLANO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000236a2");
    private static final UUID VERSAO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000236a3");
    private static final UUID USUARIO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000236a5");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v236CopiaSoOQueContavaComoUltimaGravacaoSemInventarOInstante() throws Exception {
        String banco = "v236_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("234").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + CONSULTORIA + "', 'Consultoria fictícia', '" + banco + "')");
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ALUNO + "', '" + CONSULTORIA + "', 'Aluno fictício')");
                st.execute("insert into usuario(id, consultoria_id, email, nome, senha_hash, papel, aluno_id) values ('" + USUARIO + "', '"
                        + CONSULTORIA + "', '" + banco + "@teste.local', 'Usuário fictício', 'x', 'ALUNO', '" + ALUNO + "')");
                st.execute("insert into plano_treino(id, consultoria_id, aluno_id, titulo, rascunho) values ('" + PLANO + "', '"
                        + CONSULTORIA + "', '" + ALUNO + "', 'Treino', '{}'::jsonb)");
                st.execute("insert into plano_treino_versao(id, consultoria_id, plano_id, numero, titulo, conteudo, publicado_por) values ('"
                        + VERSAO + "', '" + CONSULTORIA + "', '" + PLANO + "', 1, 'Treino', '{}'::jsonb, '" + USUARIO + "')");
                sessao(st, 1, true, "'COMPLETA'", false, "ACEITO");
                sessao(st, 2, false, "null", false, "ACEITO");
                sessao(st, 3, true, "'COMPLETA'", true, "ACEITO");
                sessao(st, 4, false, "null", false, "RECUSADO");

                assertThat(flyway(banco).target("236").load().migrate().migrationsExecuted).isEqualTo(1);

                List<String> linhas = new ArrayList<>();
                try (ResultSet rs = st.executeQuery("select concat_ws('|', s.duracao_segundos, t.treino_concluido::text, "
                        + "(t.em = s.atualizado_em)::text, t.em_exato::text) from sessao_concluida_transicao t "
                        + "join sessao_concluida s on s.id = t.sessao_concluida_id and s.consultoria_id = t.consultoria_id")) {
                    while (rs.next()) {
                        linhas.add(rs.getString(1));
                    }
                }
                assertThat(linhas).containsExactly("true|true|false");
                // A transição sai com a sessão.
                st.execute("delete from sessao_concluida");
                try (ResultSet rs = st.executeQuery("select count(*) from sessao_concluida_transicao")) {
                    rs.next();
                    assertThat(rs.getInt(1)).isZero();
                }
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static void sessao(Statement st, int n, boolean concluida, String resultado, boolean soGuia, String situacao)
            throws Exception {
        st.execute("insert into sessao_concluida(id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida, resultado, "
                + "so_guia, situacao, alterado_no_aparelho_em) values (gen_random_uuid(), '" + CONSULTORIA + "', '" + ALUNO + "', '"
                + VERSAO + "', gen_random_uuid(), current_date - " + n + ", " + concluida + ", " + resultado + ", " + soGuia + ", '"
                + situacao + "', now())");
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
