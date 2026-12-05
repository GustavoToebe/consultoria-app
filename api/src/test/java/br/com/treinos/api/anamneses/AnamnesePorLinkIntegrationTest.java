package br.com.treinos.api.anamneses;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.fotos.FotosDeTeste;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Color;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Anamnese por link de uso único (E3, 04/12): atribuir devolve o link, a página pública consulta, sobe fotos e envia sem login, e o
 * código morre ao enviar, dispensar e gerar outro. O código nunca vai a caminho, query, auditoria nem coluna (só o hash). Só dados
 * fictícios.
 */
@AutoConfigureMockMvc
class AnamnesePorLinkIntegrationTest extends AbstractIntegrationTest {

    private static final String PREFIXO_DO_LINK = "/anamnese#codigo=";
    private static final String OBJETIVO = "Objetivo fictício pelo link";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID aluno;
    private JsonNode questionario;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, "Aluno Fictício Link");
        questionario = publicar();
    }

    // ---- apoio ----

    /** Objetivo (texto obrigatório com destino), peso (destino) e fotos: o suficiente para o que o link faz. */
    private JsonNode publicar() throws Exception {
        Map<String, Object> objetivo = Map.of("id", "objetivo", "tipo", "TEXTO", "rotulo", "Objetivo", "obrigatoria", true,
                "destino", "OBJETIVO");
        Map<String, Object> peso = Map.of("id", "peso", "tipo", "PESO", "rotulo", "Peso", "obrigatoria", false, "destino", "PESO");
        Map<String, Object> fotos = Map.of("id", "fotos", "tipo", "FOTOS", "rotulo", "Fotos fictícias", "obrigatoria", false);
        String nome = "Anamnese " + UUID.randomUUID();
        JsonNode q = api.post("/questionarios", treinador, Map.of("nome", nome, "origem", "VAZIO", "finalidade", "ANAMNESE"), 200);
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", nome);
        corpo.put("conteudo", Map.of("instrucoes", List.of(), "secoes", List.of(
                Map.of("uid", "s1", "titulo", "Geral", "perguntas", List.of(objetivo, peso, fotos)))));
        corpo.put("versao", q.path("versao").asLong());
        JsonNode salvo = api.put("/questionarios/" + q.path("id").asString(), treinador, corpo, 200);
        return api.post("/questionarios/" + q.path("id").asString() + "/publicar", treinador,
                Map.of("versao", salvo.path("versao").asLong(), "confirmarAvisos", true), 200);
    }

    private JsonNode atribuir() throws Exception {
        return api.post("/alunos/" + aluno + "/anamneses", treinador, Map.of("questionarioId", questionario.path("id").asString()), 200);
    }

    private static String codigoDo(JsonNode atribuida) {
        String link = atribuida.path("link").asString();
        assertThat(link).contains(PREFIXO_DO_LINK);
        return link.substring(link.indexOf(PREFIXO_DO_LINK) + PREFIXO_DO_LINK.length());
    }

    private JsonNode consultar(String codigo, int status) throws Exception {
        return api.post("/publico/anamneses/consultar", null, Map.of("codigo", codigo), status);
    }

    private JsonNode enviar(String codigo, JsonNode consulta, Map<String, Object> respostas, int status) throws Exception {
        return api.post("/publico/anamneses/enviar", null, Map.of("codigo", codigo,
                "questionarioVersaoId", consulta.path("questionarioVersaoId").asString(), "respostas", respostas), status);
    }

    private MvcResult subirFoto(String codigo, int status) throws Exception {
        return mvc.perform(multipart("/publico/anamneses/fotos")
                        .file(new MockMultipartFile("arquivo", "x.jpg", "image/jpeg", FotosDeTeste.jpeg(Color.GREEN, 300, false)))
                        .file(new MockMultipartFile("codigo", "", "text/plain", codigo.getBytes(java.nio.charset.StandardCharsets.UTF_8))))
                .andExpect(status().is(status)).andReturn();
    }

    private String hashNoBanco(String anamneseId) {
        return banco.queryForObject("select codigo_publico_hash from anamnese where id = ?::uuid", String.class, anamneseId);
    }

    private int auditorias(String anamneseId, String acao) {
        return banco.queryForObject("select count(*) from auditoria where entidade_id = ?::uuid and acao = ?", Integer.class,
                anamneseId, acao);
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador,
                Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    // ---- testes ----

    @Test
    void atribuirDevolveLinkNoStoreEGuardaSoOHash() throws Exception {
        MvcResult r = mvc.perform(post("/alunos/" + aluno + "/anamneses").header("X-Treinos-Cliente", "nativo")
                        .header("Authorization", ApiDeTeste.bearer(treinador)).contentType("application/json")
                        .content(json.writeValueAsString(Map.of("questionarioId", questionario.path("id").asString()))))
                .andExpect(status().isOk()).andReturn();
        assertThat(r.getResponse().getHeader("Cache-Control")).contains("no-store");
        JsonNode atribuida = api.ler(r);
        String codigo = codigoDo(atribuida);
        String id = atribuida.path("anamnese").path("id").asString();

        assertThat(atribuida.path("link").asString()).endsWith(PREFIXO_DO_LINK + codigo).startsWith("http");
        assertThat(codigo).hasSize(43);
        assertThat(hashNoBanco(id)).isEqualTo(OpaqueTokenGenerator.hash(codigo));
        assertThat(atribuida.path("anamnese").path("situacao").asString()).isEqualTo("PENDENTE");
        // O detalhe e a lista nunca trazem o código nem o hash; a auditoria tem resumo fixo.
        assertThat(api.get("/anamneses/" + id, treinador, 200).toString()).doesNotContain(codigo).doesNotContain("codigo");
        assertThat(api.get("/alunos/" + aluno + "/anamneses", treinador, 200).toString()).doesNotContain(codigo);
        assertThat(banco.queryForObject("select count(*) from auditoria where resumo like ?", Integer.class, "%" + codigo + "%")).isZero();
        assertThat(auditorias(id, "ANAMNESE_ATRIBUIDA")).isEqualTo(1);
    }

    @Test
    void consultarDevolveSoMarcaPrimeiroNomeEPerguntas() throws Exception {
        String codigo = codigoDo(atribuir());
        MvcResult r = mvc.perform(post("/publico/anamneses/consultar").header("X-Treinos-Cliente", "nativo")
                        .contentType("application/json").content(json.writeValueAsString(Map.of("codigo", codigo))))
                .andExpect(status().isOk()).andReturn();
        assertThat(r.getResponse().getHeader("Cache-Control")).contains("no-store");
        JsonNode c = api.ler(r);

        List<String> campos = new ArrayList<>();
        c.propertyNames().forEach(campos::add);
        assertThat(campos).containsExactlyInAnyOrder("consultoria", "primeiroNome", "anamneseId", "questionarioVersaoId", "modelo",
                "fotosHabilitadas");
        assertThat(c.path("primeiroNome").asString()).isEqualTo("Aluno");
        assertThat(c.path("modelo").path("secoes")).hasSize(1);
        assertThat(c.path("modelo").path("secoes").get(0).path("perguntas")).hasSize(3);
        assertThat(c.path("anamneseId").asString()).isNotBlank();
        assertThat(c.toString()).doesNotContain("Fictício Link").doesNotContain("respostas");
    }

    @Test
    void codigoInvalidoInexistenteOuUsadoDaOMesmo404() throws Exception {
        String codigo = codigoDo(atribuir());
        JsonNode malformado = consultar("curto", 404);
        JsonNode inexistente = consultar(OpaqueTokenGenerator.gerar(), 404);
        assertThat(inexistente.path("message").asString()).isEqualTo(malformado.path("message").asString());
        // Código vazio é erro de validação, não 404.
        api.post("/publico/anamneses/consultar", null, Map.of("codigo", ""), 400);
        // O código no caminho ou na query não existe como rota.
        mvc.perform(get("/publico/anamneses/" + codigo)).andExpect(status().is4xxClientError());
        mvc.perform(get("/publico/anamneses/consultar").param("codigo", codigo)).andExpect(status().is4xxClientError());
        consultar(codigo, 200);
    }

    @Test
    void enviarPeloLinkGravaZeraOCodigoEPreencheOCadastro() throws Exception {
        JsonNode atribuida = atribuir();
        String codigo = codigoDo(atribuida);
        String id = atribuida.path("anamnese").path("id").asString();
        JsonNode consulta = consultar(codigo, 200);

        // Versão que não é a da atribuição: 409, e o link continua valendo.
        api.post("/publico/anamneses/enviar", null, Map.of("codigo", codigo, "questionarioVersaoId", UUID.randomUUID().toString(),
                "respostas", Map.of("objetivo", OBJETIVO)), 409);
        // Falta o obrigatório: 422, e o link continua valendo.
        enviar(codigo, consulta, Map.of(), 422);
        assertThat(hashNoBanco(id)).isNotNull();

        enviar(codigo, consulta, Map.of("objetivo", OBJETIVO, "peso", 82.5), 204);

        assertThat(hashNoBanco(id)).isNull();
        JsonNode d = api.get("/anamneses/" + id, treinador, 200);
        assertThat(d.path("situacao").asString()).isEqualTo("ENVIADA");
        assertThat(d.path("respostas").path("objetivo").asString()).isEqualTo(OBJETIVO);
        assertThat(api.get("/alunos/" + aluno, treinador, 200).path("objetivo").asString()).isEqualTo(OBJETIVO);
        // O aluno não tem acesso: o peso entra como registrado por quem atribuiu.
        JsonNode pesos = api.get("/alunos/" + aluno + "/pesos", treinador, 200);
        assertThat(pesos).hasSize(1);
        assertThat(pesos.get(0).path("pesoKg").decimalValue()).isEqualByComparingTo("82.5");

        // Auditoria do Sistema, resumo fixo, sem o código.
        assertThat(auditorias(id, "ANAMNESE_ENVIADA")).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from auditoria where entidade_id = ?::uuid and acao = 'ANAMNESE_ENVIADA' "
                + "and usuario_id is null", Integer.class, id)).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from auditoria where resumo like ?", Integer.class, "%" + codigo + "%")).isZero();

        // O link morreu: consultar e reenviar dão o mesmo 404.
        consultar(codigo, 404);
        enviar(codigo, consulta, Map.of("objetivo", "Outro objetivo"), 404);
        assertThat(api.get("/alunos/" + aluno, treinador, 200).path("objetivo").asString()).isEqualTo(OBJETIVO);
    }

    @Test
    void envioLogadoTambemZeraOCodigoDoLink() throws Exception {
        JsonNode atribuida = atribuir();
        String codigo = codigoDo(atribuida);
        String id = atribuida.path("anamnese").path("id").asString();
        JsonNode login = api.convidarEEntrar(treinador, aluno);

        api.post("/aluno/anamnese/" + id + "/enviar", login, Map.of("questionarioVersaoId",
                atribuida.path("anamnese").path("questionarioVersaoId").asString(), "respostas", Map.of("objetivo", OBJETIVO)), 200);

        assertThat(hashNoBanco(id)).isNull();
        consultar(codigo, 404);
    }

    @Test
    void gerarOutroLinkInvalidaOAnteriorEDispensarMataOLink() throws Exception {
        JsonNode atribuida = atribuir();
        String antigo = codigoDo(atribuida);
        String id = atribuida.path("anamnese").path("id").asString();

        MvcResult r = mvc.perform(post("/anamneses/" + id + "/link").header("X-Treinos-Cliente", "nativo")
                        .header("Authorization", ApiDeTeste.bearer(treinador)))
                .andExpect(status().isOk()).andReturn();
        assertThat(r.getResponse().getHeader("Cache-Control")).contains("no-store");
        String novo = codigoDo(api.ler(r));
        assertThat(novo).isNotEqualTo(antigo);
        assertThat(hashNoBanco(id)).isEqualTo(OpaqueTokenGenerator.hash(novo));
        consultar(antigo, 404);
        consultar(novo, 200);
        assertThat(auditorias(id, "ANAMNESE_LINK_GERADO")).isEqualTo(1);
        assertThat(banco.queryForObject("select count(*) from auditoria where resumo like ?", Integer.class, "%" + novo + "%")).isZero();
        // Gerar o link não mexe na versão da anamnese (a tela da equipe não perde a edição por isso).
        assertThat(api.get("/anamneses/" + id, treinador, 200).path("versao").asLong())
                .isEqualTo(atribuida.path("anamnese").path("versao").asLong());

        // Quem só lê não gera link; outra consultoria recebe 404.
        JsonNode soLer = membro(CatalogoPermissoes.comDependencias(Set.of("ANAMNESE_LER")));
        api.post("/anamneses/" + id + "/link", soLer, null, 403);
        api.post("/anamneses/" + id + "/link", api.novoTreinador(), null, 404);

        JsonNode dispensada = api.post("/anamneses/" + id + "/dispensar", treinador,
                Map.of("motivo", "Motivo fictício", "versao", api.get("/anamneses/" + id, treinador, 200).path("versao").asLong()), 200);
        assertThat(dispensada.path("situacao").asString()).isEqualTo("DISPENSADA");
        assertThat(hashNoBanco(id)).isNull();
        consultar(novo, 404);
        api.post("/anamneses/" + id + "/link", treinador, null, 409);
    }

    @Test
    void fotosPublicasLigamNoEnvioTemLimiteEPodemSerRemovidas() throws Exception {
        String codigo = codigoDo(atribuir());
        JsonNode consulta = consultar(codigo, 200);
        assertThat(consulta.path("fotosHabilitadas").asBoolean()).isTrue();

        // Sem código ou com código que não existe: 404, sem gravar.
        subirFoto(OpaqueTokenGenerator.gerar(), 404);
        // Arquivo que não é JPEG: recusado como no envio logado.
        mvc.perform(multipart("/publico/anamneses/fotos")
                        .file(new MockMultipartFile("arquivo", "x.jpg", "image/jpeg", "não é imagem".getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                        .file(new MockMultipartFile("codigo", "", "text/plain", codigo.getBytes(java.nio.charset.StandardCharsets.UTF_8))))
                .andExpect(status().is4xxClientError());

        MvcResult sobe = subirFoto(codigo, 200);
        assertThat(sobe.getResponse().getHeader("Cache-Control")).contains("no-store");
        String foto = api.ler(sobe).path("id").asString();
        String removida = api.ler(subirFoto(codigo, 200)).path("id").asString();
        mvc.perform(delete("/publico/anamneses/fotos/" + removida).header("X-Anamnese-Codigo", codigo))
                .andExpect(status().isNoContent());
        // Remover de novo é idempotente (204); com código errado ou foto que não é desta anamnese: 404.
        mvc.perform(delete("/publico/anamneses/fotos/" + removida).header("X-Anamnese-Codigo", codigo)).andExpect(status().isNoContent());
        mvc.perform(delete("/publico/anamneses/fotos/" + foto).header("X-Anamnese-Codigo", OpaqueTokenGenerator.gerar()))
                .andExpect(status().isNotFound());

        enviar(codigo, consulta, Map.of("objetivo", OBJETIVO, "fotos", List.of(foto)), 204);
        // Enviada: a foto vale e o link morreu; subir outra não passa.
        assertThat(banco.queryForObject("select count(*) from atualizacao_foto where id = ?::uuid and pergunta_id = 'fotos' "
                + "and ligada_em is not null and removida_em is null", Integer.class, foto)).isEqualTo(1);
        subirFoto(codigo, 404);
        mvc.perform(delete("/publico/anamneses/fotos/" + foto).header("X-Anamnese-Codigo", codigo)).andExpect(status().isNotFound());
    }

    @Test
    void maximoDeDozeFotosPorAnamnese() throws Exception {
        String codigo = codigoDo(atribuir());
        for (int i = 0; i < 12; i++) {
            subirFoto(codigo, 200);
        }
        JsonNode erro = api.ler(subirFoto(codigo, 422));
        assertThat(erro.path("codigo").asString()).isEqualTo("FOTOS_LIMITE_ANAMNESE");
    }

    @Test
    void imagemDaPerguntaSoComOCodigoEForaDelaE404() throws Exception {
        String codigo = codigoDo(atribuir());
        // Imagem que a versão não cita (ou que não existe): 404, com o código no corpo ou no cabeçalho.
        UUID qualquer = UUID.randomUUID();
        api.post("/publico/anamneses/imagens/" + qualquer, null, Map.of("codigo", codigo), 404);
        mvc.perform(get("/publico/anamneses/imagens/" + qualquer).header("X-Anamnese-Codigo", codigo)).andExpect(status().isNotFound());
        api.post("/publico/anamneses/imagens/" + qualquer, null, Map.of("codigo", OpaqueTokenGenerator.gerar()), 404);
    }

    @Test
    void alunoInativoNaoUsaOLink() throws Exception {
        String codigo = codigoDo(atribuir());
        JsonNode consulta = consultar(codigo, 200);
        banco.update("update aluno set ativo = false, inativado_em = now() where id = ?", aluno);
        consultar(codigo, 404);
        enviar(codigo, consulta, Map.of("objetivo", OBJETIVO), 404);
    }

    @Test
    void anonimizarOAlunoZeraOCodigo() throws Exception {
        JsonNode atribuida = atribuir();
        String codigo = codigoDo(atribuida);
        String id = atribuida.path("anamnese").path("id").asString();
        api.patch("/alunos/" + aluno + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Fictício Link"), 200);
        assertThat(hashNoBanco(id)).isNull();
        consultar(codigo, 404);
    }
}
