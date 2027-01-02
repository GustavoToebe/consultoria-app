package br.com.treinos.api.questionarios;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Modelos prontos da plataforma para anamnese e inscrição (D11, 04/12): cada modelo nasce no rascunho com a finalidade certa, passa na
 * validação da publicação sem aviso, e o da anamnese serve de ponta a ponta (atribuir, responder pelo link, preencher o cadastro). Só
 * dados fictícios.
 */
@AutoConfigureMockMvc
class QuestionarioFabricaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
    }

    // ---- apoio ----

    private JsonNode criar(String modelo, String finalidade, int status) throws Exception {
        Map<String, Object> corpo = new java.util.LinkedHashMap<>();
        corpo.put("nome", "Modelo " + UUID.randomUUID());
        corpo.put("origem", "FABRICA");
        if (finalidade != null) corpo.put("finalidade", finalidade);
        if (modelo != null) corpo.put("modeloFabrica", modelo);
        return api.post("/questionarios", treinador, corpo, status);
    }

    private JsonNode publicar(JsonNode q) throws Exception {
        return api.post("/questionarios/" + q.path("id").asString() + "/publicar", treinador,
                Map.of("versao", q.path("versao").asLong(), "confirmarAvisos", false), 200);
    }

    private static List<JsonNode> perguntas(JsonNode q) {
        List<JsonNode> todas = new ArrayList<>();
        q.path("rascunho").path("secoes").forEach(s -> s.path("perguntas").forEach(todas::add));
        return todas;
    }

    // ---- testes ----

    @Test
    void cadaModeloNasceNoRascunhoComAFinalidadeCertaEPublicaSemAviso() throws Exception {
        Map<String, String> finalidades = Map.of("ANAMNESE_COMPLETA", "ANAMNESE", "ANAMNESE_ESSENCIAL", "ANAMNESE",
                "INSCRICAO_CAPTACAO", "INSCRICAO", "INSCRICAO_FICHA_RAPIDA", "INSCRICAO");
        for (var modelo : finalidades.entrySet()) {
            JsonNode q = criar(modelo.getKey(), modelo.getValue(), 200);
            assertThat(q.path("finalidade").asString()).as(modelo.getKey()).isEqualTo(modelo.getValue());
            assertThat(perguntas(q)).as(modelo.getKey()).isNotEmpty();
            // Ids de pergunta únicos no modelo (a condição e a resposta apontam por eles).
            Set<String> ids = new HashSet<>();
            perguntas(q).forEach(p -> assertThat(ids.add(p.path("id").asString())).as(p.path("id").asString()).isTrue());

            JsonNode publicado = publicar(q);
            assertThat(publicado.path("versaoPublicada").asInt()).as(modelo.getKey()).isEqualTo(1);
        }
    }

    @Test
    void anamneseCompletaTemCincoSecoesEDestinosLigados() throws Exception {
        JsonNode q = criar("ANAMNESE_COMPLETA", "ANAMNESE", 200);
        assertThat(q.path("rascunho").path("secoes")).hasSize(5);
        Set<String> destinos = new HashSet<>();
        perguntas(q).forEach(p -> {
            if (!p.path("destino").isNull() && !p.path("destino").isMissingNode()) destinos.add(p.path("destino").asString());
        });
        assertThat(destinos).containsExactlyInAnyOrder("DATA_NASCIMENTO", "SEXO", "PESO", "OBJETIVO", "PROFISSAO");
        // A anamnese só pergunta: nenhuma pergunta calculada, de plano ou de endereço.
        assertThat(perguntas(q).stream().map(p -> p.path("tipo").asString()))
                .doesNotContain("ITENS_DO_PLANO", "NOTAS_POR_DIA", "DATA_AUTOMATICA");
    }

    @Test
    void anamneseEssencialECurtaEPerguntaOsCuidados() throws Exception {
        JsonNode q = criar("ANAMNESE_ESSENCIAL", "ANAMNESE", 200);
        assertThat(perguntas(q).size()).isBetween(6, 10);
        assertThat(perguntas(q).stream().map(p -> p.path("tipo").asString())).containsOnlyOnce("CUIDADOS_DE_SAUDE");
    }

    @Test
    void modeloPedidoSemModeloNaoDefinidoUsaOPrimeiroDaFinalidade() throws Exception {
        assertThat(criar(null, "ANAMNESE", 200).path("rascunho").path("secoes")).hasSize(5);
        JsonNode inscricao = criar(null, "INSCRICAO", 200);
        assertThat(inscricao.path("finalidade").asString()).isEqualTo("INSCRICAO");
        assertThat(inscricao.path("rascunho").path("secoes")).isNotEmpty();
        // Atualização continua vindo do modelo de fábrica do banco (finalidade nula = atualização).
        JsonNode atualizacao = criar(null, null, 200);
        assertThat(atualizacao.path("finalidade").asString()).isEqualTo("ATUALIZACAO");
        assertThat(criar("PADRAO", "ATUALIZACAO", 200).path("rascunho").path("secoes")).isNotEmpty();
    }

    @Test
    void modeloDeOutraFinalidadeEModeloComOrigemVaziaSaoRecusados() throws Exception {
        criar("ANAMNESE_COMPLETA", "INSCRICAO", 400);
        criar("INSCRICAO_CAPTACAO", "ANAMNESE", 400);
        criar("PADRAO", "ANAMNESE", 400);
        // Finalidade nula = atualização: o modelo de anamnese não serve.
        criar("ANAMNESE_ESSENCIAL", null, 400);
        // "Em branco" com modelo é contradição.
        api.post("/questionarios", treinador, Map.of("nome", "Contradição " + UUID.randomUUID(), "origem", "VAZIO",
                "finalidade", "ANAMNESE", "modeloFabrica", "ANAMNESE_COMPLETA"), 400);
        // Modelo que não existe: erro de leitura do corpo.
        criar("NAO_EXISTE", "ANAMNESE", 400);
    }

    @Test
    void anamneseEssencialDaFabricaServeDePontaAPontaPeloLink() throws Exception {
        JsonNode publicado = publicar(criar("ANAMNESE_ESSENCIAL", "ANAMNESE", 200));
        UUID aluno = api.criarAluno(treinador, "Aluno Fictício Fábrica");
        JsonNode atribuida = api.post("/alunos/" + aluno + "/anamneses", treinador,
                Map.of("questionarioId", publicado.path("id").asString()), 200);
        String link = atribuida.path("link").asString();
        String codigo = link.substring(link.indexOf("#codigo=") + "#codigo=".length());

        JsonNode consulta = api.post("/publico/anamneses/consultar", null, Map.of("codigo", codigo), 200);
        assertThat(consulta.path("modelo").path("secoes")).hasSize(2);

        Map<String, Object> respostas = new java.util.LinkedHashMap<>();
        respostas.put("nascimento", "1990-05-20");
        respostas.put("sexo", "feminino");
        respostas.put("peso", 70.5);
        respostas.put("objetivo", "Objetivo fictício da fábrica");
        respostas.put("dias_semana", "o2");
        respostas.put("cuidados", java.util.List.of(Map.of("tipo", "LESAO", "regiao", "JOELHO", "lado", "DIREITO")));
        api.post("/publico/anamneses/enviar", null, Map.of("codigo", codigo,
                "questionarioVersaoId", consulta.path("questionarioVersaoId").asString(), "respostas", respostas), 204);

        JsonNode ficha = api.get("/alunos/" + aluno, treinador, 200);
        assertThat(ficha.path("sexo").asString()).isEqualTo("FEMININO");
        assertThat(ficha.path("dataNascimento").asString()).isEqualTo("1990-05-20");
        assertThat(ficha.path("objetivo").asString()).isEqualTo("Objetivo fictício da fábrica");
        assertThat(api.get("/alunos/" + aluno + "/pesos", treinador, 200)).hasSize(1);
        // Pelo link e sem login: o cuidado nasce "Falta confirmar" e diz que veio do aluno, não de quem enviou o link.
        JsonNode cuidado = api.get("/alunos/" + aluno + "/cuidados", treinador, 200).get(0);
        assertThat(cuidado.path("situacao").asString()).isEqualTo("INFORMADO");
        assertThat(cuidado.path("origem").asString()).isEqualTo("ALUNO");
        assertThat(cuidado.path("informadoPor").asString()).isEqualTo("Aluno Fictício Fábrica");
    }
}
