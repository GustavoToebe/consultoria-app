package br.com.treinos.api.receitas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import db.migration.V023__receitas_padrao_do_formato_novo;
import db.migration.V395__receitas_de_cardio;
import org.flywaydb.core.api.configuration.Configuration;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.sql.DataSource;
import java.sql.Connection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Receitas de cardio (docs/planos/cardio-e-hiit.md): consultoria nova já nasce com elas, a V395 as leva às que existem sem
 * duplicar nem mudar o que é do treinador, cada uma publica num exercício de cardio e a da equipe fica na consultoria dela.
 */
@AutoConfigureMockMvc
class ReceitasDeCardioIntegrationTest extends AbstractIntegrationTest {

    private static final List<String> NOMES = ReceitasPadrao.cardio().stream().map(ReceitasPadrao.Padrao::nome).toList();
    private static final String DE_CARDIO = " from receita where consultoria_id = ? and tipo = 'SERIES' and jsonb_path_exists(conteudo, '$.series[*].cardio.intervalos')";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private DataSource dataSource;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        consultoria = consultoriaDe(treinador);
    }

    @Test
    void consultoriaNovaNasceComCadaUmaUmaVez() throws Exception {
        List<JsonNode> daLista = api.get("/receitas?tipo=SERIES", treinador, 200).valueStream()
                .filter(r -> NOMES.contains(r.get("nome").asString())).toList();
        assertThat(daLista).extracting(r -> r.get("nome").asString()).containsExactlyElementsOf(NOMES);
        assertThat(daLista).allSatisfy(r -> assertThat(r.get("origem").asString()).isEqualTo("PADRAO"));
        rodar(new V395__receitas_de_cardio());
        assertThat(nomes(jdbc)).containsExactlyInAnyOrderElementsOf(NOMES);
    }

    @Test
    void aV395CompletaAConsultoriaQueJaExisteSemMexerNoQueEDoTreinador() throws Exception {
        apagarAsDeCardio(jdbc);
        // Uma receita do treinador com o nome de uma pronta, uma só dele e uma de séries que ele editou.
        jdbc.update("insert into receita (id, consultoria_id, tipo, nome, descricao, conteudo, ordem) values (?, ?, 'SERIES', 'Tabata', "
                + "'A minha.', cast(? as jsonb), 900)", UUID.randomUUID(), consultoria, "{\"series\":[{\"cardio\":{\"duracaoMin\":12,\"intervalos\":null}}]}");
        jdbc.update("update receita set descricao = 'Editada.' where consultoria_id = ? and nome = 'GVT 10×10'", consultoria);
        String antes = resto();

        rodar(new V395__receitas_de_cardio());
        assertThat(nomes(jdbc)).containsExactlyInAnyOrderElementsOf(NOMES);
        assertThat(jdbc.queryForMap("select descricao, origem, conteudo #>> '{series,0,cardio,duracaoMin}' as minutos from receita "
                + "where consultoria_id = ? and nome = 'Tabata'", consultoria))
                .containsEntry("descricao", "A minha.").containsEntry("origem", "CONSULTORIA").containsEntry("minutos", "12");
        assertThat(jdbc.queryForObject("select count(*)" + DE_CARDIO + " and origem = 'PADRAO' and ordem > 900", Long.class, consultoria))
                .isEqualTo(NOMES.size() - 1L);
        assertThat(resto()).isEqualTo(antes);
        // O contínuo sai com as cinco chaves de sempre (o pacote offline confere).
        assertThat(jdbc.queryForObject("select count(*)" + DE_CARDIO + " and nome = 'Leve de 30 min' and conteudo #> '{series,0,cardio,modo}' is null",
                Long.class, consultoria)).isEqualTo(1L);

        rodar(new V395__receitas_de_cardio());
        assertThat(nomes(jdbc)).containsExactlyInAnyOrderElementsOf(NOMES);
        assertThat(resto()).isEqualTo(antes);
    }

    /** Banco novo com consultoria já na V023: ela lê {@code todas()} e traz as de cardio; a V395 não pode repeti-las. */
    @Test
    void bancoNovoComConsultoriaNaV023NaoRecebeDuasVezes() throws Exception {
        try (Connection conexao = dataSource.getConnection()) {
            conexao.setAutoCommit(false);
            try {
                var noMesmo = new JdbcTemplate(new SingleConnectionDataSource(conexao, true));
                noMesmo.update("delete from receita where consultoria_id = ?", consultoria);
                new V023__receitas_padrao_do_formato_novo().migrate(contexto(conexao));
                assertThat(nomes(noMesmo)).containsExactlyInAnyOrderElementsOf(NOMES);
                new V395__receitas_de_cardio().migrate(contexto(conexao));
                assertThat(nomes(noMesmo)).containsExactlyInAnyOrderElementsOf(NOMES);
            } finally {
                conexao.rollback();
            }
        }
    }

    @Test
    void cadaReceitaPublicaNumExercicioDeCardio() throws Exception {
        UUID aluno = api.criarAluno(treinador, "Aluno fictício");
        for (ReceitasPadrao.Padrao receita : ReceitasPadrao.cardio()) {
            List<Serie> series = ((ReceitaSeries) receita.conteudo()).series().stream().map(s -> s.comUid(UUID.randomUUID())).toList();
            ConteudoTreino conteudo = new ConteudoTreino("Objetivo fictício", null, List.of(
                    new Sessao(UUID.randomUUID(), "Cardio", 1, "TREINO", null, null, null, List.of(
                            new ExercicioPlano(UUID.randomUUID(), null, "Esteira fictícia", "CARDIO", null, null, null, "nenhuma", series))),
                    new Sessao(UUID.randomUUID(), "Descanso", 7, "DESCANSO", null, null, null, List.of())));
            JsonNode plano = api.post("/alunos/" + aluno + "/planos-treino", treinador, Map.of("titulo", "Plano de teste"), 200);
            String id = plano.path("plano").path("id").asString();
            var salvo = api.put("/planos-treino/" + id + "/rascunho", treinador,
                    ApiDeTeste.rascunho("Plano de teste", conteudo, plano.path("plano").path("versao").asLong()), 200);
            api.post("/planos-treino/" + id + "/publicar", treinador,
                    Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        }
    }

    @Test
    void aEquipeSalvaASuaEOutraConsultoriaNaoVe() throws Exception {
        Object sit = json.valueToTree(ReceitasPadrao.cardio().get(6).conteudo());
        JsonNode criada = api.post("/receitas", treinador, Map.of("tipo", "SERIES", "nome", "Meu SIT fictício", "conteudo", sit), 200);
        assertThat(criada.get("origem").asString()).isEqualTo("CONSULTORIA");
        assertThat(criada.get("conteudo").get("series").get(0).get("cardio").get("protocolo").asString()).isEqualTo("SIT");
        String id = criada.get("id").asString();

        // Bloco sem prescrição não vira receita.
        api.post("/receitas", treinador, Map.of("tipo", "SERIES", "nome", "Vazia", "conteudo",
                Map.of("series", List.of(Map.of("cardio", Map.of("zona", 2))))), 400);

        JsonNode outra = api.novoTreinador();
        assertThat(api.get("/receitas?tipo=SERIES", outra, 200).valueStream().map(r -> r.get("id").asString())).doesNotContain(id);
        api.get("/receitas/" + id, outra, 404);
        api.put("/receitas/" + id, outra, Map.of("tipo", "SERIES", "nome", "Tomada", "conteudo", sit), 404);
        api.delete("/receitas/" + id, outra, 404);
    }

    private List<String> nomes(JdbcTemplate banco) {
        return banco.queryForList("select nome" + DE_CARDIO, String.class, consultoria);
    }

    private void apagarAsDeCardio(JdbcTemplate banco) {
        assertThat(banco.update("delete" + DE_CARDIO, consultoria)).isEqualTo(NOMES.size());
    }

    /** Tudo o que não é uma pronta de cardio, para provar que a migration não tocou. */
    private String resto() {
        return jdbc.queryForObject("select md5(string_agg(r::text, '|' order by id)) from receita r where consultoria_id = ? "
                + "and not (origem = 'PADRAO' and jsonb_path_exists(conteudo, '$.series[*].cardio.intervalos'))", String.class, consultoria);
    }

    private UUID consultoriaDe(JsonNode login) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class,
                UUID.fromString(login.path("usuario").path("id").asString()));
    }

    private void rodar(BaseJavaMigration migration) throws Exception {
        try (Connection conexao = dataSource.getConnection()) {
            migration.migrate(contexto(conexao));
        }
    }

    private static Context contexto(Connection conexao) {
        return new Context() {
            @Override
            public Configuration getConfiguration() {
                return null;
            }

            @Override
            public Connection getConnection() {
                return conexao;
            }
        };
    }
}
