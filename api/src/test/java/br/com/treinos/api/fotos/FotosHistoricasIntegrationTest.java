package br.com.treinos.api.fotos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Color;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Fotos antigas do aluno (V196) contra um MinIO de teste: envio com data e posição, linha do tempo com o peso do dia,
 * comparação, permissão própria, isolamento, remoção, anonimização e exportação. Só quadrados coloridos gerados na hora.
 */
@AutoConfigureMockMvc
class FotosHistoricasIntegrationTest extends AbstractIntegrationTest {

    private static final String NOME = "Aluno Fictício Fotos Antigas";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode loginAluno;
    private UUID aluno;
    private LocalDate hoje;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, NOME);
        loginAluno = api.convidarEEntrar(treinador, aluno);
        hoje = LocalDate.now(Fuso.BRASILIA);
    }

    // ---- apoio ----

    private MvcResult enviarComo(JsonNode login, UUID alunoId, String data, String posicao, byte[] bytes, int esperado) throws Exception {
        return mvc.perform(multipart("/alunos/" + alunoId + "/fotos/historicas")
                        .file(new MockMultipartFile("arquivo", "foto-antiga-qualquer.jpg", "image/jpeg", bytes))
                        .param("data", data).param("posicao", posicao)
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    private UUID enviar(LocalDate data, String posicao, Color cor) throws Exception {
        MvcResult r = enviarComo(treinador, aluno, data.toString(), posicao, FotosDeTeste.jpeg(cor), 200);
        return UUID.fromString(api.ler(r).path("id").asString());
    }

    private MvcResult ver(String caminho, JsonNode login, int esperado) throws Exception {
        return mvc.perform(get(caminho).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador,
                Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private int auditorias(String acao) {
        return banco.queryForObject("select count(*) from auditoria where acao = ? and entidade_id = ?::uuid", Integer.class, acao, aluno);
    }

    private UUID consultoriaDe(UUID foto) {
        return banco.queryForObject("select consultoria_id from foto_historica where id = ?", UUID.class, foto);
    }

    private int naFila(UUID objeto) {
        return banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, objeto);
    }

    // ---- testes ----

    @Test
    void tresFotosDeDatasDiferentesEntramEmOrdemNaLinhaDoTempoComOPesoDoDia() throws Exception {
        LocalDate d1 = hoje.minusDays(400);
        LocalDate d2 = hoje.minusDays(300);
        LocalDate d3 = hoje.minusDays(200);
        api.post("/alunos/" + aluno + "/pesos", treinador, Map.of("data", d2.toString(), "pesoKg", 91.5), 200);
        // Enviadas fora de ordem: a linha do tempo ordena pela data da foto, não pela do envio.
        UUID f3 = enviar(d3, "FRENTE", Color.GREEN);
        UUID f1 = enviar(d1, "FRENTE", Color.RED);
        UUID f2 = enviar(d2, "FRENTE", Color.BLUE);

        // O objeto no bucket é só UUID, sem metadado, e sai pela API do treinador e do aluno, sempre sem cache.
        byte[] guardado = MinioDeTeste.ler(MinioDeTeste.chave(consultoriaDe(f1), f1));
        assertThat(JpegSemMetadados.temMetadados(guardado)).isFalse();
        MvcResult doTreinador = ver("/alunos/" + aluno + "/fotos/historicas/" + f1, treinador, 200);
        assertThat(doTreinador.getResponse().getContentType()).isEqualTo("image/jpeg");
        assertThat(doTreinador.getResponse().getHeader("Cache-Control")).contains("no-store");
        assertThat(doTreinador.getResponse().getContentAsByteArray()).isEqualTo(guardado);
        assertThat(ver("/aluno/fotos/" + f1, loginAluno, 200).getResponse().getContentAsByteArray()).isEqualTo(guardado);

        JsonNode linha = api.get("/alunos/" + aluno + "/fotos", treinador, 200);
        assertThat(linha).hasSize(3);
        assertThat(linha.valueStream().map(n -> n.path("fotoId").asString())).containsExactly(f1.toString(), f2.toString(), f3.toString());
        assertThat(linha.get(0).path("origem").asString()).isEqualTo("HISTORICO");
        assertThat(linha.get(0).path("data").asString()).isEqualTo(d1.toString());
        assertThat(linha.get(0).path("posicao").asString()).isEqualTo("Frente");
        assertThat(linha.get(0).path("perguntaId").asString()).isEqualTo("historica-frente");
        assertThat(linha.get(0).path("pesoKg").isNull()).isTrue();
        assertThat(linha.get(1).path("pesoKg").decimalValue()).isEqualByComparingTo("91.5");
        // O aluno vê as próprias na linha do tempo dele.
        assertThat(api.get("/aluno/fotos/linha-do-tempo", loginAluno, 200)).hasSize(3);
        assertThat(auditorias("FOTO_HISTORICA_ADICIONADA")).isEqualTo(3);
        assertThat(banco.queryForObject("select count(distinct resumo) from auditoria where acao = 'FOTO_HISTORICA_ADICIONADA' and entidade_id = ?::uuid",
                Integer.class, aluno)).isEqualTo(1);
    }

    @Test
    void recusaDataFuturaMuitoAntigaInvalidaPosicaoInvalidaEArquivoQueNaoEJpeg() throws Exception {
        byte[] jpeg = FotosDeTeste.jpeg(Color.RED);
        JsonNode futura = api.ler(enviarComo(treinador, aluno, hoje.plusDays(1).toString(), "FRENTE", jpeg, 422));
        assertThat(futura.path("codigo").asString()).isEqualTo("FOTO_HISTORICA_INVALIDA");
        assertThat(futura.path("fieldErrors").get(0).path("field").asString()).isEqualTo("data");
        enviarComo(treinador, aluno, "1899-12-31", "FRENTE", jpeg, 422);
        enviarComo(treinador, aluno, "ontem", "FRENTE", jpeg, 422);
        JsonNode posicao = api.ler(enviarComo(treinador, aluno, hoje.toString(), "DE_CABECA_PRA_BAIXO", jpeg, 422));
        assertThat(posicao.path("fieldErrors").get(0).path("field").asString()).isEqualTo("posicao");
        assertThat(api.ler(enviarComo(treinador, aluno, hoje.toString(), "FRENTE", "texto que não é imagem".getBytes(java.nio.charset.StandardCharsets.UTF_8), 422)).path("codigo").asString())
                .isEqualTo("FOTO_INVALIDA");
        // Hoje vale (o dia é o de Brasília) e nada das recusas ficou gravado.
        enviarComo(treinador, aluno, hoje.toString(), "COSTAS", jpeg, 200);
        assertThat(banco.queryForObject("select count(*) from foto_historica where aluno_id = ?", Integer.class, aluno)).isEqualTo(1);
    }

    @Test
    void soQuemTemAPermissaoDeFotoAntigaAlteraEOutraConsultoriaRecebe404() throws Exception {
        UUID existente = enviar(hoje.minusDays(10), "LADO", Color.BLUE);
        var semAlterar = CatalogoPermissoes.comDependencias(Set.of("ATUALIZACAO_LER"));
        assertThat(semAlterar).doesNotContain("FOTO_HISTORICA_ALTERAR");
        JsonNode soLeitura = membro(semAlterar);
        JsonNode completo = membro(CatalogoPermissoes.comDependencias(Set.of("FOTO_HISTORICA_ALTERAR")));
        // A permissão nova puxa as dependências: ATUALIZACAO_LER, ALUNO_SENSIVEL_LER e ALUNO_LER.
        assertThat(CatalogoPermissoes.comDependencias(Set.of("FOTO_HISTORICA_ALTERAR")))
                .containsExactlyInAnyOrder("FOTO_HISTORICA_ALTERAR", "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_LER");

        enviarComo(soLeitura, aluno, hoje.toString(), "FRENTE", FotosDeTeste.jpeg(Color.RED), 403);
        api.delete("/alunos/" + aluno + "/fotos/historicas/" + existente, soLeitura, 403);
        // Ver continua com a permissão de qualquer foto de corpo.
        ver("/alunos/" + aluno + "/fotos/historicas/" + existente, soLeitura, 200);
        enviarComo(completo, aluno, hoje.toString(), "FRENTE", FotosDeTeste.jpeg(Color.RED), 200);

        JsonNode outra = api.novoTreinador();
        enviarComo(outra, aluno, hoje.toString(), "FRENTE", FotosDeTeste.jpeg(Color.RED), 404);
        api.delete("/alunos/" + aluno + "/fotos/historicas/" + existente, outra, 404);
        ver("/alunos/" + aluno + "/fotos/historicas/" + existente, outra, 404);
        // Foto de um aluno não sai pela rota de outro aluno da mesma consultoria.
        UUID outroAluno = api.criarAluno(treinador, "Outro Aluno Fictício");
        ver("/alunos/" + outroAluno + "/fotos/historicas/" + existente, treinador, 404);
        api.delete("/alunos/" + outroAluno + "/fotos/historicas/" + existente, treinador, 404);
        // O aluno não apaga (a rota dele só conhece fotos de atualização e anamnese).
        api.delete("/aluno/fotos/" + existente, loginAluno, 404);
        assertThat(banco.queryForObject("select count(*) from foto_historica where id = ?", Integer.class, existente)).isEqualTo(1);
    }

    @Test
    void historicasComparamEntreSiERemoverTiraDaLinhaDaComparacaoEEnfileiraOObjeto() throws Exception {
        UUID antiga = enviar(hoje.minusDays(120), "FRENTE", Color.RED);
        UUID recente = enviar(hoje.minusDays(30), "FRENTE", Color.BLUE);
        api.put("/aluno/uso-de-imagem", loginAluno, Map.of("autorizado", true), 200);

        MvcResult jpeg = mvc.perform(post("/alunos/" + aluno + "/fotos/comparacao")
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("formato", "STORIES", "comLogo", false,
                                "imagens", List.of(Map.of("fotoIds", List.of(antiga, recente))))))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().isOk()).andReturn();
        assertThat(jpeg.getResponse().getContentType()).isEqualTo("image/jpeg");

        UUID consultoria = consultoriaDe(antiga);
        api.delete("/alunos/" + aluno + "/fotos/historicas/" + antiga, treinador, 204);
        assertThat(banco.queryForObject("select count(*) from foto_historica where id = ?", Integer.class, antiga)).isZero();
        assertThat(naFila(antiga)).isEqualTo(1);
        assertThat(consultoria).isNotNull();
        assertThat(api.get("/alunos/" + aluno + "/fotos", treinador, 200)).hasSize(1);
        // Removida some da comparação e repetir a remoção é 404.
        mvc.perform(post("/alunos/" + aluno + "/fotos/comparacao")
                        .contentType("application/json")
                        .content(json.writeValueAsString(Map.of("formato", "STORIES", "comLogo", false,
                                "imagens", List.of(Map.of("fotoIds", List.of(antiga, recente))))))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().isNotFound());
        api.delete("/alunos/" + aluno + "/fotos/historicas/" + antiga, treinador, 404);
        assertThat(auditorias("FOTO_HISTORICA_REMOVIDA")).isEqualTo(1);
    }

    @Test
    void anonimizarApagaAsFotosAntigasEEnfileiraOsObjetos() throws Exception {
        UUID foto = enviar(hoje.minusDays(50), "COSTAS", Color.GREEN);
        api.patch("/alunos/" + aluno + "/situacao", treinador, Map.of("ativo", false), 200); // anonimizar exige aluno inativo
        api.post("/alunos/" + aluno + "/anonimizar", treinador, Map.of("nomeConfirmado", NOME), 200);
        assertThat(banco.queryForObject("select count(*) from foto_historica where aluno_id = ?", Integer.class, aluno)).isZero();
        assertThat(naFila(foto)).isEqualTo(1);
        // Aluno anonimizado não recebe foto nova.
        assertThat(api.ler(enviarComo(treinador, aluno, hoje.toString(), "FRENTE", FotosDeTeste.jpeg(Color.RED), 409)).path("codigo").asString())
                .isEqualTo("ALUNO_ANONIMIZADO");
    }

    @Test
    void exportacaoLevaSoDataEPosicaoSemOsBytes() throws Exception {
        LocalDate data = hoje.minusDays(77);
        enviar(data, "LADO_ESQUERDO", Color.YELLOW);
        JsonNode exportacao = api.get("/alunos/" + aluno + "/exportacao", treinador, 200);
        JsonNode itens = exportacao.path("fotosHistoricas").path("itens");
        assertThat(itens).hasSize(1);
        assertThat(itens.get(0).path("data").asString()).isEqualTo(data.toString());
        assertThat(itens.get(0).path("posicao").asString()).isEqualTo("Lado esquerdo");
        assertThat(itens.get(0).has("id")).isFalse();
    }
}
