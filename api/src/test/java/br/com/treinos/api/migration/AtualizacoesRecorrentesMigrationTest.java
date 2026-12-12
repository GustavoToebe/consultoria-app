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
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * V152 (aditiva): toda pasta vira um item "No fim do período" com o questionário dela, cada atualização existente fica ligada
 * a ele (sequência 0), cada consultoria ganha a lista padrão (e a nova, pelo gatilho), e nada do que o código atual lê muda:
 * a impressão digital de atualizacao (colunas da V151), pasta_plano, atualizacao_foto e das linhas do painel é a mesma antes
 * e depois. Banco próprio na mesma instância, migrado até a V151. Só dados fictícios.
 */
class AtualizacoesRecorrentesMigrationTest extends AbstractIntegrationTest {

    private static final String A = "eeeeeeee-0000-0000-0000-00000000152a";
    private static final String B = "eeeeeeee-0000-0000-0000-00000000152b";
    private static final String NOVA = "eeeeeeee-0000-0000-0000-00000000152c";
    private static final String ALUNO_A = "eeeeeeee-0000-0000-0001-00000000152a";
    private static final String ALUNO_B = "eeeeeeee-0000-0000-0001-00000000152b";
    private static final String P_ENVIADA = "eeeeeeee-0000-0000-0002-000000000001";
    private static final String P_SEM_LINHA = "eeeeeeee-0000-0000-0002-000000000002";
    private static final String P_ARQUIVADA = "eeeeeeee-0000-0000-0002-000000000003";
    private static final String P_SO_ATRASO = "eeeeeeee-0000-0000-0002-000000000004";
    private static final String P_DE_B = "eeeeeeee-0000-0000-0002-000000000005";
    private static final String U_ENVIADA = "eeeeeeee-0000-0000-0003-000000000001";
    private static final String U_REVISADA = "eeeeeeee-0000-0000-0003-000000000003";
    private static final String U_SO_ATRASO = "eeeeeeee-0000-0000-0003-000000000004";
    private static final String FOTO = "eeeeeeee-0000-0000-0004-000000000001";

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    @Test
    void v152ConverteCadaPastaNoItemDoFimSemMudarOQueOCodigoAtualLe() throws Exception {
        String banco = "v152_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("151").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                montarCenario(c, st, banco);
                String colunasDaAtualizacao = texto(c, "select string_agg(column_name, ', ' order by ordinal_position)"
                        + " from information_schema.columns where table_schema = 'public' and table_name = 'atualizacao'");
                List<String> antes = medir(c, colunasDaAtualizacao);

                assertThat(flyway(banco).target("152").load().migrate().migrationsExecuted).isEqualTo(1);

                // Números iguais: o que o código atual lê ficou idêntico, linha a linha.
                assertThat(medir(c, colunasDaAtualizacao)).isEqualTo(antes);

                // Cada pasta (arquivada ou não, das duas consultorias) com um FIM vivo, o questionário e o criado_em dela.
                assertThat(numero(c, "select count(*) from atualizacao_item where pasta_id is not null")).isEqualTo(5);
                assertThat(numero(c, "select count(*) from pasta_plano p join atualizacao_item i on i.pasta_id = p.id"
                        + " and i.consultoria_id = p.consultoria_id and i.tipo = 'FIM' and i.removido_em is null"
                        + " and i.semanas is null and i.data is null and i.criado_em = p.criado_em"
                        + " and i.questionario_id is not distinct from p.questionario_id")).isEqualTo(5);
                assertThat(numero(c, "select count(*) from atualizacao_item where pasta_id = '" + P_ENVIADA + "' and questionario_id is not null"))
                        .isEqualTo(1);

                // Cada atualização existente ligada ao FIM da própria pasta, sequência 0; a pasta sem linha continua sem linha.
                assertThat(numero(c, "select count(*) from atualizacao")).isEqualTo(3);
                assertThat(numero(c, "select count(*) from atualizacao a join atualizacao_item i on i.id = a.item_id"
                        + " and i.pasta_id = a.pasta_id and i.tipo = 'FIM' where a.sequencia = 0")).isEqualTo(3);
                assertThat(numero(c, "select count(*) from atualizacao where pasta_id = '" + P_SEM_LINHA + "'")).isZero();
                assertThat(texto(c, "select atualizacao_id::text from atualizacao_foto where id = '" + FOTO + "'")).isEqualTo(U_ENVIADA);
                assertThat(texto(c, "select convalidated::text from pg_constraint where conname = 'fk_atualizacao_item'")).isEqualTo("true");

                // Lista padrão: um FIM (questionário do aluno) por consultoria; a consultoria nova ganha pelo gatilho.
                st.execute("insert into consultoria(id, nome, slug) values ('" + NOVA + "', 'Consultoria fictícia nova V152', 'v152n-" + banco + "')");
                for (String consultoria : List.of(A, B, NOVA)) {
                    assertThat(numero(c, "select count(*) from atualizacao_item where consultoria_id = '" + consultoria
                            + "' and pasta_id is null and tipo = 'FIM' and questionario_id is null")).isEqualTo(1);
                    assertThat(numero(c, "select count(*) from atualizacao_item where consultoria_id = '" + consultoria
                            + "' and pasta_id is null")).isEqualTo(1);
                }

                // Isolamento: item na pasta de outra consultoria, questionário de outra consultoria e atualização ligada ao item
                // de outra pasta (ou à lista padrão) são recusados pelas FKs compostas.
                String questionarioDeB = texto(c, "select id::text from questionario where consultoria_id = '" + B + "' limit 1");
                assertThatThrownBy(() -> st.execute("insert into atualizacao_item(id, consultoria_id, pasta_id, tipo) values (gen_random_uuid(), '"
                        + A + "', '" + P_DE_B + "', 'MENSAL')")).hasMessageContaining("fk_atualizacao_item_pasta");
                assertThatThrownBy(() -> st.execute("insert into atualizacao_item(id, consultoria_id, pasta_id, tipo, questionario_id) values"
                        + " (gen_random_uuid(), '" + A + "', '" + P_SEM_LINHA + "', 'MENSAL', '" + questionarioDeB + "')"))
                        .hasMessageContaining("fk_atualizacao_item_questionario");
                assertThatThrownBy(() -> st.execute("update atualizacao set item_id = (select id from atualizacao_item where pasta_id = '"
                        + P_SEM_LINHA + "') where id = '" + U_ENVIADA + "'")).hasMessageContaining("fk_atualizacao_item");
                assertThatThrownBy(() -> st.execute("update atualizacao set item_id = (select id from atualizacao_item where consultoria_id = '"
                        + A + "' and pasta_id is null) where id = '" + U_ENVIADA + "'")).hasMessageContaining("fk_atualizacao_item");

                // Regras do item: um FIM vivo por pasta (o removido libera), DATA só na pasta, semanas de 1 a 12.
                assertThatThrownBy(() -> st.execute("insert into atualizacao_item(id, consultoria_id, pasta_id, tipo) values (gen_random_uuid(), '"
                        + A + "', '" + P_SEM_LINHA + "', 'FIM')")).hasMessageContaining("ux_atualizacao_item_fim_da_pasta");
                st.execute("update atualizacao_item set removido_em = now() where pasta_id = '" + P_SEM_LINHA + "'");
                st.execute("insert into atualizacao_item(id, consultoria_id, pasta_id, tipo) values (gen_random_uuid(), '" + A + "', '" + P_SEM_LINHA + "', 'FIM')");
                assertThatThrownBy(() -> st.execute("insert into atualizacao_item(id, consultoria_id, tipo) values (gen_random_uuid(), '"
                        + A + "', 'FIM')")).hasMessageContaining("ux_atualizacao_item_fim_padrao");
                assertThatThrownBy(() -> st.execute("insert into atualizacao_item(id, consultoria_id, tipo, data) values (gen_random_uuid(), '"
                        + A + "', 'DATA', date '2027-01-15')")).hasMessageContaining("ck_atualizacao_item_data_so_na_pasta");
                assertThatThrownBy(() -> st.execute("insert into atualizacao_item(id, consultoria_id, pasta_id, tipo, semanas) values (gen_random_uuid(), '"
                        + A + "', '" + P_SEM_LINHA + "', 'SEMANAS', 13)")).hasMessageContaining("ck_atualizacao_item_semanas");
                assertThatThrownBy(() -> st.execute("insert into atualizacao_item(id, consultoria_id, pasta_id, tipo, semanas) values (gen_random_uuid(), '"
                        + A + "', '" + P_SEM_LINHA + "', 'MENSAL', 2)")).hasMessageContaining("ck_atualizacao_item_semanas");
                assertThatThrownBy(() -> st.execute("insert into atualizacao_item(id, consultoria_id, pasta_id, tipo) values (gen_random_uuid(), '"
                        + A + "', '" + P_SEM_LINHA + "', 'DATA')")).hasMessageContaining("ck_atualizacao_item_data");
                st.execute("insert into atualizacao_item(id, consultoria_id, pasta_id, tipo, semanas) values (gen_random_uuid(), '"
                        + A + "', '" + P_SEM_LINHA + "', 'SEMANAS', 1)");

                // O código atual continua igual: cria a linha da pasta sem item (nulo passa) e o UNIQUE (pasta_id) segue valendo.
                st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, data_atualizacao, estado) values (gen_random_uuid(), '"
                        + B + "', '" + ALUNO_B + "', '" + P_DE_B + "', date '2027-01-31', 'ABERTA')");
                assertThatThrownBy(() -> st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, data_atualizacao, estado)"
                        + " values (gen_random_uuid(), '" + A + "', '" + ALUNO_A + "', '" + P_ENVIADA + "', date '2027-01-31', 'ABERTA')"))
                        .hasMessageContaining("atualizacao_pasta_id_key");

                // Apagar um questionário em uso esvazia a pasta e os itens (SET NULL nas duas FKs), sem barrar a exclusão
                // (o QuestionarioService transforma qualquer violação em 409 QUESTIONARIO_EM_USO).
                String copia = texto(c, "insert into questionario select (jsonb_populate_record(null::questionario, to_jsonb(q)"
                        + " || jsonb_build_object('id', gen_random_uuid(), 'nome', q.nome || ' (cópia do teste)', 'padrao', false))).* from questionario q where q.consultoria_id = '" + A
                        + "' limit 1 returning id::text");
                st.execute("update pasta_plano set questionario_id = '" + copia + "' where id = '" + P_SEM_LINHA + "'");
                st.execute("update atualizacao_item set questionario_id = '" + copia + "' where pasta_id = '" + P_SEM_LINHA + "'");
                st.execute("delete from questionario where id = '" + copia + "'");
                assertThat(numero(c, "select count(*) from pasta_plano where id = '" + P_SEM_LINHA + "' and questionario_id is null")).isEqualTo(1);
                assertThat(numero(c, "select count(*) from atualizacao_item where pasta_id = '" + P_SEM_LINHA + "' and questionario_id is not null")).isZero();

                // Apagar a pasta (sem linha) leva os itens dela junto.
                st.execute("delete from pasta_plano where id = '" + P_SEM_LINHA + "'");
                assertThat(numero(c, "select count(*) from atualizacao_item where pasta_id = '" + P_SEM_LINHA + "'")).isZero();
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    private static final String P_NOVA_DO_CODIGO_ANTIGO = "eeeeeeee-0000-0000-0002-000000000006";
    private static final String P_ENVIO_DO_CODIGO_ANTIGO = "eeeeeeee-0000-0000-0002-000000000007";
    private static final String P_SEM_FIM = "eeeeeeee-0000-0000-0002-000000000008";
    private static final String P_ARQUIVADA_SEM_LINHA = "eeeeeeee-0000-0000-0002-000000000009";
    private static final String U_DO_CODIGO_ANTIGO = "eeeeeeee-0000-0000-0003-000000000007";

    /**
     * V153 (fecha, passo 2): o que o código antigo gravou entre os deploys (pasta sem item, linha sem item, questionário trocado
     * na pasta) é ligado, a pasta sem linha ganha a ABERTA do fim e as leituras do painel e dos Números (as mesmas consultas
     * que se rodam na produção antes e depois do deploy) dão o mesmo resultado, linha a linha.
     */
    @Test
    void v153LigaOQueOCodigoAntigoGravouEAsLeiturasDoPainelEDosNumerosFicamIguais() throws Exception {
        String banco = "v153_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("151").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                montarCenario(c, st, banco);
                pasta(st, P_ARQUIVADA_SEM_LINHA, A, ALUNO_A, "null", true, "2026-09-01");
                assertThat(flyway(banco).target("152").load().migrate().migrationsExecuted).isEqualTo(1);

                // O código antigo, entre os dois deploys: pasta nova (sem item), envio numa pasta nova, troca do questionário
                // da pasta e pasta sem fim.
                String questionario = texto(c, "select id::text from questionario where consultoria_id = '" + A + "' order by id limit 1");
                pasta(st, P_NOVA_DO_CODIGO_ANTIGO, A, ALUNO_A, "'" + questionario + "'", false, "2026-12-11");
                pasta(st, P_ENVIO_DO_CODIGO_ANTIGO, B, ALUNO_B, "null", false, "2026-11-20");
                st.execute("insert into pasta_plano(id, consultoria_id, aluno_id, titulo, criado_em) values ('" + P_SEM_FIM + "', '" + A
                        + "', '" + ALUNO_A + "', 'Pasta fictícia sem período', now())");
                st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, data_atualizacao, estado, respostas, enviada_em,"
                        + " questionario_versao_id) values ('" + U_DO_CODIGO_ANTIGO + "', '" + B + "', '" + ALUNO_B + "', '"
                        + P_ENVIO_DO_CODIGO_ANTIGO + "', date '2026-12-20', 'ENVIADA', '{\"p1\": \"Ok\"}', now(), '"
                        + texto(c, "select v.id::text from questionario_versao v join questionario q on q.id = v.questionario_id where q.consultoria_id = '"
                                + B + "' order by v.id limit 1") + "')");
                st.execute("update pasta_plano set questionario_id = '" + questionario + "' where id = '" + P_SO_ATRASO + "'");
                List<String> antes = lerComoOPainelEOsNumeros(c);

                assertThat(flyway(banco).target("153").load().migrate().migrationsExecuted).isEqualTo(1);

                // As mesmas consultas dão o mesmo resultado (a pasta sem linha passa a ter a linha ABERTA no fim).
                assertThat(lerComoOPainelEOsNumeros(c)).isEqualTo(antes);
                // Toda linha ligada ao FIM da própria pasta, coluna obrigatória e sem o UNIQUE (pasta_id).
                assertThat(numero(c, "select count(*) from atualizacao where item_id is null")).isZero();
                assertThat(texto(c, "select is_nullable from information_schema.columns where table_name = 'atualizacao' and column_name = 'item_id'"))
                        .isEqualTo("NO");
                assertThat(numero(c, "select count(*) from pg_constraint where conname = 'atualizacao_pasta_id_key'")).isZero();
                assertThat(numero(c, "select count(*) from atualizacao a join atualizacao_item i on i.id = a.item_id and i.pasta_id = a.pasta_id"
                        + " and i.tipo = 'FIM' where a.sequencia = 0")).isEqualTo(numero(c, "select count(*) from atualizacao"));
                // As pastas sem linha não arquivadas e com fim ganham a ABERTA no fim; a sem fim e a arquivada, não.
                for (String p : List.of(P_SEM_LINHA, P_NOVA_DO_CODIGO_ANTIGO)) {
                    assertThat(numero(c, "select count(*) from atualizacao a join pasta_plano p on p.id = a.pasta_id where a.pasta_id = '" + p
                            + "' and a.estado = 'ABERTA' and a.data_atualizacao = p.fim and a.respostas = '{}'::jsonb")).as(p).isEqualTo(1);
                }
                for (String p : List.of(P_SEM_FIM, P_ARQUIVADA_SEM_LINHA)) {
                    assertThat(numero(c, "select count(*) from atualizacao where pasta_id = '" + p + "'")).as(p).isZero();
                    assertThat(numero(c, "select count(*) from atualizacao_item where pasta_id = '" + p + "' and tipo = 'FIM'")).as(p).isEqualTo(1);
                }
                // A pasta do código antigo ganhou o FIM com o questionário dela; a troca feita na pasta chegou ao FIM.
                for (String p : List.of(P_NOVA_DO_CODIGO_ANTIGO, P_SO_ATRASO)) {
                    assertThat(texto(c, "select questionario_id::text from atualizacao_item where pasta_id = '" + p + "' and tipo = 'FIM'"))
                            .as(p).isEqualTo(questionario);
                }
                assertThat(texto(c, "select i.pasta_id::text from atualizacao a join atualizacao_item i on i.id = a.item_id where a.id = '"
                        + U_DO_CODIGO_ANTIGO + "'")).isEqualTo(P_ENVIO_DO_CODIGO_ANTIGO);
                // O envio e a foto de antes continuam onde estavam.
                assertThat(texto(c, "select atualizacao_id::text from atualizacao_foto where id = '" + FOTO + "'")).isEqualTo(U_ENVIADA);
                // Agora cabe mais de uma ocorrência por pasta; a mesma (item, sequência) não.
                String fim = texto(c, "select id::text from atualizacao_item where pasta_id = '" + P_SEM_LINHA + "' and tipo = 'FIM'");
                String semanal = texto(c, "insert into atualizacao_item(id, consultoria_id, pasta_id, tipo, semanas) values (gen_random_uuid(), '"
                        + A + "', '" + P_SEM_LINHA + "', 'SEMANAS', 1) returning id::text");
                st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, item_id, sequencia, data_atualizacao, estado)"
                        + " values (gen_random_uuid(), '" + A + "', '" + ALUNO_A + "', '" + P_SEM_LINHA + "', '" + semanal + "', 1, date '2026-12-17', 'ABERTA')");
                assertThatThrownBy(() -> st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, item_id, sequencia,"
                        + " data_atualizacao, estado) values (gen_random_uuid(), '" + A + "', '" + ALUNO_A + "', '" + P_SEM_LINHA + "', '" + fim
                        + "', 0, date '2027-01-09', 'ABERTA')")).hasMessageContaining("atualizacao_item_id_sequencia_key");
                assertThatThrownBy(() -> st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, data_atualizacao, estado)"
                        + " values (gen_random_uuid(), '" + A + "', '" + ALUNO_A + "', '" + P_SEM_LINHA + "', date '2027-01-09', 'ABERTA')"))
                        .hasMessageContaining("item_id");
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    /**
     * O que o painel e os Números leem, numa forma que vale antes da V153 (código antigo: pasta sem linha = ocorrência do fim) e
     * depois (código novo: toda ocorrência é linha): a ocorrência de cada pasta não arquivada com fim ({@code left join}, data
     * caindo no fim) e as candidatas dos Números (toda linha mais a pasta sem linha), com estado, prazo, atraso e envio.
     */
    private static List<String> lerComoOPainelEOsNumeros(Connection c) throws SQLException {
        return List.of(
                texto(c, "select coalesce(string_agg(p.id || ':' || coalesce(u.data_atualizacao, p.fim) || ':' || coalesce(u.estado, 'ABERTA')"
                        + " || ':' || coalesce(u.atraso_ate::text, '-'), '|' order by p.id), '')"
                        + " from pasta_plano p left join atualizacao u on u.pasta_id = p.id where not p.arquivado and p.fim is not null"),
                texto(c, "select coalesce(string_agg(p.id || ':' || coalesce(u.data_atualizacao, p.fim) || ':' || coalesce(u.atraso_ate::text, '-')"
                        + " || ':' || coalesce(u.enviada_em::text, '-'), '|' order by p.id, coalesce(u.data_atualizacao, p.fim)), '')"
                        + " from pasta_plano p left join atualizacao u on u.pasta_id = p.id"
                        + " where u.id is not null or (not p.arquivado and p.fim is not null)"));
    }

    private static void montarCenario(Connection c, Statement st, String banco) throws SQLException {
        st.execute("insert into consultoria(id, nome, slug) values ('" + A + "', 'Consultoria fictícia A V152', 'v152a-" + banco + "')");
        st.execute("insert into consultoria(id, nome, slug) values ('" + B + "', 'Consultoria fictícia B V152', 'v152b-" + banco + "')");
        st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ALUNO_A + "', '" + A + "', 'Aluno fictício A')");
        st.execute("insert into aluno(id, consultoria_id, nome) values ('" + ALUNO_B + "', '" + B + "', 'Aluno fictício B')");
        // Questionário e versão publicados que o gatilho da consultoria já cria.
        String questionario = texto(c, "select q.id::text from questionario q join questionario_versao v on v.questionario_id = q.id"
                + " where q.consultoria_id = '" + A + "' order by q.id limit 1");
        String versao = texto(c, "select id::text from questionario_versao where questionario_id = '" + questionario + "' order by numero limit 1");

        pasta(st, P_ENVIADA, A, ALUNO_A, "'" + questionario + "'", false, "2026-10-01");
        pasta(st, P_SEM_LINHA, A, ALUNO_A, "null", false, "2026-12-10");
        pasta(st, P_ARQUIVADA, A, ALUNO_A, "'" + questionario + "'", true, "2026-08-01");
        pasta(st, P_SO_ATRASO, A, ALUNO_A, "null", false, "2026-11-01");
        pasta(st, P_DE_B, B, ALUNO_B, "null", false, "2026-12-01");

        st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, data_atualizacao, estado, respostas, enviada_em,"
                + " atraso_ate, atraso_motivo, atraso_avisado_em, questionario_versao_id) values ('" + U_ENVIADA + "', '" + A + "', '"
                + ALUNO_A + "', '" + P_ENVIADA + "', date '2026-10-31', 'ENVIADA', '{\"p1\": \"Dormi bem\"}', now(), date '2026-11-05',"
                + " 'Viagem fictícia', now(), '" + versao + "')");
        st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, data_atualizacao, estado, respostas, enviada_em,"
                + " feedback, feedback_em, questionario_versao_id) values ('" + U_REVISADA + "', '" + A + "', '" + ALUNO_A + "', '"
                + P_ARQUIVADA + "', date '2026-08-31', 'REVISADA', '{\"p1\": \"Ok\"}', now(), 'Feedback fictício', now(), '" + versao + "')");
        st.execute("insert into atualizacao(id, consultoria_id, aluno_id, pasta_id, data_atualizacao, estado, atraso_ate, atraso_motivo,"
                + " atraso_avisado_em) values ('" + U_SO_ATRASO + "', '" + A + "', '" + ALUNO_A + "', '" + P_SO_ATRASO + "',"
                + " date '2026-11-30', 'ABERTA', date '2026-12-05', 'Motivo fictício', now())");
        st.execute("insert into atualizacao_foto(id, consultoria_id, aluno_id, pasta_id, atualizacao_id, pergunta_id, tamanho, ligada_em) values ('"
                + FOTO + "', '" + A + "', '" + ALUNO_A + "', '" + P_ENVIADA + "', '" + U_ENVIADA + "', 'p1', 1000, now())");
    }

    private static void pasta(Statement st, String id, String consultoria, String aluno, String questionario, boolean arquivada,
                              String inicio) throws SQLException {
        st.execute("insert into pasta_plano(id, consultoria_id, aluno_id, titulo, inicio, fim, criado_em, arquivado, questionario_id)"
                + " values ('" + id + "', '" + consultoria + "', '" + aluno + "', 'Pasta fictícia', date '" + inicio + "', date '" + inicio
                + "' + 30, timestamptz '" + inicio + " 09:30:00-03', " + arquivada + ", " + questionario + ")");
    }

    /**
     * O que o código atual lê das atualizações: as linhas (só as colunas da V151), as pastas, as fotos, as linhas do painel
     * ({@code left join} da pasta não arquivada com a atualização, data caindo no fim) e as contagens por estado e atraso.
     */
    private static List<String> medir(Connection c, String colunasDaAtualizacao) throws SQLException {
        List<String> medidas = new ArrayList<>();
        medidas.add(texto(c, "select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from (select " + colunasDaAtualizacao
                + " from atualizacao) t"));
        medidas.add(texto(c, "select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from pasta_plano t"));
        medidas.add(texto(c, "select md5(coalesce(string_agg(t::text, '|' order by t.id), '')) from atualizacao_foto t"));
        medidas.add(texto(c, "select coalesce(string_agg(p.id || ':' || coalesce(u.id::text, '-') || ':' || coalesce(u.data_atualizacao, p.fim)"
                + " || ':' || coalesce(u.estado, '-') || ':' || coalesce(u.atraso_ate::text, '-'), '|' order by p.id), '')"
                + " from pasta_plano p left join atualizacao u on u.pasta_id = p.id where not p.arquivado"));
        medidas.add(texto(c, "select coalesce(string_agg(estado || '=' || n, ',' order by estado), '') from"
                + " (select estado, count(*) n from atualizacao group by estado) x"));
        medidas.add(texto(c, "select count(*) filter (where atraso_ate is not null) || '/' || count(*) filter (where enviada_em is null)"
                + " from atualizacao"));
        return medidas;
    }

    private static int numero(Connection c, String sql) throws SQLException {
        return Integer.parseInt(texto(c, sql));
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
