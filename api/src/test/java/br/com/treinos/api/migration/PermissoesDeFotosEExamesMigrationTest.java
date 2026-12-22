package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationVersion;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V182 (número provisório; mude {@link #VERSAO} ao renumerar): FOTO_HISTORICA_ALTERAR, EXAME_LER e EXAME_ALTERAR só no Treinador padrão
 * (id fixo {@code md5(consultoria || ':Treinador')}) das consultorias que já existem, respeitando as dependências do catálogo; perfis
 * personalizados, Nutricionista e Assistente ficam de fora; idempotente; uma consultoria não mexe na outra; consultoria nova já nasce
 * com as três pelo gatilho. Outro banco na mesma instância, migrado até a anterior. Só dados fictícios.
 */
class PermissoesDeFotosEExamesMigrationTest extends AbstractIntegrationTest {

    private static final int VERSAO = 182;
    private static final List<String> TRES = List.of("FOTO_HISTORICA_ALTERAR", "EXAME_LER", "EXAME_ALTERAR");

    private static final UUID COMPLETA = UUID.randomUUID();
    private static final UUID SEM_SENSIVEL = UUID.randomUUID();
    private static final UUID SEM_ATUALIZACAO = UUID.randomUUID();
    private static final UUID RENOMEADA = UUID.randomUUID();
    private static final UUID NOVA = UUID.randomUUID();
    private static final UUID PERSONALIZADO = UUID.randomUUID();

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void soOTreinadorPadraoGanhaRespeitandoDependenciasEConsultoriaNovaNasceCoerente() throws Exception {
        String banco = "v182_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target(anterior(banco)).load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                for (UUID id : new UUID[] {COMPLETA, SEM_SENSIVEL, SEM_ATUALIZACAO, RENOMEADA}) {
                    consultoria(st, id);
                }
                // O perfil personalizado tem tudo de que as três dependem, e mesmo assim fica de fora.
                st.execute("insert into perfil(id, consultoria_id, nome) values ('" + PERSONALIZADO + "', '" + COMPLETA
                        + "', 'Personalizado fictício')");
                st.execute("insert into perfil_permissao(perfil_id, codigo) values ('" + PERSONALIZADO + "', 'ALUNO_LER'), ('"
                        + PERSONALIZADO + "', 'ALUNO_SENSIVEL_LER'), ('" + PERSONALIZADO + "', 'ATUALIZACAO_LER')");
                // Treinador padrão que perdeu uma das dependências (editado pelo editor de perfis) não ganha a que depende dela.
                st.execute("delete from perfil_permissao where perfil_id = " + treinador(SEM_SENSIVEL) + " and codigo = 'ALUNO_SENSIVEL_LER'");
                st.execute("delete from perfil_permissao where perfil_id = " + treinador(SEM_ATUALIZACAO) + " and codigo = 'ATUALIZACAO_LER'");
                // O padrão renomeado segue sendo o padrão (o critério é o id).
                st.execute("update perfil set nome = 'Chefe dos treinos' where id = " + treinador(RENOMEADA));

                assertThat(flyway(banco).target(String.valueOf(VERSAO)).load().migrate().migrationsExecuted).isEqualTo(1);
                conferir(c);

                // Idempotente: rodar a regra de novo não muda nada.
                int antes = contar(c, "select count(*) from perfil_permissao");
                st.execute("select public.criar_permissoes_fotos_e_exames(id) from consultoria");
                assertThat(contar(c, "select count(*) from perfil_permissao")).isEqualTo(antes);
                conferir(c);

                // Tenant isolado: refazer a regra só para a COMPLETA não toca a SEM_ATUALIZACAO, que ainda não tem FOTO.
                st.execute("delete from perfil_permissao where perfil_id = " + treinador(COMPLETA) + " and codigo = any(array['"
                        + String.join("','", TRES) + "'])");
                st.execute("select public.criar_permissoes_fotos_e_exames('" + COMPLETA + "')");
                assertThat(codigos(c, treinador(COMPLETA))).containsAll(TRES);
                assertThat(codigos(c, treinador(SEM_ATUALIZACAO))).doesNotContain("FOTO_HISTORICA_ALTERAR");

                // Consultoria criada depois da migration já nasce com as três no Treinador padrão e em mais nenhum perfil.
                consultoria(st, NOVA);
                assertThat(codigos(c, treinador(NOVA))).containsAll(TRES);
                assertThat(contar(c, "select count(*) from perfil_permissao pp join perfil p on p.id = pp.perfil_id where p.consultoria_id = '"
                        + NOVA + "' and pp.codigo in ('FOTO_HISTORICA_ALTERAR','EXAME_LER','EXAME_ALTERAR')")).isEqualTo(3);
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    /** A maior migration abaixo da V182 que existe (o alvo do Flyway precisa de uma migration de verdade; há saltos de número). */
    private String anterior(String banco) {
        MigrationVersion v182 = MigrationVersion.fromVersion(String.valueOf(VERSAO));
        return Arrays.stream(flyway(banco).load().info().all()).map(MigrationInfo::getVersion)
                .filter(v -> v != null && v.compareTo(v182) < 0).max(MigrationVersion::compareTo).orElseThrow().getVersion();
    }

    private static void conferir(Connection c) throws SQLException {
        assertThat(codigos(c, treinador(COMPLETA))).containsAll(TRES);
        assertThat(codigos(c, treinador(RENOMEADA))).containsAll(TRES);
        // Sem ALUNO_SENSIVEL_LER: fica sem os exames, mas ganha as fotos (depende só de ATUALIZACAO_LER).
        assertThat(codigos(c, treinador(SEM_SENSIVEL))).contains("FOTO_HISTORICA_ALTERAR").doesNotContain("EXAME_LER", "EXAME_ALTERAR");
        // Sem ATUALIZACAO_LER: ganha os exames e fica sem as fotos.
        assertThat(codigos(c, treinador(SEM_ATUALIZACAO))).contains("EXAME_LER", "EXAME_ALTERAR").doesNotContain("FOTO_HISTORICA_ALTERAR");
        // Fora do backfill: personalizado, Nutricionista, Assistente e o Administrador (acesso total, sem linhas).
        assertThat(codigos(c, "'" + PERSONALIZADO + "'")).doesNotContainAnyElementsOf(TRES);
        for (UUID consultoria : new UUID[] {COMPLETA, SEM_SENSIVEL, SEM_ATUALIZACAO, RENOMEADA}) {
            for (String nome : new String[] {"Nutricionista", "Assistente", "Administrador"}) {
                assertThat(codigos(c, "md5('" + consultoria + "' || ':" + nome + "')::uuid")).doesNotContainAnyElementsOf(TRES);
            }
        }
    }

    private static String treinador(UUID consultoria) {
        return "md5('" + consultoria + "' || ':Treinador')::uuid";
    }

    private static void consultoria(Statement st, UUID id) throws SQLException {
        st.execute("insert into consultoria(id, nome, slug) values ('" + id + "', 'Consultoria fictícia V182', 'v182-" + id + "')");
    }

    private static List<String> codigos(Connection c, String perfilSql) throws SQLException {
        List<String> lista = new ArrayList<>();
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("select codigo from perfil_permissao where perfil_id = " + perfilSql)) {
            while (rs.next()) {
                lista.add(rs.getString(1));
            }
        }
        return lista;
    }

    private static int contar(Connection c, String sql) throws SQLException {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            return rs.getInt(1);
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
