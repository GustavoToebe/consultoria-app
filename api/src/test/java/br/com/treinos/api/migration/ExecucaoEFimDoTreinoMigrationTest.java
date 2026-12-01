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
 * V122: execução e fim do treino. A sessão concluída ganha nome, início e esforço sem mexer no que já havia
 * e o comentário passa a 1000; a nota do exercício e a mídia da sessão têm as constraints esperadas (a nota e o aviso dela saem
 * com a versão do treino); a marca nasce "via
 * Overtraining" ligada; a regra de atenção e a fila do push aceitam {@code NOTA_NO_TREINO} (sem pergunta e sem limite). O banco
 * novo é migrado até a V121 e só então recebe a V122. Só dados fictícios.
 */
class ExecucaoEFimDoTreinoMigrationTest extends AbstractIntegrationTest {

    private static final UUID CONSULTORIA = UUID.fromString("eeeeeeee-0000-0000-0000-000000000199");
    private static final UUID ALUNO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000001a1");
    private static final UUID PLANO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000001a2");
    private static final UUID VERSAO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000001a3");
    private static final UUID SESSAO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000001a4");
    private static final UUID USUARIO = UUID.fromString("eeeeeeee-0000-0000-0000-0000000001a5");

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v199AcrescentaOsCamposAsTabelasEOsTiposSemMexerNoQueJaExistia() throws Exception {
        String banco = "v199_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("121").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                st.execute("insert into consultoria(id, nome, slug) values ('" + CONSULTORIA + "', 'Consultoria fictícia V122', 'v199-" + banco + "')");
                st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ALUNO + "', '" + CONSULTORIA + "', 'Aluno fictício')");
                st.execute("insert into usuario(id, consultoria_id, email, nome, senha_hash, papel, aluno_id) values ('" + USUARIO + "', '"
                        + CONSULTORIA + "', 'v199-" + banco + "@teste.local', 'Usuário fictício', 'x', 'ALUNO', '" + ALUNO + "')");
                st.execute("insert into plano_treino(id, consultoria_id, aluno_id, titulo, rascunho) values ('" + PLANO + "', '"
                        + CONSULTORIA + "', '" + ALUNO + "', 'Treino', '{}'::jsonb)");
                st.execute("insert into plano_treino_versao(id, consultoria_id, plano_id, numero, titulo, conteudo, publicado_por) values ('"
                        + VERSAO + "', '" + CONSULTORIA + "', '" + PLANO + "', 1, 'Treino', '{}'::jsonb, '" + USUARIO + "')");
                st.execute("insert into sessao_concluida(id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida, resultado, "
                        + "comentario, alterado_no_aparelho_em) values ('" + SESSAO + "', '" + CONSULTORIA + "', '" + ALUNO + "', '" + VERSAO
                        + "', gen_random_uuid(), current_date, true, 'COMPLETA', 'comentário antigo', now())");
                st.execute("insert into regra_de_atencao(id, consultoria_id, tipo, limite) values (gen_random_uuid(), '" + CONSULTORIA
                        + "', 'NOTA_CAIU', 2)");

                assertThat(flyway(banco).target("122").load().migrate().migrationsExecuted).isEqualTo(1);

                // Sessão que já existia: campos novos nulos, resto intacto, comentário até 1000.
                assertThat(texto(c, "select concat_ws('|', nome, inicio_em::text, esforco::text, comentario) from sessao_concluida where id = '" + SESSAO + "'"))
                        .isEqualTo("comentário antigo");
                st.execute("update sessao_concluida set comentario = '" + "c".repeat(1000) + "', nome = '" + "n".repeat(120)
                        + "', inicio_em = now(), esforco = 10 where id = '" + SESSAO + "'");
                assertThatThrownBy(() -> st.execute("update sessao_concluida set comentario = '" + "c".repeat(1001) + "' where id = '" + SESSAO + "'"))
                        .hasMessageContaining("character varying(1000)");
                assertThatThrownBy(() -> st.execute("update sessao_concluida set nome = '" + "n".repeat(121) + "' where id = '" + SESSAO + "'"))
                        .hasMessageContaining("character varying(120)");
                assertThatThrownBy(() -> st.execute("update sessao_concluida set esforco = 11 where id = '" + SESSAO + "'"))
                        .hasMessageContaining("ck_sessao_concluida_esforco");
                assertThatThrownBy(() -> st.execute("update sessao_concluida set esforco = -1 where id = '" + SESSAO + "'"))
                        .hasMessageContaining("ck_sessao_concluida_esforco");

                // Marca: nasce ligada para a que já existia e para a nova.
                assertThat(texto(c, "select mostrar_via_overtraining::text from consultoria where id = '" + CONSULTORIA + "'")).isEqualTo("true");

