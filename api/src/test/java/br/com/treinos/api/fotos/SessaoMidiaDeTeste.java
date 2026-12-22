package br.com.treinos.api.fotos;

import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Apoio dos testes da mídia do treino: um aluno com treino concluído e as chamadas binárias que o {@code ApiDeTeste} não faz. */
final class SessaoMidiaDeTeste {

    private SessaoMidiaDeTeste() {
    }

    /** Um treinador, um aluno dele com treino publicado e um treino concluído hoje ({@code sessaoId}). */
    record Cenario(JsonNode treinador, UUID alunoId, JsonNode login, String versaoId, UUID sessaoUid, UUID sessaoId,
                   UUID consultoriaId) {
    }

    static Cenario novo(ApiDeTeste api, JdbcTemplate banco) throws Exception {
        return novoAluno(api, banco, api.novoTreinador());
    }

    static Cenario novoAluno(ApiDeTeste api, JdbcTemplate banco, JsonNode treinador) throws Exception {
        UUID alunoId = api.criarAluno(treinador, "Aluno Fictício Mídia");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, alunoId, treino.conteudo());
        JsonNode login = api.convidarEEntrar(treinador, alunoId);
        String versaoId = api.get("/aluno/painel", login, 200).get("treino").get("versaoId").asString();
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        Cenario semSessao = new Cenario(treinador, alunoId, login, versaoId, treino.sessaoUid(), null, consultoria);
        return concluir(api, semSessao, LocalDate.now(Fuso.BRASILIA), true);
    }

    /** Conclui (ou reabre, com {@code concluida=false}) o treino do dia dado e devolve o cenário com o id dessa sessão. */
    static Cenario concluir(ApiDeTeste api, Cenario c, LocalDate data, boolean concluida) throws Exception {
        UUID id = UUID.randomUUID();
        Map<String, Object> registro = new LinkedHashMap<>();
        registro.put("id", id.toString());
        registro.put("planoVersaoId", c.versaoId());
        registro.put("sessaoUid", c.sessaoUid().toString());
        registro.put("data", data.toString());
        registro.put("concluida", concluida);
        registro.put("resultado", concluida ? "COMPLETA" : null);
        registro.put("duracaoSegundos", concluida ? 3600 : null);
        registro.put("comentario", null);
        registro.put("alteradoNoAparelhoEm", Instant.now().toString());
        if (concluida) {
            api.marcarSerie(c.login(), c.versaoId(), c.sessaoUid().toString(), data);
        }
        api.post("/aluno/sessoes-concluidas", c.login(), Map.of("registros", List.of(registro)), 200);
        return new Cenario(c.treinador(), c.alunoId(), c.login(), c.versaoId(), c.sessaoUid(), id, c.consultoriaId());
    }

    static String caminho(UUID sessaoId, UUID midiaId) {
        return "/aluno/sessoes-concluidas/" + sessaoId + "/midias/" + midiaId;
    }

    static MvcResult enviarFoto(MockMvc mvc, JsonNode login, UUID sessaoId, UUID midiaId, byte[] bytes, int esperado)
            throws Exception {
        return mvc.perform(multipart(HttpMethod.PUT, caminho(sessaoId, midiaId))
                        .file(new MockMultipartFile("arquivo", "qualquer-nome.jpg", "image/jpeg", bytes))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    static MvcResult ler(MockMvc mvc, String caminho, JsonNode login, int esperado) throws Exception {
        return mvc.perform(get(caminho).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    static void apagar(MockMvc mvc, String caminho, JsonNode login, int esperado) throws Exception {
        mvc.perform(delete(caminho).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado));
    }

    /** Chave esperada do objeto no bucket. */
    static String chave(UUID consultoriaId, UUID midiaId, String extensao) {
        return "consultorias/" + consultoriaId + "/treino/" + midiaId + "." + extensao;
    }

    /** Um "mp4" de mentira: a caixa {@code ftyp} nos bytes 4 a 7 e o resto zerado, com exatamente {@code tamanho} bytes. */
    static byte[] videoDeMentira(int tamanho) {
        byte[] bytes = new byte[tamanho];
        byte[] cabecalho = {0, 0, 0, 24, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'};
        System.arraycopy(cabecalho, 0, bytes, 0, Math.min(cabecalho.length, tamanho));
        return bytes;
    }

    /** Arquivo que não é mp4: nada de {@code ftyp}. */
    static byte[] naoEVideo(int tamanho) {
        byte[] bytes = new byte[tamanho];
        java.util.Arrays.fill(bytes, (byte) 'x');
        return bytes;
    }
}
