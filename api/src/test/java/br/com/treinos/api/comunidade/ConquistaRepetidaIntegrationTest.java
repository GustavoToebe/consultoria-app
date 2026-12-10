package br.com.treinos.api.comunidade;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Conquista gravada uma vez só mesmo com requisições simultâneas do mesmo aluno (log de 10/12: dois GET do ranking passavam pelo
 * {@code exists} e o segundo insert violava {@code uk_conquista_aluno_tipo}, dando 500). Só dados fictícios.
 */
@AutoConfigureMockMvc
class ConquistaRepetidaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ConquistaGravacao gravacao;

    private UUID aluno;
    private UUID consultoria;
    private JsonNode login;

    @BeforeEach
    void preparar() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        aluno = api.criarAluno(admin, "Caio Fictício Conquista");
        login = api.convidarEEntrar(admin, aluno);
        var treino = ApiDeTeste.treino();
        api.publicarTreino(admin, aluno, treino.conteudo());
        String versao = api.get("/aluno/painel", login, 200).get("treino").get("versaoId").asString();
        consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, aluno);
        // Dez sessões aceitas: cada avaliação desbloqueia dois tipos (PRIMEIRO_TREINO e TREINOS_10), o que alarga a janela da corrida.
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        for (int i = 0; i < 10; i++) {
            jdbc.update("insert into sessao_concluida(id,consultoria_id,aluno_id,plano_versao_id,sessao_uid,data,concluida,resultado,"
                    + "alterado_no_aparelho_em) values (?, ?, ?, ?::uuid, ?, ?, true, 'COMPLETA', now())",
                    UUID.randomUUID(), consultoria, aluno, versao, UUID.randomUUID(), hoje.minusDays(i));
        }
    }

    private int linhas(String tipo) {
        return jdbc.queryForObject("select count(*) from conquista_aluno where aluno_id = ? and tipo = ?", Integer.class, aluno, tipo);
    }

    @Test
    void rankingsSimultaneosDoMesmoAlunoGravamCadaConquistaUmaVez() throws Exception {
        int fios = 8;
        ExecutorService pool = Executors.newFixedThreadPool(fios);
        try {
            for (int rodada = 0; rodada < 5; rodada++) {
                jdbc.update("delete from conquista_aluno where aluno_id = ?", aluno);
                CountDownLatch largada = new CountDownLatch(1);
                List<Future<Integer>> resultados = new ArrayList<>();
                for (int i = 0; i < fios; i++) {
                    Callable<Integer> tarefa = () -> {
                        largada.await();
                        return mvc.perform(MockMvcRequestBuilders.get("/aluno/comunidade/ranking")
                                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                                .andReturn().getResponse().getStatus();
                    };
                    resultados.add(pool.submit(tarefa));
                }
                largada.countDown();
                for (Future<Integer> f : resultados) {
                    assertThat(f.get()).as("rodada %d", rodada).isEqualTo(200);
                }
                assertThat(linhas("PRIMEIRO_TREINO")).isEqualTo(1);
                assertThat(linhas("TREINOS_10")).isEqualTo(1);
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void gravarDuasVezesSemPassarPeloExistsDeixaUmaLinha() {
        gravacao.desbloquear(consultoria, aluno, TipoConquista.TREINOS_25);
        gravacao.desbloquear(consultoria, aluno, TipoConquista.TREINOS_25);

        assertThat(linhas("TREINOS_25")).isEqualTo(1);
        assertThat(jdbc.queryForObject("select titulo from conquista_aluno where aluno_id = ? and tipo = 'TREINOS_25'",
                String.class, aluno)).isEqualTo(TipoConquista.TREINOS_25.titulo());
    }
}