                // Nota: chave natural única e texto até 300 (nulo = apagada).
                UUID exercicio = UUID.randomUUID();
                String insereNota = "insert into nota_de_exercicio(id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, exercicio_uid, "
                        + "data, texto, alterado_no_aparelho_em) values (gen_random_uuid(), '" + CONSULTORIA + "', '" + ALUNO + "', '" + VERSAO
                        + "', gen_random_uuid(), '" + exercicio + "', current_date, %s, now())";
                st.execute(String.format(insereNota, "'" + "t".repeat(300) + "'"));
                assertThatThrownBy(() -> st.execute(String.format(insereNota, "null"))).hasMessageContaining("nota_de_exercicio_chave_key");
                // "Visto" do treinador: nasce nulo.
                assertThat(texto(c, "select (visto_em is null)::text from nota_de_exercicio where aluno_id = '" + ALUNO + "' limit 1")).isEqualTo("true");
                assertThatThrownBy(() -> st.execute(String.format(insereNota, "'" + "t".repeat(301) + "'")))
                        .hasMessageContaining("character varying(300)");
                // Aluno de outra consultoria não casa com a FK composta.
                assertThatThrownBy(() -> st.execute("insert into nota_de_exercicio(id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, "
                        + "exercicio_uid, data, alterado_no_aparelho_em) values (gen_random_uuid(), gen_random_uuid(), '" + ALUNO + "', '" + VERSAO
                        + "', gen_random_uuid(), gen_random_uuid(), current_date, now())")).hasMessageContaining("violates foreign key");

                // Mídia: tipo e situação fechados, vai com a sessão (cascade).
                String insereMidia = "insert into sessao_midia(id, consultoria_id, aluno_id, sessao_concluida_id, tipo, ordem, tamanho, content_type, "
                        + "situacao, objeto_chave) values (gen_random_uuid(), '" + CONSULTORIA + "', '" + ALUNO + "', '" + SESSAO + "', %s, 1, 1000, "
                        + "'image/jpeg', %s, 'chave-ficticia')";
                st.execute(String.format(insereMidia, "'FOTO'", "'OK'"));
                st.execute(String.format(insereMidia, "'VIDEO'", "'PENDENTE'"));
                assertThatThrownBy(() -> st.execute(String.format(insereMidia, "'GIF'", "'OK'"))).hasMessageContaining("ck_sessao_midia_tipo");
                assertThatThrownBy(() -> st.execute(String.format(insereMidia, "'FOTO'", "'X'"))).hasMessageContaining("ck_sessao_midia_situacao");
                assertThat(texto(c, "select count(*)::text from sessao_midia where sessao_concluida_id = '" + SESSAO + "'")).isEqualTo("2");
                st.execute("delete from sessao_concluida where id = '" + SESSAO + "'");
                assertThat(texto(c, "select count(*)::text from sessao_midia where aluno_id = '" + ALUNO + "'")).isEqualTo("0");

                // Regra de atenção NOTA_NO_TREINO: sem pergunta e sem limite; com um deles, recusa; só uma por consultoria.
                st.execute("insert into regra_de_atencao(id, consultoria_id, tipo) values (gen_random_uuid(), '" + CONSULTORIA + "', 'NOTA_NO_TREINO')");
                assertThatThrownBy(() -> st.execute("insert into regra_de_atencao(id, consultoria_id, tipo, limite) values (gen_random_uuid(), '"
                        + CONSULTORIA + "', 'NOTA_NO_TREINO', 3)")).hasMessageContaining("ck_regra_atencao_limite");
                assertThatThrownBy(() -> st.execute("insert into regra_de_atencao(id, consultoria_id, tipo) values (gen_random_uuid(), '"
                        + CONSULTORIA + "', 'NOTA_NO_TREINO')")).hasMessageContaining("ux_regra_atencao_tipo_pergunta");
                assertThatThrownBy(() -> st.execute("insert into regra_de_atencao(id, consultoria_id, tipo) values (gen_random_uuid(), '"
                        + CONSULTORIA + "', 'OUTRO_TIPO')")).hasMessageContaining("ck_regra_atencao_tipo");

                // Fila do push: o tipo novo vale, os antigos continuam, o desconhecido não.
                for (String tipo : new String[] {"COMPROMISSO", "PLANO_LIBERADO", "ATUALIZACAO_ATENCAO", "NOTA_NO_TREINO"}) {
                    st.execute("insert into push_envio(id, consultoria_id, usuario_id, tipo) values (gen_random_uuid(), '" + CONSULTORIA + "', '"
                            + USUARIO + "', '" + tipo + "')");
                    st.execute("delete from push_envio where usuario_id = '" + USUARIO + "'");
                }
                assertThatThrownBy(() -> st.execute("insert into push_envio(id, consultoria_id, usuario_id, tipo) values (gen_random_uuid(), '"
                        + CONSULTORIA + "', '" + USUARIO + "', 'OUTRO')")).hasMessageContaining("ck_push_envio_tipo");

