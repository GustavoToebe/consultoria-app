package br.com.treinos.api.treino;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.treino.ConteudoTreino.Semana;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Treino separado por semanas (docs/planos/treino-semanas-14-12.md): publica com 2 semanas (a raiz fica vazia), o aluno
 * registra uma sessão da semana 2 (o índice da versão conhece todas as semanas) sem duplicar ao reenviar, a versão
 * publicada não muda quando o rascunho muda, e a forma inválida dá 422 no caminho da semana. Só dados fictícios.
 */
@AutoConfigureMockMvc
class TreinoPorSemanasIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício das Semanas");
    }

    @Test
    void publicaDuasSemanasEOAlunoRegistraASessaoDaSemana2SemDuplicar() throws Exception {
        ConteudoTreino base = ApiDeTeste.treino().conteudo();
        // Semana 2 = cópia da 1 com uids novos (o "+ Adicionar semana" do editor).
        ConteudoTreino semana2 = base.comUidsNovos();
        ConteudoTreino porSemanas = new ConteudoTreino(base.objetivo(), base.orientacoes(), List.of(), base.metodologia(),
                List.of(new Semana(base.sessoesOuVazio()), new Semana(semana2.sessoesOuVazio())));
        JsonNode publicado = api.publicarTreino(treinador, alunoId, porSemanas);
        String planoId = publicado.get("plano").get("id").asString();

        JsonNode versao = api.get("/planos-treino/" + planoId + "/versoes/1", treinador, 200).get("conteudo");
        assertThat(versao.get("sessoes")).isEmpty();
        assertThat(versao.get("semanas")).hasSize(2);
        assertThat(versao.get("semanas").get(1).get("sessoes").get(0).get("uid").asString())
                .isEqualTo(semana2.sessoesOuVazio().get(0).uid().toString());

        JsonNode aluno = api.convidarEEntrar(treinador, alunoId);
        JsonNode painel = api.get("/aluno/painel", aluno, 200).get("treino");
        String versaoId = painel.get("versaoId").asString();
        assertThat(painel.get("conteudo").get("semanas")).hasSize(2);

        UUID id = UUID.randomUUID();
        Map<String, Object> registro = new LinkedHashMap<>();
        registro.put("id", id.toString());
        registro.put("planoVersaoId", versaoId);
        registro.put("sessaoUid", semana2.sessoesOuVazio().get(0).uid().toString());
        registro.put("data", LocalDate.now(Fuso.BRASILIA).toString());
        registro.put("concluida", true);
        registro.put("resultado", "COMPLETA");
        registro.put("duracaoSegundos", 1800);
        registro.put("alteradoNoAparelhoEm", Instant.now().toString());
        Map<String, Object> lote = Map.of("registros", List.of(registro));
        api.marcarSerie(aluno, versaoId, semana2.sessoesOuVazio().get(0).uid().toString(), LocalDate.now(Fuso.BRASILIA));
        assertThat(api.post("/aluno/sessoes-concluidas", aluno, lote, 200).get("resultados").get(0).get("situacao").asString())
                .isEqualTo("ACEITO");
        assertThat(api.post("/aluno/sessoes-concluidas", aluno, lote, 200).get("resultados").get(0).get("situacao").asString())
                .isEqualTo("IGNORADO_ANTIGO");
        JsonNode lidas = api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes");
        assertThat(lidas).hasSize(1);
        assertThat(lidas.get(0).get("sessaoNome").asString()).isEqualTo("Segunda - Costas");

        // Publicado é imutável: o rascunho volta a uma semana só e a versão 1 continua com as duas.
        JsonNode detalhe = api.get("/planos-treino/" + planoId, treinador, 200);
        api.put("/planos-treino/" + planoId + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano de teste", base, detalhe.get("plano").get("versao").asLong()), 200);
        assertThat(api.get("/planos-treino/" + planoId + "/versoes/1", treinador, 200).get("conteudo").get("semanas")).hasSize(2);
        // Sem semanas o JSON não leva o campo (contrato de sempre).
        assertThat(api.get("/planos-treino/" + planoId, treinador, 200).get("rascunho").has("semanas")).isFalse();
    }

    @Test
    void serieENotaDaSemana2SincronizamPeloIndiceDaVersao() throws Exception {
        ConteudoTreino base = ApiDeTeste.treino().conteudo();
        ConteudoTreino semana2 = base.comUidsNovos();
        api.publicarTreino(treinador, alunoId, new ConteudoTreino(base.objetivo(), base.orientacoes(), List.of(), base.metodologia(),
                List.of(new Semana(base.sessoesOuVazio()), new Semana(semana2.sessoesOuVazio()))));
        JsonNode aluno = api.convidarEEntrar(treinador, alunoId);
        String versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        ConteudoTreino.Sessao sessao = semana2.sessoesOuVazio().get(0);
        ConteudoTreino.ExercicioPlano exercicio = sessao.exerciciosOuVazio().get(0);
        String hoje = LocalDate.now(Fuso.BRASILIA).toString();

        // Série de trabalho da Semana 2 (uids que só existem em semanas[1]): o índice da versão a acha.
        Map<String, Object> serie = new LinkedHashMap<>();
        serie.put("id", UUID.randomUUID().toString());
        serie.put("planoVersaoId", versaoId);
        serie.put("sessaoUid", sessao.uid().toString());
        serie.put("exercicioUid", exercicio.uid().toString());
        serie.put("serieUid", exercicio.seriesOuVazio().get(1).uid().toString());
        serie.put("data", hoje);
        serie.put("carga", "40");
        serie.put("repeticoes", 6);
        serie.put("concluida", true);
        serie.put("alteradoNoAparelhoEm", Instant.now().toString());
        assertThat(api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(serie)), 200)
                .get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
        JsonNode dia = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200).get(0);
        assertThat(dia.get("sessoes").get(0).get("sessaoUid").asString()).isEqualTo(sessao.uid().toString());

        // Nota no exercício da Semana 2: aceita e devolvida ao aluno.
        Map<String, Object> nota = new LinkedHashMap<>();
        nota.put("id", UUID.randomUUID().toString());
        nota.put("planoVersaoId", versaoId);
        nota.put("sessaoUid", sessao.uid().toString());
        nota.put("exercicioUid", exercicio.uid().toString());
        nota.put("exercicioId", exercicio.exercicioId().toString());
        nota.put("data", hoje);
        nota.put("texto", "Nota fictícia da semana 2");
        nota.put("alteradoNoAparelhoEm", Instant.now().toString());
        assertThat(api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", List.of(nota)), 200)
                .get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
        assertThat(api.get("/aluno/notas-de-exercicio", aluno, 200).get("notas").get(0).get("exercicioUid").asString())
                .isEqualTo(exercicio.uid().toString());
    }

    @Test
    void modeloDeDiaDeTreinoNaoAceitaSemanas() throws Exception {
        ConteudoTreino base = ApiDeTeste.treino().conteudo();
        List<ConteudoTreino.Sessao> uma = List.of(base.sessoesOuVazio().get(0));
        // Uma sessão na raiz junto com semanas, e a lista de semanas vazia: os dois recusados.
        ConteudoTreino comSemanas = new ConteudoTreino(null, null, uma, null,
                List.of(new Semana(base.comUidsNovos().sessoesOuVazio()), new Semana(base.comUidsNovos().sessoesOuVazio())));
        api.post("/receitas", treinador, Map.of("tipo", "SESSAO_TREINO", "nome", "Dia " + UUID.randomUUID(), "conteudo", comSemanas), 400);
        Map<String, Object> vazia = new LinkedHashMap<>();
        vazia.put("sessoes", uma);
        vazia.put("semanas", List.of());
        api.post("/receitas", treinador, Map.of("tipo", "SESSAO_TREINO", "nome", "Dia " + UUID.randomUUID(), "conteudo", vazia), 400);
        // Uma sessão só, sem semanas: vale.
        api.post("/receitas", treinador, Map.of("tipo", "SESSAO_TREINO", "nome", "Dia " + UUID.randomUUID(),
                "conteudo", new ConteudoTreino(null, null, uma)), 200);
    }

    @Test
    void formaInvalidaDa422NoCaminhoDaSemana() throws Exception {
        ConteudoTreino base = ApiDeTeste.treino().conteudo();
        // Semana copiada sem uids novos: identificador repetido entre semanas.
        ConteudoTreino repetida = new ConteudoTreino(null, null, List.of(), null,
                List.of(new Semana(base.sessoesOuVazio()), new Semana(base.sessoesOuVazio())));
        assertThat(campos(publicarRecusado(repetida))).contains("semanas[1].sessoes[0].uid");
        // Uma semana só, e raiz junto com semanas.
        assertThat(campos(publicarRecusado(new ConteudoTreino(null, null, List.of(), null,
                List.of(new Semana(base.comUidsNovos().sessoesOuVazio())))))).contains("semanas");
        ConteudoTreino misturada = new ConteudoTreino(null, null, base.comUidsNovos().sessoesOuVazio(), null,
                List.of(new Semana(base.comUidsNovos().sessoesOuVazio()), new Semana(base.comUidsNovos().sessoesOuVazio())));
        assertThat(campos(publicarRecusado(misturada))).contains("sessoes");
    }

    private JsonNode publicarRecusado(ConteudoTreino conteudo) throws Exception {
        JsonNode plano = api.post("/alunos/" + alunoId + "/planos-treino", treinador, Map.of("titulo", "Plano"), 200);
        String id = plano.get("plano").get("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano", conteudo, plano.get("plano").get("versao").asLong()), 200);
        JsonNode erro = api.post("/planos-treino/" + id + "/publicar", treinador,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 422);
        assertThat(erro.get("codigo").asString()).isEqualTo("PLANO_INVALIDO");
        return erro;
    }

    private static List<String> campos(JsonNode erro) {
        return erro.get("fieldErrors").valueStream().map(f -> f.get("field").asString()).toList();
    }
}
