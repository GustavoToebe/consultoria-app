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
 * V143 sobre dados da V142: a cópia de {@code inscricao_modelo_mensagem} para {@code layout_envio} não perde linha (nome em branco
 * ganha o nome padrão, nome que colide sem diferença de caixa ganha sufixo), converte só os três marcadores antigos, deixa cada
 * consultoria com exatamente um padrão INTERESSADO escolhido entre as linhas copiadas, apaga a estrutura da V045 e valida os CHECKs
 * novos. Usa outro banco na mesma instância, migrado até a V142. Só dados fictícios.
 */
class LayoutsEContratosMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-eeee-eeee-eeee-eeeeeeee1431");
    private static final UUID OUTRA = UUID.fromString("eeeeeeee-eeee-eeee-eeee-eeeeeeee1432");
    private static final UUID EM_BRANCO = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddd1431");
    private static final UUID VAZIO = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddd1432");
    private static final UUID DUPLICADO = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddd1433");
    private static final UUID MARCADOR = UUID.fromString("dddddddd-dddd-dddd-dddd-dddddddd1434");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v143CopiaTodosOsModelosComUmPadraoPorConsultoria() throws Exception {
        String banco = "v143_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("142").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                // O gatilho da V045 já cria Apresentação, Planos, Retomada e Boas-vindas (ordem 1 a 4) em cada consultoria.
                for (UUID consultoria : new UUID[]{CONSULTORIA, OUTRA}) {
                    st.execute("insert into consultoria(id, nome, slug) values ('" + consultoria + "', 'Consultoria fictícia V143', 'v143-"
                            + consultoria + "')");
                }
                // Em branco e primeiro na ordem: antes era descartado e ainda marcava o padrão.
                st.execute(modelo(EM_BRANCO, "   ", "Oi, {primeiro_nome}!", 0));
                st.execute(modelo(VAZIO, "", "Texto fictício.", 5));
                // Colide com "Planos" sem diferença de caixa (o índice novo é lower(nome); o antigo diferenciava).
                st.execute(modelo(DUPLICADO, "planos", "Texto fictício do plano {plano}.", 6));
                st.execute(modelo(MARCADOR, "Com marcador extra",
                        "{primeiro_nome}, veja {link} na {consultoria} sobre o {plano} e {Primeiro_Nome}.", 7));

                List<String> idsDeOrigem = new ArrayList<>();
                try (ResultSet rs = st.executeQuery("select id from inscricao_modelo_mensagem where consultoria_id in ('" + CONSULTORIA
                        + "', '" + OUTRA + "')")) {
                    while (rs.next()) {
                        idsDeOrigem.add(rs.getString(1));
                    }
                }
                assertThat(idsDeOrigem).hasSize(12);
                String apresentacaoDaOutra = texto(c, "select id from inscricao_modelo_mensagem where consultoria_id = '" + OUTRA
                        + "' and nome = 'Apresentação'");

                assertThat(flyway(banco).target("143").load().migrate().migrationsExecuted).isEqualTo(1);

                // Nenhuma linha se perdeu, cada uma com o próprio id.
                assertThat(contar(c, "select count(*) from layout_envio where id::text in ('" + String.join("', '", idsDeOrigem) + "')"))
                        .isEqualTo(12);
                assertThat(texto(c, nomeDe(EM_BRANCO))).isEqualTo("Modelo de mensagem");
                assertThat(texto(c, nomeDe(VAZIO))).isEqualTo("Modelo de mensagem (2)");
                assertThat(texto(c, nomeDe(DUPLICADO))).isEqualTo("planos (2)");
                assertThat(contar(c, "select count(*) from layout_envio where consultoria_id = '" + CONSULTORIA + "' and nome = 'Planos'"))
                        .isEqualTo(1);

                // Só os três marcadores antigos viram #TAGS#; o resto (e outra caixa) fica cru.
                assertThat(texto(c, "select conteudo from layout_envio where id = '" + MARCADOR + "'")).isEqualTo(
                        "#PESSOA.PRIMEIRO_NOME#, veja {link} na #CONSULTORIA.NOME# sobre o #PROPOSTA.PLANO# e {Primeiro_Nome}.");

                // Exatamente um padrão INTERESSADO por consultoria: o primeiro da ordem antiga entre as linhas copiadas.
                assertThat(texto(c, padraoDe(CONSULTORIA))).isEqualTo(EM_BRANCO.toString());
                assertThat(texto(c, padraoDe(OUTRA))).isEqualTo(apresentacaoDaOutra);
                for (UUID consultoria : new UUID[]{CONSULTORIA, OUTRA}) {
                    assertThat(contar(c, "select count(*) from layout_envio where consultoria_id = '" + consultoria
                            + "' and tipo_layout = 'INTERESSADO' and tipo_envio = 'WHATSAPP' and padrao")).isEqualTo(1);
                }

                // A estrutura da V045 sumiu.
                assertThat(contar(c, "select count(*) from (select to_regclass('public.inscricao_modelo_mensagem') t) x where t is not null"))
                        .isZero();
                assertThat(contar(c, "select count(*) from pg_proc where proname in "
                        + "('criar_modelos_mensagem_inscricao', 'consultoria_modelos_mensagem_inscricao')")).isZero();
                assertThat(contar(c, "select count(*) from pg_trigger where tgname = 'consultoria_modelos_mensagem_inscricao'")).isZero();

                // Os CHECKs novos ficaram validados (NOT VALID seguido de VALIDATE).
                assertThat(contar(c, "select count(*) from pg_constraint where conname in ('ck_contrato_modelo_texto', "
                        + "'ck_contrato_modelo_modalidade_sugerida', 'ck_contrato_texto_so_no_modelo') and convalidated")).isEqualTo(3);
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static String modelo(UUID id, String nome, String texto, int ordem) {
        return "insert into inscricao_modelo_mensagem(id, consultoria_id, nome, texto, ordem) values ('" + id + "', '" + CONSULTORIA
                + "', '" + nome + "', '" + texto + "', " + ordem + ")";
    }

    private static String nomeDe(UUID id) {
        return "select nome from layout_envio where id = '" + id + "'";
    }

    private static String padraoDe(UUID consultoria) {
        return "select id from layout_envio where consultoria_id = '" + consultoria
                + "' and tipo_layout = 'INTERESSADO' and tipo_envio = 'WHATSAPP' and padrao";
    }

    private static int contar(Connection c, String sql) throws Exception {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            rs.next();
            return rs.getInt(1);
        }
    }

    private static String texto(Connection c, String sql) throws Exception {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
            assertThat(rs.next()).isTrue();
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
