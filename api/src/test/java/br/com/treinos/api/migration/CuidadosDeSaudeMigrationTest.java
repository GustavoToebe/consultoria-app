package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * V617: cada lesão vira um cuidado de saúde com o mesmo id, na mesma consultoria e no mesmo aluno; a região só vira a da lista quando
 * é exatamente o texto que o app montava; lesao_aluno fica como estava. Só dados fictícios.
 */
class CuidadosDeSaudeMigrationTest extends AbstractIntegrationTest {

    private static final UUID A = UUID.randomUUID();
    private static final UUID B = UUID.randomUUID();
    private static final UUID ALUNO_A = UUID.randomUUID();
    private static final UUID ALUNO_B = UUID.randomUUID();
    private static final UUID USUARIO_A = UUID.randomUUID();
    private static final UUID USUARIO_B = UUID.randomUUID();

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void copiaAsLesoesSemPerderNenhumaNemInventarRegiao() throws Exception {
        String banco = "v612_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            // Até a anterior. A V616 é de outra branch: o "?" deixa o alvo valer também onde ela ainda não existe.
            flyway(banco).target("616?").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + A + "', 'Consultoria fictícia A', 'v612-" + A + "'), ('"
                        + B + "', 'Consultoria fictícia B', 'v612-" + B + "')");
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ALUNO_A + "', '" + A + "', 'Aluno fictício A'), ('"
                        + ALUNO_B + "', '" + B + "', 'Aluno fictício B')");
                usuario(st, USUARIO_A, A);
                usuario(st, USUARIO_B, B);

                List<String> esperadas = new ArrayList<>();
                lesoesDeCadaTexto(st, esperadas);
                lesao(st, B, ALUNO_B, USUARIO_B, "Cervical", "EM_RECUPERACAO", "'Descrição fictícia'", "null");
                esperadas.add(linha(B, "Cervical", "CERVICAL", "-", "-", "CONFIRMADO", true));
                lesao(st, B, ALUNO_B, USUARIO_B, "Lombar", "RECUPERADA", "null", "'2026-09-20'");
                esperadas.add(linha(B, "Lombar", "LOMBAR", "-", "-", "RESOLVIDO", false));
                lesao(st, B, ALUNO_B, USUARIO_B, "Lombar direito", "ATIVA", "null", "'2026-09-21'");
                esperadas.add(linha(B, "Lombar direito", "OUTRA", "Lombar direito", "-", "CONFIRMADO", false));
                lesao(st, B, ALUNO_B, USUARIO_B, "joelho Direito", "ATIVA", "null", "null");
                esperadas.add(linha(B, "joelho Direito", "OUTRA", "joelho Direito", "-", "CONFIRMADO", false));
                String antes = copiaDasLesoes(c);

                assertThat(flyway(banco).target("617").load().migrate().migrationsExecuted).isEqualTo(1);

                assertThat(cuidados(c)).containsExactlyInAnyOrderElementsOf(esperadas);
                assertThat(copiaDasLesoes(c)).isEqualTo(antes);
                assertThat(um(c, "select count(*) from cuidado_saude s join lesao_aluno l on l.id = s.id and l.consultoria_id = s.consultoria_id "
                        + "and l.aluno_id = s.aluno_id where s.tipo = 'LESAO' and s.origem = 'FICHA' and s.nivel is null "
                        + "and s.o_que is not distinct from l.descricao and s.anotacao_interna is not distinct from l.observacao "
                        + "and s.inicio is not distinct from l.data_inicio and s.fim is not distinct from l.data_fim "
                        + "and s.informado_por = l.registrado_por and s.informado_em = l.criado_em "
                        + "and s.confirmado_por = l.registrado_por and s.confirmado_em = l.criado_em "
                        + "and s.anotacao_a_revisar = (coalesce(btrim(l.observacao), '') <> '' and l.situacao <> 'RECUPERADA')"))
                        .isEqualTo(String.valueOf(esperadas.size()));
                asChavesNaoAtravessamConsultoria(c, st);
                // Apagar o aluno leva os cuidados dele.
                st.execute("delete from lesao_aluno where aluno_id = '" + ALUNO_B + "'");
                st.execute("delete from aluno where id = '" + ALUNO_B + "'");
                assertThat(um(c, "select count(*) from cuidado_saude where aluno_id = '" + ALUNO_B + "'")).isEqualTo("0");
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    /** Cada texto que o app montava (dominio/folhaDeLesao), com o lado em cada um dos que têm, na consultoria A. */
    private static void lesoesDeCadaTexto(Statement st, List<String> esperadas) throws SQLException {
        for (String regiao : List.of("Ombro", "Cotovelo", "Punho", "Quadril", "Joelho", "Tornozelo")) {
            String lista = regiao.toUpperCase(Locale.ROOT);
            lesao(st, A, ALUNO_A, USUARIO_A, regiao, "ATIVA", "null", "null");
            esperadas.add(linha(A, regiao, lista, "-", "-", "CONFIRMADO", false));
            for (var lado : Map.of(" direito", "DIREITO", " esquerdo", "ESQUERDO", " (ambos os lados)", "AMBOS").entrySet()) {
                lesao(st, A, ALUNO_A, USUARIO_A, regiao + lado.getKey(), "ATIVA", "null", "null");
                esperadas.add(linha(A, regiao + lado.getKey(), lista, "-", lado.getValue(), "CONFIRMADO", false));
            }
        }
    }

    /**
     * Volta atrás (corrigir para a frente): o que a imagem antiga gravou em lesao_aluno depois da V617 vai para os cuidados. Duas
     * vezes sem duplicar; o cuidado editado ou excluído no sistema novo fica como está.
     */
    @Test
    void oAjusteDaVoltaCopiaAsLesoesDaImagemAntigaSemDuplicarNemDesfazer() throws Exception {
        String banco = "v612_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String ajuste = Files.readString(Path.of("../scripts/manutencao/copiar-lesoes-para-cuidados.sql"));
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("616?").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                UUID anonimizado = UUID.randomUUID();
                st.execute("insert into consultoria(id, nome, slug) values ('" + A + "', 'Consultoria fictícia A', 'v612-" + A + "')");
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ALUNO_A + "', '" + A + "', 'Aluno fictício A'), ('"
                        + anonimizado + "', '" + A + "', 'Aluno fictício C')");
                usuario(st, USUARIO_A, A);
                lesao(st, A, ALUNO_A, USUARIO_A, "editada", "ATIVA", "'original'", "null");
                lesao(st, A, ALUNO_A, USUARIO_A, "excluida", "ATIVA", "'original'", "null");
                lesao(st, A, ALUNO_A, USUARIO_A, "mudada", "ATIVA", "'original'", "null");
                lesao(st, A, anonimizado, USUARIO_A, "anonima", "ATIVA", "'original'", "null");
                flyway(banco).target("617").load().migrate();

                // Sistema novo: um cuidado é editado e outro é excluído (com a auditoria que a API grava); um aluno é anonimizado.
                st.execute("update cuidado_saude set o_que = 'editado no novo', versao = 1 where anotacao_interna = 'obs editada'");
                st.execute("insert into auditoria(id, consultoria_id, acao, entidade, entidade_id, resumo) select gen_random_uuid(), "
                        + "consultoria_id, 'CUIDADO_REMOVIDO', 'CUIDADO', id, 'x' from cuidado_saude where anotacao_interna = 'obs excluida'");
                st.execute("delete from cuidado_saude where anotacao_interna = 'obs excluida'");
                st.execute("update aluno set anonimizado_em = now() where id = '" + anonimizado + "'");
                st.execute("delete from cuidado_saude where aluno_id = '" + anonimizado + "'");
                // Imagem antiga de volta: mexe nas lesões que já existiam e grava novas.
                st.execute("update lesao_aluno set descricao = 'mexida na antiga' where observacao in ('obs editada', 'obs excluida')");
                st.execute("update lesao_aluno set situacao = 'RECUPERADA', data_fim = '2026-09-30', descricao = 'mexida na antiga' "
                        + "where observacao = 'obs mudada'");
                List<String> novas = new ArrayList<>();
                lesoesDeCadaTexto(st, novas);

                assertThat(rodar(st, ajuste)).isEqualTo(novas.size() + "|1|1|0");
                String depois = todosOsCuidados(c);
                assertThat(rodar(st, ajuste)).isEqualTo("0|0|1|0");
                assertThat(todosOsCuidados(c)).isEqualTo(depois);

                assertThat(cuidados(c)).containsAll(novas).hasSize(novas.size() + 2);
                assertThat(um(c, "select o_que || '|' || versao from cuidado_saude where anotacao_interna = 'obs editada'"))
                        .isEqualTo("editado no novo|1");
                assertThat(um(c, "select concat_ws('|', o_que, situacao, fim, versao) from cuidado_saude where anotacao_interna = 'obs mudada'"))
                        .isEqualTo("mexida na antiga|RESOLVIDO|2026-09-30|0");
                assertThat(um(c, "select count(*) from cuidado_saude where anotacao_interna = 'obs excluida' or aluno_id = '" + anonimizado + "'"))
                        .isEqualTo("0");

                // Lesão de aluno anonimizado que sobrou na tabela antiga não volta, e o dado dele nas tabelas novas é apagado.
                st.execute("insert into liberacao_medica(id, consultoria_id, aluno_id, data, arquivo_tipo, arquivo_tamanho, registrado_por) "
                        + "values (gen_random_uuid(), '" + A + "', '" + anonimizado + "', '2026-09-01', 'PDF', 10, '" + USUARIO_A + "')");
                assertThat(rodar(st, ajuste)).isEqualTo("0|0|1|0");
                assertThat(um(c, "select count(*) from liberacao_medica")).isEqualTo("0");
                assertThat(um(c, "select count(*) from foto_remocao where consultoria_id = '" + A + "'")).isEqualTo("1");
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    /** Roda o arquivo inteiro e devolve a linha de contagens: inseridas|atualizadas|mantidas|anonimizados com dado. */
    private static String rodar(Statement st, String sql) throws SQLException {
        String contagens = null;
        boolean comLinhas = st.execute(sql);
        while (comLinhas || st.getUpdateCount() != -1) {
            if (comLinhas) {
                try (ResultSet rs = st.getResultSet()) {
                    rs.next();
                    contagens = String.join("|", rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4));
                }
            }
            comLinhas = st.getMoreResults();
        }
        return contagens;
    }

    private static String todosOsCuidados(Connection c) throws SQLException {
        return um(c, "select string_agg(s::text, ';' order by s.id) from cuidado_saude s");
    }

    /** Alimento, exercício, confirmador e autor são sempre da consultoria da linha; apagar o item zera só a coluna dele. */
    private static void asChavesNaoAtravessamConsultoria(Connection c, Statement st) throws SQLException {
        UUID alimentoA = UUID.randomUUID();
        UUID alimentoB = UUID.randomUUID();
        UUID exercicioA = UUID.randomUUID();
        UUID exercicioB = UUID.randomUUID();
        st.execute("insert into alimento(id, consultoria_id, nome, kcal) values ('" + alimentoA + "', '" + A + "', 'Item fictício V617', 1), "
                + "('" + alimentoB + "', '" + B + "', 'Item fictício V617', 1)");
        st.execute("insert into exercicio(id, consultoria_id, nome) values ('" + exercicioA + "', '" + A + "', 'Exercício fictício V617'), "
                + "('" + exercicioB + "', '" + B + "', 'Exercício fictício V617')");
        String cuidado = um(c, "select id::text from cuidado_saude where consultoria_id = '" + A + "' limit 1");
        String evento = "insert into cuidado_evento(id, consultoria_id, cuidado_id, tipo, autor_id, exercicio_id) values (gen_random_uuid(), '"
                + A + "', '" + cuidado + "', 'EDITADO', '";
        for (String deOutra : List.of(
                "update cuidado_saude set alimento_id = '" + alimentoB + "' where id = '" + cuidado + "'",
                "update cuidado_saude set confirmado_por = '" + USUARIO_B + "' where id = '" + cuidado + "'",
                evento + USUARIO_B + "', null)",
                evento + USUARIO_A + "', '" + exercicioB + "')")) {
            assertThatThrownBy(() -> st.execute(deOutra)).isInstanceOf(SQLException.class).hasMessageContaining("fk_cuidado_");
        }
        st.execute("update cuidado_saude set alimento_id = '" + alimentoA + "' where id = '" + cuidado + "'");
        st.execute(evento + USUARIO_A + "', '" + exercicioA + "')");

        st.execute("delete from alimento where id = '" + alimentoA + "'");
        st.execute("delete from exercicio where id = '" + exercicioA + "'");

        assertThat(um(c, "select count(*) from cuidado_saude where id = '" + cuidado + "' and alimento_id is null and consultoria_id = '"
                + A + "'")).isEqualTo("1");
        assertThat(um(c, "select count(*) from cuidado_evento where cuidado_id = '" + cuidado + "' and exercicio_id is null "
                + "and consultoria_id = '" + A + "'")).isEqualTo("1");
    }

    private static void usuario(Statement st, UUID id, UUID consultoria) throws SQLException {
        st.execute("insert into usuario(id, consultoria_id, email, nome, senha_hash, papel) values ('" + id + "', '" + consultoria + "', '"
                + id + "@exemplo.test', 'Pessoa fictícia', 'x', 'TREINADOR')");
    }

    /** {@code descricao} e {@code fim} já vêm como literal SQL; a observação repete o texto da região, para conferir a cópia. */
    private static void lesao(Statement st, UUID consultoria, UUID aluno, UUID usuario, String regiao, String situacao, String descricao,
                              String fim) throws SQLException {
        st.execute("insert into lesao_aluno(id, consultoria_id, aluno_id, regiao, descricao, data_inicio, data_fim, situacao, observacao, "
                + "registrado_por, criado_em) values (gen_random_uuid(), '" + consultoria + "', '" + aluno + "', '" + regiao + "', " + descricao
                + ", '2026-09-01', " + fim + ", '" + situacao + "', 'obs " + regiao + "', '" + usuario + "', '2026-09-02T10:00:00Z')");
    }

    private static String linha(UUID consultoria, String observacao, String regiao, String texto, String lado, String situacao,
                                boolean emRecuperacao) {
        return String.join("|", consultoria.toString(), "obs " + observacao, regiao, texto, lado, situacao, emRecuperacao ? "t" : "f");
    }

    private static List<String> cuidados(Connection c) throws SQLException {
        List<String> lista = new ArrayList<>();
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("select concat_ws('|', consultoria_id, anotacao_interna, "
                + "regiao, coalesce(regiao_texto, '-'), coalesce(lado, '-'), situacao, em_recuperacao) from cuidado_saude")) {
            while (rs.next()) {
                lista.add(rs.getString(1));
            }
        }
        return lista;
    }

    private static String copiaDasLesoes(Connection c) throws SQLException {
        return um(c, "select string_agg(l::text, ';' order by l.id) from lesao_aluno l");
    }

    private static String um(Connection c, String sql) throws SQLException {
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
