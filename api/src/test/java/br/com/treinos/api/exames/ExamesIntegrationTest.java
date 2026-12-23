package br.com.treinos.api.exames;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Exames de sangue (V169): aluno e equipe enviam e veem, a conferência trava o valor, o isolamento por consultoria e as permissões.
 * Só dados fictícios; as consultas diretas filtram pelo id do próprio teste.
 */
@AutoConfigureMockMvc
class ExamesIntegrationTest extends AbstractIntegrationTest {

    private static final byte[] PDF = "%PDF-1.7 laudo ficticio".getBytes(StandardCharsets.UTF_8);
    private static final byte[] FOTO = br.com.treinos.api.fotos.FotosDeTeste.jpeg(java.awt.Color.RED);

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private ExameService servico;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício Exames");
        aluno = api.convidarEEntrar(treinador, alunoId);
    }

    // ---- apoio ----

    private static Map<String, Object> marcador(String nome, String valor, String unidade, String faixa, boolean fora) {
        return Map.of("nome", nome, "valor", valor, "unidade", unidade, "faixaDoLaudo", faixa, "foraDaFaixaNoLaudo", fora);
    }

    private static Map<String, Object> entrada(LocalDate data, String valorDaGlicose) {
        return Map.of("dataColeta", data.toString(), "laboratorio", "Laboratório Fictício",
                "marcadores", List.of(marcador("Glicose", valorDaGlicose, "mg/dL", "70 a 99", false),
                        marcador("Colesterol total", "215", "mg/dL", "até 190", true)));
    }

    private String doAluno() {
        return "/alunos/" + alunoId + "/exames";
    }

    private UUID exameDoAluno(String valor) throws Exception {
        return UUID.fromString(api.post("/aluno/exames", aluno, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(3), valor), 201).path("id").asString());
    }

    private MvcResult enviarArquivo(String caminho, JsonNode login, byte[] bytes, int esperado) throws Exception {
        return mvc.perform(multipart(HttpMethod.POST, caminho)
                        .file(new MockMultipartFile("arquivo", "qualquer-nome.pdf", "application/pdf", bytes))
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    /** Anexa e devolve o id do arquivo novo (o último da lista). */
    private UUID anexar(String exame, JsonNode login, byte[] bytes) throws Exception {
        JsonNode arquivos = api.ler(enviarArquivo(exame + "/arquivos", login, bytes, 201)).path("arquivos");
        return UUID.fromString(arquivos.get(arquivos.size() - 1).path("id").asString());
    }

    private MvcResult baixar(String caminho, JsonNode login, int esperado) throws Exception {
        return mvc.perform(get(caminho).header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    private JsonNode membroTravado() throws Exception {
        JsonNode perfil = api.post("/perfis", treinador, Map.of("nome", "Travado exames " + UUID.randomUUID(), "soAlunosProprios", true,
                "permissoes", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "EXAME_LER")), 200);
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro travado", "email",
                ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private JsonNode membroComPermissoes(Set<String> permissoes) throws Exception {
        JsonNode perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil exames " + UUID.randomUUID(), "permissoes", permissoes), 200);
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"),
                "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    // ---- aluno e treinador ----

    @Test
    void treinadorCadastraJaConferidoEOHistoricoJuntaOMesmoMarcador() throws Exception {
        JsonNode antigo = api.post(doAluno(), treinador, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(90), "92"), 201);
        api.post(doAluno(), treinador, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(5), "101,5"), 201);

        assertThat(antigo.path("situacao").asString()).isEqualTo("CONFERIDO");
        assertThat(antigo.path("origem").asString()).isEqualTo("TREINADOR");
        JsonNode series = api.get(doAluno() + "/marcadores", treinador, 200);
        JsonNode glicose = null;
        for (JsonNode s : series) {
            if ("glicose".equals(s.path("chave").asString())) {
                glicose = s;
            }
        }
        assertThat(glicose).isNotNull();
        assertThat(glicose.path("pontos")).hasSize(2);
        // Do mais antigo ao mais novo, com o número lido do texto ("101,5") e o texto como veio.
        assertThat(glicose.path("pontos").get(0).path("valor").asString()).isEqualTo("92");
        assertThat(glicose.path("pontos").get(1).path("valorNumerico").decimalValue()).isEqualByComparingTo("101.5");
        // "Fora da faixa" só quando o laudo marcou: o app nunca calcula.
        JsonNode lista = api.get(doAluno(), treinador, 200);
        assertThat(lista.path("exames")).hasSize(2);
        assertThat(lista.toString()).doesNotContain("\"alto\"", "\"baixo\"", "\"normal\"");
    }

    @Test
    void alunoEnviaVeOsProprioseAEquipeConfere() throws Exception {
        UUID exame = exameDoAluno("92");

        JsonNode daEquipe = api.get(doAluno(), treinador, 200).path("exames").get(0);
        assertThat(daEquipe.path("situacao").asString()).isEqualTo("ENVIADO_PELO_ALUNO");
        assertThat(api.get("/aluno/exames", aluno, 200).path("exames")).hasSize(1);

        // O aluno ainda corrige o que enviou.
        api.put("/aluno/exames/" + exame, aluno, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(3), "93"), 200);

        // A equipe corrige a leitura na conferência e confere: o valor corrigido fica.
        api.put(doAluno() + "/" + exame, treinador, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(3), "95"), 200);
        JsonNode conferido = api.post(doAluno() + "/" + exame + "/conferir", treinador, null, 200);
        assertThat(conferido.path("situacao").asString()).isEqualTo("CONFERIDO");

        // Depois de conferido o aluno não altera, não apaga e não anexa outro arquivo.
        api.put("/aluno/exames/" + exame, aluno, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(3), "50"), 409);
        api.delete("/aluno/exames/" + exame, aluno, 409);
        enviarArquivo("/aluno/exames/" + exame + "/arquivos", aluno, PDF, 409);
        JsonNode lido = api.get("/aluno/exames", aluno, 200).path("exames").get(0);
        assertThat(lido.path("marcadores").get(0).path("valor").asString()).isEqualTo("95");
    }

    @Test
    void alunoNaoVeExameDeOutroAluno() throws Exception {
        UUID outroAluno = api.criarAluno(treinador, "Outro Aluno Fictício");
        JsonNode outroLogin = api.convidarEEntrar(treinador, outroAluno);
        UUID exame = exameDoAluno("92");

        assertThat(api.get("/aluno/exames", outroLogin, 200).path("exames")).isEmpty();
        api.put("/aluno/exames/" + exame, outroLogin, entrada(LocalDate.now(Fuso.BRASILIA), "1"), 404);
        api.delete("/aluno/exames/" + exame, outroLogin, 404);
        UUID arquivo = anexar("/aluno/exames/" + exame, aluno, PDF);
        baixar("/aluno/exames/" + exame + "/arquivos/" + arquivo, outroLogin, 404);
        api.delete("/aluno/exames/" + exame + "/arquivos/" + arquivo, outroLogin, 404);
        // Nem pelo exame dele: o arquivo tem de ser do exame do caminho.
        UUID exameDoOutro = UUID.fromString(api.post("/aluno/exames", outroLogin, entrada(LocalDate.now(Fuso.BRASILIA), "1"), 201).path("id").asString());
        baixar("/aluno/exames/" + exameDoOutro + "/arquivos/" + arquivo, outroLogin, 404);
    }

    @Test
    void outraConsultoriaRecebe404EmTudo() throws Exception {
        UUID exame = exameDoAluno("92");
        UUID arquivo = anexar("/aluno/exames/" + exame, aluno, PDF);
        JsonNode outro = api.novoTreinador();

        api.get(doAluno(), outro, 404);
        api.get(doAluno() + "/marcadores", outro, 404);
        api.post(doAluno(), outro, entrada(LocalDate.now(Fuso.BRASILIA), "1"), 404);
        api.put(doAluno() + "/" + exame, outro, entrada(LocalDate.now(Fuso.BRASILIA), "1"), 404);
        api.post(doAluno() + "/" + exame + "/conferir", outro, null, 404);
        api.delete(doAluno() + "/" + exame, outro, 404);
        api.get(doAluno() + "/sugestoes", outro, 404);
        baixar(doAluno() + "/" + exame + "/arquivos/" + arquivo, outro, 404);
        api.delete(doAluno() + "/" + exame + "/arquivos/" + arquivo, outro, 404);
        enviarArquivo(doAluno() + "/" + exame + "/arquivos", outro, PDF, 404);
        // O exame do aluno de A não aparece pelo aluno de B.
        UUID alunoDeB = api.criarAluno(outro, "Aluno Fictício B");
        api.put("/alunos/" + alunoDeB + "/exames/" + exame, outro, entrada(LocalDate.now(Fuso.BRASILIA), "1"), 404);
        api.delete("/alunos/" + alunoDeB + "/exames/" + exame, outro, 404);
        baixar("/alunos/" + alunoDeB + "/exames/" + exame + "/arquivos/" + arquivo, outro, 404);
        // As sugestões de B não trazem nada escrito em A.
        JsonNode sugestoesDeB = api.get("/alunos/" + alunoDeB + "/exames/sugestoes", outro, 200);
        assertThat(sugestoesDeB.path("laboratorios")).isEmpty();
        assertThat(sugestoesDeB.path("marcadores")).isEmpty();
    }

    @Test
    void permissoesDaEquipeSeparamLerDeAlterar() throws Exception {
        UUID exame = exameDoAluno("92");
        UUID arquivo = anexar("/aluno/exames/" + exame, aluno, PDF);
        JsonNode semExame = membroComPermissoes(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER"));
        JsonNode soLeitura = membroComPermissoes(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "EXAME_LER"));
        JsonNode completo = membroComPermissoes(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "EXAME_LER", "EXAME_ALTERAR"));

        // O auxiliar sem a permissão não vê a aba: nem a lista, nem o histórico, nem o original.
        api.get(doAluno(), semExame, 403);
        api.get(doAluno() + "/marcadores", semExame, 403);
        api.get(doAluno() + "/sugestoes", semExame, 403);
        baixar(doAluno() + "/" + exame + "/arquivos/" + arquivo, semExame, 403);
        api.get(doAluno(), soLeitura, 200);
        api.post(doAluno(), soLeitura, entrada(LocalDate.now(Fuso.BRASILIA), "1"), 403);
        api.post(doAluno() + "/" + exame + "/conferir", soLeitura, null, 403);
        api.delete(doAluno() + "/" + exame, soLeitura, 403);
        api.delete(doAluno() + "/" + exame + "/arquivos/" + arquivo, soLeitura, 403);
        baixar(doAluno() + "/" + exame + "/arquivos/" + arquivo, soLeitura, 200);
        api.post(doAluno(), completo, entrada(LocalDate.now(Fuso.BRASILIA), "1"), 201);
    }

    @Test
    void exameDeSaudeExigeOSensivelMesmoComAPermissaoDoExame() throws Exception {
        // O catálogo exige ALUNO_SENSIVEL_LER junto de EXAME_LER (o POST /perfis recusa o contrário com 400): para provar a segunda
        // trava da rota, o perfil nasce completo e a permissão sensível sai direto do banco.
        JsonNode membro = membroComPermissoes(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "EXAME_LER"));
        api.get(doAluno(), membro, 200);

        banco.update("delete from perfil_permissao where codigo = 'ALUNO_SENSIVEL_LER' and perfil_id = "
                + "(select perfil_id from usuario where id = ?::uuid)", membro.path("usuario").path("id").asString());

        api.get(doAluno(), membro, 403);
    }

    // ---- aviso no sino ----

    private static List<JsonNode> avisosDeExame(JsonNode lista) {
        List<JsonNode> avisos = new ArrayList<>();
        lista.path("itens").forEach(i -> {
            if ("EXAME_ENVIADO".equals(i.path("tipo").asString())) {
                avisos.add(i);
            }
        });
        return avisos;
    }

    private List<JsonNode> sino(JsonNode login) throws Exception {
        return avisosDeExame(api.get("/notificacoes", login, 200));
    }

    private void responsavel(JsonNode membro) {
        banco.update("update aluno set responsavel_id = ?::uuid where id = ?", membro.path("usuario").path("id").asString(), alunoId);
    }

    @Test
    void exameEnviadoPeloAlunoAvisaOResponsavelSemDadoDoLaudoESoNaConsultoriaDele() throws Exception {
        JsonNode outro = api.novoTreinador();
        UUID alunoDeB = api.criarAluno(outro, "Aluno Fictício B");
        JsonNode loginDeB = api.convidarEEntrar(outro, alunoDeB);
        // Cadastro pela própria equipe não avisa.
        api.post(doAluno(), treinador, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(9), "90"), 201);
        assertThat(sino(treinador)).isEmpty();

        exameDoAluno("92");

        List<JsonNode> avisos = sino(treinador);
        assertThat(avisos).hasSize(1);
        assertThat(avisos.get(0).path("destino").asString()).isEqualTo("/treinador/alunos/" + alunoId + "?aba=exames");
        assertThat(avisos.get(0).path("titulo").asString()).isEqualTo("Exame enviado");
        assertThat(avisos.get(0).path("texto").asString()).isEqualTo("Um aluno enviou um exame. Abra o app para ver.");
        assertThat(sino(outro)).isEmpty();
        String id = avisos.get(0).path("id").asString();
        api.post("/notificacoes/" + id + "/lida", outro, null, 404);

        api.post("/aluno/exames", loginDeB, entrada(LocalDate.now(Fuso.BRASILIA), "1"), 201);
        assertThat(sino(outro)).hasSize(1).allSatisfy(a -> assertThat(a.path("destino").asString()).contains(alunoDeB.toString()));
        assertThat(sino(treinador)).hasSize(1);
    }

    @Test
    void avisoDeExameExigeAPermissaoERespeitaATravaDosProprios() throws Exception {
        JsonNode travado = membroTravado();
        JsonNode semExame = membroComPermissoes(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER"));

        // O aluno é de outro: o membro travado não recebe.
        exameDoAluno("92");
        assertThat(sino(travado)).isEmpty();
        assertThat(sino(treinador)).hasSize(1);

        // Responsável sem EXAME_LER: o aviso vai aos administradores.
        responsavel(semExame);
        exameDoAluno("93");
        assertThat(sino(semExame)).isEmpty();
        assertThat(sino(treinador)).hasSize(2);

        // Sem responsável: administradores também.
        banco.update("update aluno set responsavel_id = null where id = ?", alunoId);
        exameDoAluno("95");
        assertThat(sino(treinador)).hasSize(3);

        // Responsável com a permissão e a trava: só ele.
        responsavel(travado);
        exameDoAluno("94");
        assertThat(sino(travado)).hasSize(1);
        assertThat(sino(treinador)).hasSize(3);
    }

    @Test
    void exameVazioSoAvisaQuandoChegaValorOuOPrimeiroArquivoESoUmaVez() throws Exception {
        Map<String, Object> vazio = Map.of("dataColeta", LocalDate.now(Fuso.BRASILIA).toString());
        String comArquivo = "/aluno/exames/" + api.post("/aluno/exames", aluno, vazio, 201).path("id").asString();
        assertThat(sino(treinador)).isEmpty();
        anexar(comArquivo, aluno, PDF);
        assertThat(sino(treinador)).hasSize(1);
        anexar(comArquivo, aluno, PDF);
        api.put(comArquivo, aluno, entrada(LocalDate.now(Fuso.BRASILIA), "92"), 200);
        assertThat(sino(treinador)).hasSize(1);

        String comValor = "/aluno/exames/" + api.post("/aluno/exames", aluno, vazio, 201).path("id").asString();
        api.put(comValor, aluno, vazio, 200);
        assertThat(sino(treinador)).hasSize(1);
        api.put(comValor, aluno, entrada(LocalDate.now(Fuso.BRASILIA), "92"), 200);
        assertThat(sino(treinador)).hasSize(2);

        // O arquivo que a equipe anexa não avisa ninguém.
        String daEquipe = doAluno() + "/" + api.post(doAluno(), treinador, vazio, 201).path("id").asString();
        anexar(daEquipe, treinador, PDF);
        assertThat(sino(treinador)).hasSize(2);
    }

    @Test
    void validaDataEMarcadores() throws Exception {
        api.post(doAluno(), treinador, entrada(LocalDate.now(Fuso.BRASILIA).plusDays(2), "92"), 422);
        api.post(doAluno(), treinador, entrada(LocalDate.of(1980, 1, 1), "92"), 422);
        api.post(doAluno(), treinador, Map.of("dataColeta", LocalDate.now(Fuso.BRASILIA).toString(),
                "marcadores", List.of(Map.of("nome", " ", "valor", "1"))), 400);
        // Exame sem nenhum marcador vale (só o arquivo, a conferir depois).
        api.post(doAluno(), treinador, Map.of("dataColeta", LocalDate.now(Fuso.BRASILIA).toString()), 201);
    }

    // ---- arquivo ----

    @Test
    void alunoAnexaOLaudoEAEquipeBaixaOMesmoArquivo() throws Exception {
        UUID exame = exameDoAluno("92");

        UUID arquivo = anexar("/aluno/exames/" + exame, aluno, PDF);

        MvcResult baixado = baixar(doAluno() + "/" + exame + "/arquivos/" + arquivo, treinador, 200);
        assertThat(baixado.getResponse().getContentAsByteArray()).isEqualTo(PDF);
        assertThat(baixado.getResponse().getContentType()).isEqualTo("application/pdf");
        assertThat(baixado.getResponse().getHeader("Cache-Control")).contains("no-store");
        assertThat(baixado.getResponse().getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
        JsonNode lista = api.get("/aluno/exames", aluno, 200);
        assertThat(lista.path("arquivoHabilitado").asBoolean()).isTrue();
        JsonNode doLaudo = lista.path("exames").get(0).path("arquivos");
        assertThat(doLaudo).hasSize(1);
        assertThat(doLaudo.get(0).path("tipo").asString()).isEqualTo("PDF");
        assertThat(doLaudo.get(0).path("tamanho").asInt()).isEqualTo(PDF.length);
        assertThat(baixar("/aluno/exames/" + exame + "/arquivos/" + arquivo, aluno, 200).getResponse().getContentAsByteArray()).isEqualTo(PDF);
    }

    @Test
    void laudoEmVariosArquivosGuardaNaOrdemRemoveUmSoEParaNoLimite() throws Exception {
        String exame = "/aluno/exames/" + exameDoAluno("92");
        byte[] outroPdf = "%PDF-1.7 segunda folha ficticia".getBytes(StandardCharsets.UTF_8);
        UUID primeiro = anexar(exame, aluno, PDF);
        UUID segundo = anexar(exame, aluno, outroPdf);
        assertThat(baixar(exame + "/arquivos/" + primeiro, aluno, 200).getResponse().getContentAsByteArray()).isEqualTo(PDF);
        assertThat(baixar(exame + "/arquivos/" + segundo, aluno, 200).getResponse().getContentAsByteArray()).isEqualTo(outroPdf);

        api.delete(exame + "/arquivos/" + primeiro, aluno, 200);

        JsonNode sobrou = api.get("/aluno/exames", aluno, 200).path("exames").get(0).path("arquivos");
        assertThat(sobrou).hasSize(1);
        assertThat(sobrou.get(0).path("id").asString()).isEqualTo(segundo.toString());
        baixar(exame + "/arquivos/" + primeiro, aluno, 404);
        assertThat(MinioDeTeste.existe(chaveDoOriginal(primeiro))).isFalse();
        assertThat(MinioDeTeste.existe(chaveDoOriginal(segundo))).isTrue();

        for (int i = 1; i < RegrasDoExame.ARQUIVOS_POR_EXAME; i++) {
            anexar(exame, aluno, PDF);
        }
        assertThat(api.ler(enviarArquivo(exame + "/arquivos", aluno, PDF, 422)).path("codigo").asString()).isEqualTo("EXAME_ARQUIVOS_LIMITE");
    }

    @Test
    void sugestoesTrazemLaboratorioEMarcadorDaConsultoriaSemValorESemRepetir() throws Exception {
        api.post(doAluno() + "/" + exameDoAluno("77777") + "/conferir", treinador, null, 200);
        UUID outroAluno = api.criarAluno(treinador, "Outro Aluno Fictício");
        api.post("/alunos/" + outroAluno + "/exames", treinador, Map.of("dataColeta", LocalDate.now(Fuso.BRASILIA).toString(),
                "laboratorio", "LABORATORIO ficticio", "marcadores", List.of(Map.of("nome", "GLICOSE", "valor", "1"),
                        Map.of("nome", "TSH", "valor", "<0,01", "unidade", "mUI/L"))), 201);

        JsonNode sugestoes = api.get(doAluno() + "/sugestoes", treinador, 200);

        assertThat(sugestoes.path("laboratorios")).hasSize(1);
        assertThat(sugestoes.path("marcadores")).hasSize(3);
        for (JsonNode m : sugestoes.path("marcadores")) {
            assertThat(m.path("unidade").asString()).isEqualTo("TSH".equals(m.path("nome").asString()) ? "mUI/L" : "mg/dL");
        }
        assertThat(sugestoes.toString()).doesNotContain("77777", "0,01");
    }

    @Test
    void sugestoesSoVemDeExameConferidoEComATravaSoDosProprios() throws Exception {
        UUID exame = exameDoAluno("92");
        UUID outroAluno = api.criarAluno(treinador, "Outro Aluno Fictício");
        api.post("/alunos/" + outroAluno + "/exames", treinador, Map.of("dataColeta", LocalDate.now(Fuso.BRASILIA).toString(),
                "laboratorio", "Outro Lab", "marcadores", List.of(Map.of("nome", "TSH", "valor", "1"))), 201);
        // O que o aluno escreveu só entra depois de a equipe conferir.
        assertThat(api.get(doAluno() + "/sugestoes", treinador, 200).toString()).contains("TSH", "Outro Lab").doesNotContain("Glicose", "Laboratório Fictício");
        api.post(doAluno() + "/" + exame + "/conferir", treinador, null, 200);
        assertThat(api.get(doAluno() + "/sugestoes", treinador, 200).toString()).contains("TSH", "Outro Lab", "Glicose", "Laboratório Fictício");

        JsonNode travado = membroTravado();
        responsavel(travado);

        assertThat(api.get(doAluno() + "/sugestoes", travado, 200).toString()).contains("Glicose", "Laboratório Fictício").doesNotContain("TSH", "Outro Lab");
    }

    @Test
    void envioInterrompidoFicaNaFilaDeRemocaoEORegistradoSaiDela() throws Exception {
        UUID exame = exameDoAluno("92");
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        UUID interrompido = UUID.randomUUID();
        TenantContext.executarComo(consultoria, () -> servico.reservarArquivo(alunoId, exame, true, interrompido));

        // Uma hora de prazo: a fila não apaga um envio em andamento.
        assertThat(banco.queryForObject("select count(*) from foto_remocao where objeto = ? and consultoria_id = ? and proxima_tentativa "
                + "between now() + interval '50 minutes' and now() + interval '70 minutes'", Integer.class, interrompido, consultoria)).isEqualTo(1);

        UUID registrado = anexar("/aluno/exames/" + exame, aluno, PDF);
        assertThat(banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, registrado)).isZero();
        banco.update("delete from foto_remocao where objeto = ?", interrompido);
    }

    @Test
    void laudoGrandeDemaisParaAIaERecusadoAntesDeBaixar() throws Exception {
        UUID exame = exameDoAluno("92");
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        // Só as linhas, sem objeto no bucket: a recusa sai da soma dos tamanhos.
        for (int i = 0; i < 2; i++) {
            banco.update("insert into exame_arquivo (id, consultoria_id, exame_id, aluno_id, tipo, tamanho) values (?, ?, ?, ?, 'PDF', ?)",
                    UUID.randomUUID(), consultoria, exame, alunoId, RegrasDoExame.ARQUIVO_BYTES_MAXIMO);
        }
        assertThat(TenantContext.executarComo(consultoria, () -> servico.localizarParaLeitura(alunoId, exame, true))).hasSize(2);
        banco.update("insert into exame_arquivo (id, consultoria_id, exame_id, aluno_id, tipo, tamanho) values (?, ?, ?, ?, 'JPEG', 1)",
                UUID.randomUUID(), consultoria, exame, alunoId);

        assertThatThrownBy(() -> TenantContext.executarComo(consultoria, () -> servico.localizarParaLeitura(alunoId, exame, true)))
                .isInstanceOf(ExameException.class).hasMessageContaining("20 MB");
    }

    @Test
    void recusaArquivoQueNaoEPdfNemJpegPelaAssinatura() throws Exception {
        UUID exame = exameDoAluno("92");

        enviarArquivo("/aluno/exames/" + exame + "/arquivos", aluno, "<html>nao e laudo</html>".getBytes(StandardCharsets.UTF_8), 422);
        // Nada ficou guardado: o exame segue sem arquivo.
        assertThat(api.get("/aluno/exames", aluno, 200).path("exames").get(0).path("arquivos")).isEmpty();
    }

    @Test
    void aceitaOriginalDeAte10MiBERecusaUmByteAMais() throws Exception {
        UUID exame = exameDoAluno("92");
        byte[] noLimite = new byte[RegrasDoExame.ARQUIVO_BYTES_MAXIMO];
        System.arraycopy(PDF, 0, noLimite, 0, PDF.length);

        UUID arquivo = anexar("/aluno/exames/" + exame, aluno, noLimite);
        assertThat(baixar(doAluno() + "/" + exame + "/arquivos/" + arquivo, treinador, 200).getResponse().getContentAsByteArray()).hasSize(noLimite.length);

        byte[] acima = new byte[RegrasDoExame.ARQUIVO_BYTES_MAXIMO + 1];
        System.arraycopy(PDF, 0, acima, 0, PDF.length);
        MvcResult recusado = enviarArquivo("/aluno/exames/" + exame + "/arquivos", aluno, acima, 413);
        assertThat(api.ler(recusado).path("codigo").asString()).isEqualTo("EXAME_ARQUIVO_GRANDE");
        // Nada mais ficou guardado: segue só o arquivo que coube.
        assertThat(api.get("/aluno/exames", aluno, 200).path("exames").get(0).path("arquivos")).hasSize(1);
    }

    @Test
    void apagarOExameTiraOArquivoDoBucketEDeixaAFilaVazia() throws Exception {
        UUID exame = exameDoAluno("92");
        UUID arquivo = anexar("/aluno/exames/" + exame, aluno, PDF);
        String chave = chaveDoOriginal(arquivo);
        assertThat(MinioDeTeste.existe(chave)).isTrue();

        api.delete("/aluno/exames/" + exame, aluno, 204);

        assertThat(banco.queryForObject("select count(*) from exame where id = ?", Integer.class, exame)).isZero();
        assertThat(banco.queryForObject("select count(*) from exame_marcador where exame_id = ?", Integer.class, exame)).isZero();
        assertThat(banco.queryForObject("select count(*) from exame_arquivo where exame_id = ?", Integer.class, exame)).isZero();
        // Entra na fila, mas depois do commit a API já apaga no bucket e conclui o item: com o MinIO de pé não sobra nada nem na fila.
        assertThat(MinioDeTeste.existe(chave)).isFalse();
        assertThat(banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, arquivo)).isZero();
    }

    /** Chave do arquivo (PDF) no bucket: consultorias/&lt;consultoria do aluno&gt;/exames/&lt;arquivo&gt;.pdf. */
    private String chaveDoOriginal(UUID arquivo) {
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        return "consultorias/" + consultoria + "/exames/" + arquivo + ".pdf";
    }

    // ---- leitura por IA ----

    @Test
    void semAsChavesDeIaALeituraRespondeIndisponivelENadaSaiDoServidor() throws Exception {
        UUID exame = exameDoAluno("92");
        anexar("/aluno/exames/" + exame, aluno, FOTO);

        assertThat(api.get("/aluno/exames", aluno, 200).path("leituraPorIa").asBoolean()).isFalse();
        JsonNode erro = api.post("/aluno/exames/" + exame + "/ler", aluno, null, 503);
        assertThat(erro.path("codigo").asString()).isEqualTo("EXAME_LEITURA_INDISPONIVEL");
        api.post(doAluno() + "/" + exame + "/ler", treinador, null, 503);
        assertThat(banco.queryForObject("select count(*) from auditoria where entidade = 'EXAME' and acao = 'EXAME_LIDO_POR_IA'"
                + " and consultoria_id = (select consultoria_id from aluno where id = ?)", Integer.class, alunoId)).isZero();
    }

    @Test
    void leituraPorIaPara429NaDecimaPrimeiraDaHoraPorUsuarioDaConsultoria() throws Exception {
        UUID exame = exameDoAluno("92");
        anexar("/aluno/exames/" + exame, aluno, FOTO);
        String doProprio = "/aluno/exames/" + exame + "/ler";
        String daEquipe = doAluno() + "/" + exame + "/ler";

        for (String[] caso : new String[][] {{doProprio, "aluno"}, {daEquipe, "equipe"}}) {
            JsonNode login = "aluno".equals(caso[1]) ? aluno : treinador;
            // Sem as chaves cada tentativa é 503, e conta: cada usuário tem o próprio balde.
            for (int i = 0; i < 10; i++) {
                api.post(caso[0], login, null, 503);
            }
            MvcResult barrado = mvc.perform(post(caso[0]).header("X-Treinos-Cliente", "nativo")
                    .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))).andExpect(status().is(429)).andReturn();
            assertThat(api.ler(barrado).path("codigo").asString()).isEqualTo("EXAME_LEITURA_LIMITE");
            assertThat(api.ler(barrado).path("message").asString()).contains("leituras com IA");
            assertThat(barrado.getResponse().getHeader(HttpHeaders.RETRY_AFTER)).isNotBlank();
        }

        // Quem estourou não gasta o de outra pessoa: outro membro da mesma consultoria e outra consultoria seguem.
        api.post(daEquipe, membroComPermissoes(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "EXAME_LER", "EXAME_ALTERAR")), null, 503);
        JsonNode outro = api.novoTreinador();
        UUID alunoDeLa = api.criarAluno(outro, "Aluno Fictício de Fora");
        api.post("/alunos/" + alunoDeLa + "/exames/" + exame + "/ler", outro, null, 404);
    }

    @Test
    void laudoComTextoEMarcadoresConhecidosEhLidoSemIaESemGravarNadaESoPorQuemPediu() throws Exception {
        MvcResult pedido = enviarArquivo("/aluno/exames/leituras", aluno,
                pdfComTexto("Paciente: Fulano de Teste", "Data da coleta: 10/03/2026", "Glicose: 92 mg/dL 70 a 99"), 202);
        String leitura = "/aluno/exames/leituras/" + api.ler(pedido).path("id").asString();

        JsonNode lida = pronta(leitura, aluno);

        assertThat(lida.path("estado").asString()).isEqualTo("PRONTA");
        assertThat(lida.path("resultado").path("lidoComIa").asBoolean()).isFalse();
        JsonNode coleta = lida.path("resultado").path("coletas").get(0);
        assertThat(coleta.path("dataColeta").asString()).isEqualTo("2026-03-10");
        assertThat(coleta.path("marcadores").get(0).path("valor").asString()).isEqualTo("92");
        assertThat(api.get("/aluno/exames", aluno, 200).path("exames")).isEmpty();
        // Outro usuário (mesmo da consultoria), pela rota da equipe, e outra consultoria não a veem.
        String id = lida.path("id").asString();
        api.get(doAluno() + "/leituras/" + id, treinador, 404);
        UUID colega = api.criarAluno(treinador, "Aluno Fictício Colega");
        api.get("/aluno/exames/leituras/" + id, api.convidarEEntrar(treinador, colega), 404);
        JsonNode outro = api.novoTreinador();
        api.get(doAluno() + "/leituras/" + id, outro, 404);
        api.delete(leitura, aluno, 204);
        api.get(leitura, aluno, 404);
    }

    @Test
    void historicoUneSinonimosESeparaUnidadesDiferentes() throws Exception {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        for (var caso : List.of(Map.entry("TGO", "U/L"), Map.entry("AST (TGO)", "U/L"), Map.entry("Glicose", "mg/dL"), Map.entry("Glicemia", "mmol/L"))) {
            api.post(doAluno(), treinador, Map.of("dataColeta", hoje.minusDays(3).toString(),
                    "marcadores", List.of(marcador(caso.getKey(), "30", caso.getValue(), "", false))), 201);
        }

        JsonNode series = api.get(doAluno() + "/marcadores", treinador, 200);

        assertThat(series).hasSize(3);
        List<Integer> pontos = new java.util.ArrayList<>();
        series.forEach(s -> pontos.add(s.path("pontos").size()));
        assertThat(pontos).containsExactlyInAnyOrder(2, 1, 1);
    }

    private JsonNode pronta(String caminho, JsonNode login) throws Exception {
        long limite = System.currentTimeMillis() + 30_000;
        JsonNode leitura = api.get(caminho, login, 200);
        while (Set.of("NA_FILA", "LENDO").contains(leitura.path("estado").asString()) && System.currentTimeMillis() < limite) {
            Thread.sleep(100);
            leitura = api.get(caminho, login, 200);
        }
        return leitura;
    }

    private static byte[] pdfComTexto(String... linhas) throws java.io.IOException {
        try (var documento = new org.apache.pdfbox.pdmodel.PDDocument(); var saida = new java.io.ByteArrayOutputStream()) {
            var pagina = new org.apache.pdfbox.pdmodel.PDPage();
            documento.addPage(pagina);
            try (var texto = new org.apache.pdfbox.pdmodel.PDPageContentStream(documento, pagina)) {
                texto.beginText();
                texto.setFont(new org.apache.pdfbox.pdmodel.font.PDType1Font(org.apache.pdfbox.pdmodel.font.Standard14Fonts.FontName.HELVETICA), 12);
                texto.newLineAtOffset(50, 700);
                for (String linha : linhas) {
                    texto.showText(linha);
                    texto.newLineAtOffset(0, -18);
                }
                texto.endText();
            }
            documento.save(saida);
            return saida.toByteArray();
        }
    }

    @Test
    void bancoRecusaMarcadorEArquivoDeOutroAlunoQueNaoODoExame() throws Exception {
        UUID exame = exameDoAluno("92");
        UUID arquivo = anexar("/aluno/exames/" + exame, aluno, PDF);
        UUID colega = api.criarAluno(treinador, "Aluno Fictício Colega");

        assertThatThrownBy(() -> banco.update("update exame_marcador set aluno_id = ? where exame_id = ?", colega, exame))
                .hasMessageContaining("fk_exame_marcador_exame");
        assertThatThrownBy(() -> banco.update("update exame_arquivo set aluno_id = ? where id = ?", colega, arquivo))
                .hasMessageContaining("fk_exame_arquivo_exame");
    }

    // ---- auditoria, exportação e anonimização ----

    @Test
    void auditoriaTemResumoFixoSemValorNemNomeDeMarcador() throws Exception {
        UUID exame = exameDoAluno("VALOR-SECRETO-FICTICIO");
        // O aluno corrige o que enviou (EXAME_ALTERADO); quando a equipe salva, o exame fecha (EXAME_CONFERIDO).
        api.put("/aluno/exames/" + exame, aluno, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(3), "OUTRO-VALOR-FICTICIO"), 200);
        api.put(doAluno() + "/" + exame, treinador, entrada(LocalDate.now(Fuso.BRASILIA).minusDays(3), "TERCEIRO-VALOR-FICTICIO"), 200);
        api.post(doAluno() + "/" + exame + "/conferir", treinador, null, 200);

        List<Map<String, Object>> linhas = banco.queryForList("select acao, resumo from auditoria where entidade = 'EXAME' and entidade_id = ?", exame);
        assertThat(linhas).extracting(l -> l.get("acao").toString()).contains("EXAME_ENVIADO", "EXAME_ALTERADO", "EXAME_CONFERIDO");
        assertThat(linhas.toString()).doesNotContain("SECRETO", "OUTRO-VALOR", "TERCEIRO-VALOR", "Glicose", "Colesterol");
    }

    @Test
    void exportacaoTrazOsExamesEAnonimizarApagaTudoComOArquivo() throws Exception {
        UUID exame = exameDoAluno("92");
        UUID arquivo = anexar("/aluno/exames/" + exame, aluno, PDF);
        String chave = chaveDoOriginal(arquivo);

        JsonNode exportacao = api.get("/alunos/" + alunoId + "/exportacao", treinador, 200);
        assertThat(exportacao.path("exames").path("itens")).hasSize(1);
        assertThat(exportacao.path("exames").path("itens").get(0).path("marcadores")).hasSize(2);

        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        banco.update("insert into leitura (id, consultoria_id, usuario_id, aluno_id, alvo, estado, etapa, criada_em, expira_em) "
                + "select gen_random_uuid(), a.consultoria_id, u.id, a.id, 'EXAME', 'PRONTA', 'TEXTO', now(), now() + interval '1 day' "
                + "from aluno a join usuario u on u.consultoria_id = a.consultoria_id where a.id = ? limit 1", alunoId);

        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Fictício Exames"), 200);

        assertThat(banco.queryForObject("select count(*) from leitura where aluno_id = ?", Integer.class, alunoId)).isZero();
        assertThat(banco.queryForObject("select count(*) from exame where aluno_id = ?", Integer.class, alunoId)).isZero();
        assertThat(banco.queryForObject("select count(*) from exame_marcador where aluno_id = ?", Integer.class, alunoId)).isZero();
        assertThat(banco.queryForObject("select count(*) from exame_arquivo where aluno_id = ?", Integer.class, alunoId)).isZero();
        assertThat(MinioDeTeste.existe(chave)).isFalse();
        assertThat(banco.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, arquivo)).isZero();
    }

    @Test
    void exportacaoOmiteAsSecaoDeExamesSemAPermissao() throws Exception {
        exameDoAluno("92");
        JsonNode semExame = membroComPermissoes(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR"));

        JsonNode resposta = api.get("/alunos/" + alunoId + "/exportacao", semExame, 200);

        assertThat(resposta.path("secoesOmitidas").toString()).contains("exames");
    }

    @Test
    void toStringDosDtosNaoMostraValores() {
        var m = new ExameDtos.MarcadorEntrada("Glicose", "92", "mg/dL", null, false);
        var e = new ExameDtos.ExameEntrada(LocalDate.now(Fuso.BRASILIA), "Lab", List.of(m));

        assertThat(m.toString() + e).doesNotContain("Glicose", "92");
    }
}