                // Push: corpo nulo por padrão e o pendente passa a ser único por (usuário, tipo, referência); sem referência = valor zero.
                String inserePush = "insert into push_envio(id, consultoria_id, usuario_id, tipo, corpo, referencia) values (gen_random_uuid(), '"
                        + CONSULTORIA + "', '" + USUARIO + "', 'NOTA_NO_TREINO', %s, %s)";
                st.execute(String.format(inserePush, "null", "'" + ALUNO + "'"));
                st.execute(String.format(inserePush, "'Ana escreveu uma nota em Agachamento'", "gen_random_uuid()"));
                assertThatThrownBy(() -> st.execute(String.format(inserePush, "null", "'" + ALUNO + "'")))
                        .hasMessageContaining("ux_push_envio_pendente");
                assertThatThrownBy(() -> st.execute(String.format(inserePush, "'" + "c".repeat(121) + "'", "gen_random_uuid()")))
                        .hasMessageContaining("character varying(120)");
                st.execute("insert into push_envio(id, consultoria_id, usuario_id) values (gen_random_uuid(), '" + CONSULTORIA + "', '" + USUARIO + "')");
                assertThatThrownBy(() -> st.execute("insert into push_envio(id, consultoria_id, usuario_id) values (gen_random_uuid(), '"
                        + CONSULTORIA + "', '" + USUARIO + "')")).hasMessageContaining("ux_push_envio_pendente");
                // Duas PENDENTE com a mesma chave só se uma está reservada para envio (reservado_por e reserva_ate andam juntos).
                String pendenteDe = "insert into push_envio(id, consultoria_id, usuario_id, tipo, referencia, reservado_por, reserva_ate) values "
                        + "(gen_random_uuid(), '" + CONSULTORIA + "', '" + USUARIO + "', 'PLANO_LIBERADO', '" + ALUNO + "', %s)";
                st.execute(String.format(pendenteDe, "null, null"));
                assertThatThrownBy(() -> st.execute(String.format(pendenteDe, "null, null"))).hasMessageContaining("ux_push_envio_pendente");
                st.execute("update push_envio set reservado_por = gen_random_uuid(), reserva_ate = now() + interval '1 minute' "
                        + "where tipo = 'PLANO_LIBERADO' and usuario_id = '" + USUARIO + "'");
                st.execute(String.format(pendenteDe, "null, null")); // a reservada não bloqueia o aviso novo
                st.execute(String.format(pendenteDe, "gen_random_uuid(), now() + interval '1 minute'")); // outra reservada também cabe
                assertThatThrownBy(() -> st.execute(String.format(pendenteDe, "null, null"))).hasMessageContaining("ux_push_envio_pendente");
                assertThat(texto(c, "select referencia::text from push_envio where consultoria_id = '" + CONSULTORIA + "' and tipo = 'COMPROMISSO'"))
                        .isEqualTo("00000000-0000-0000-0000-000000000000");

                // Aviso da nota no app: um por nota, só ids e datas, e sai com a nota (cascade).
                String nota = texto(c, "select id::text from nota_de_exercicio where aluno_id = '" + ALUNO + "' limit 1");
                String insereAviso = "insert into aviso_nota_no_treino(id, consultoria_id, aluno_id, nota_id) values (gen_random_uuid(), '"
                        + CONSULTORIA + "', '" + ALUNO + "', '" + nota + "')";
                st.execute(insereAviso);
                assertThatThrownBy(() -> st.execute(insereAviso)).hasMessageContaining("ux_aviso_nota_nota");
                assertThat(texto(c, "select (visto_em is null)::text || criado_em::date::text from aviso_nota_no_treino where nota_id = '" + nota + "'"))
                        .startsWith("true");
                st.execute("delete from nota_de_exercicio where id = '" + nota + "'");
                assertThat(texto(c, "select count(*)::text from aviso_nota_no_treino where aluno_id = '" + ALUNO + "'")).isEqualTo("0");

                // A nota sai com a versão (cascade) e o aviso vai junto pela nota; a sessão da versão já saiu acima.
                st.execute(String.format(insereNota, "'nota fictícia'"));
                st.execute("insert into aviso_nota_no_treino(id, consultoria_id, aluno_id, nota_id) select gen_random_uuid(), consultoria_id, "
                        + "aluno_id, id from nota_de_exercicio where aluno_id = '" + ALUNO + "'");
                st.execute("delete from plano_treino_versao where id = '" + VERSAO + "'");
                assertThat(texto(c, "select count(*)::text from nota_de_exercicio where aluno_id = '" + ALUNO + "'")).isEqualTo("0");
                assertThat(texto(c, "select count(*)::text from aviso_nota_no_treino where aluno_id = '" + ALUNO + "'")).isEqualTo("0");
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
