package br.com.treinos.api.avaliacoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.fotos.FotosDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.awt.Color;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Blocos do formulário, coleta (aluno logado e convite externo), revisão antes de incorporar, fotos por vista, isolamento e LGPD.
 * Só dados fictícios.
 */
@AutoConfigureMockMvc
class ColetaDeAvaliacaoIntegrationTest extends AbstractIntegrationTest {

    private static final String NOME = "Coleta Fictícia Silva";
    private static final String NASCIMENTO = "1990-05-10";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID aluno;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        aluno = api.criarAluno(treinador, NOME);
        jdbc.update("update aluno set data_nascimento = ?::date where id = ?", NASCIMENTO, aluno);
    }

    private JsonNode pedir(List<String> medidas, List<String> vistas) throws Exception {
        return api.post("/alunos/" + aluno + "/coletas-de-avaliacao", treinador,
                Map.of("medidas", medidas, "vistas", vistas, "unidade", "CM", "videoUrl", "https://exemplo.test/video"), 200);
    }

    private String convite(String coletaId) throws Exception {
        String link = api.post("/coletas-de-avaliacao/" + coletaId + "/link", treinador, null, 200).get("link").asString();
        return link.substring(link.indexOf("#codigo=") + "#codigo=".length());
    }

    /** IP próprio: os baldes por IP são os da anamnese pública e o contexto é compartilhado entre as classes. */
    private JsonNode publico(String rota, Object corpo, int esperado) throws Exception {
        MockHttpServletResponse r = mvc.perform(MockMvcRequestBuilders.post("/publico/coletas-de-avaliacao/" + rota)
                .contentType("application/json").content(json.writeValueAsString(corpo))
                .with(req -> { req.setRemoteAddr("10.44.0." + aluno.hashCode() % 250); return req; })).andReturn().getResponse();
        assertThat(r.getStatus()).isEqualTo(esperado);
        String texto = r.getContentAsString(StandardCharsets.UTF_8);
        return texto.isBlank() ? null : json.readTree(texto);
    }

    private String subirFoto(String rota, JsonNode login, String vista, Color cor, int esperado) throws Exception {
        var pedido = MockMvcRequestBuilders.multipart(rota + "?vista=" + vista)
                .file(new MockMultipartFile("arquivo", "x.jpg", "image/jpeg", FotosDeTeste.jpeg(cor)));
        pedido.header("Authorization", ApiDeTeste.bearer(login));
        var r = mvc.perform(pedido).andReturn().getResponse();
        assertThat(r.getStatus()).isEqualTo(esperado);
        return esperado == 200 ? json.readTree(r.getContentAsString()).get("id").asString() : null;
    }

    private static MockMultipartFile parte(String nome, String valor) {
        return new MockMultipartFile(nome, "", "text/plain", valor.getBytes(StandardCharsets.UTF_8));
    }

    private int contar(String sql) {
        Integer n = jdbc.queryForObject(sql, Integer.class, aluno);
        return n == null ? 0 : n;
    }

    @Test
    void configuracaoTemPadraoGravaEConfereVersao() throws Exception {
        JsonNode padrao = api.get("/avaliacao-configuracao", treinador, 200);
        assertThat(padrao.get("medidas")).hasSize(10);
        assertThat(padrao.get("vistas")).hasSize(4);
        assertThat(padrao.get("versao").isNull()).isTrue();

        JsonNode salva = api.put("/avaliacao-configuracao", treinador, Map.of("medidas", List.of("pescoco", "cintura"),
                "vistas", List.of("FRENTE_CONTRAIDA"), "unidade", "POL", "fotosHabilitadas", true), 200);
        assertThat(salva.get("medidas")).extracting(JsonNode::asString).containsExactly("cintura", "pescoco");
        assertThat(api.put("/avaliacao-configuracao", treinador, Map.of("medidas", List.of("cintura"), "vistas", List.of(),
                "unidade", "CM", "fotosHabilitadas", true), 409).get("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        api.put("/avaliacao-configuracao", treinador, Map.of("medidas", List.of("gordura"), "vistas", List.of(),
                "versao", salva.get("versao").asLong(), "fotosHabilitadas", true), 422);
        api.put("/avaliacao-configuracao", treinador, Map.of("medidas", List.of("cintura"), "videoUrl", "http://exemplo.test",
                "versao", salva.get("versao").asLong(), "fotosHabilitadas", true), 422);
        api.put("/avaliacao-configuracao", treinador, Map.of("medidas", java.util.Arrays.asList("cintura", null),
                "versao", salva.get("versao").asLong(), "fotosHabilitadas", true), 422);
        // Cada consultoria tem a sua.
        assertThat(api.get("/avaliacao-configuracao", api.novoTreinador(), 200).get("medidas")).hasSize(10);
    }

    @Test
    void alunoInformaEEquipeRevisaAntesDeEntrarNoHistorico() throws Exception {
        api.post("/alunos/" + aluno + "/avaliacoes-fisicas", treinador,
                Map.of("data", hoje.toString(), "medidas", Map.of("cintura", 80)), 200);
        JsonNode pedido = pedir(List.of("cintura", "quadril"), List.of("FRENTE"));
        String id = pedido.get("id").asString();
        assertThat(api.post("/alunos/" + aluno + "/coletas-de-avaliacao", treinador, Map.of("medidas", List.of("cintura")), 409)
                .get("codigo").asString()).isEqualTo("COLETA_ABERTA");

        JsonNode login = api.convidarEEntrar(treinador, aluno);
        assertThat(api.get("/aluno/coleta-de-avaliacao", login, 200).get("id").asString()).isEqualTo(id);
        String fotos = "/aluno/coleta-de-avaliacao/" + id + "/fotos";
        subirFoto(fotos, login, "COSTAS", Color.RED, 422);
        String primeira = subirFoto(fotos, login, "FRENTE", Color.RED, 200);
        String nova = subirFoto(fotos, login, "FRENTE", Color.BLUE, 200);
        assertThat(nova).isNotEqualTo(primeira);

        // Antes do envio a foto é só do aluno.
        assertThat(api.get("/alunos/" + aluno + "/coletas-de-avaliacao", treinador, 200).get(0).get("fotos")).isEmpty();
        verFoto(nova, 404);

        String enviar = "/aluno/coleta-de-avaliacao/" + id + "/enviar";
        api.post(enviar, login, Map.of("data", hoje.toString(), "medidas", Map.of("peitoral", 90)), 422);
        api.post(enviar, login, Map.of("data", hoje.toString(), "medidas", Map.of("cintura", 79.5), "observacao", "Fictícia"), 204);
        api.post(enviar, login, Map.of("data", hoje.toString(), "medidas", Map.of("cintura", 70)), 409);
        subirFoto(fotos, login, "FRENTE", Color.GREEN, 409);
        // Nada entra no histórico sem revisão.
        assertThat(api.get("/alunos/" + aluno + "/avaliacoes-fisicas", treinador, 200)).hasSize(1);

        JsonNode enviada = api.get("/alunos/" + aluno + "/coletas-de-avaliacao", treinador, 200).get(0);
        assertThat(enviada.get("situacao").asString()).isEqualTo("ENVIADA");
        assertThat(enviada.get("fotos")).hasSize(1);
        verFoto(nova, 200);
        api.post("/coletas-de-avaliacao/" + id + "/incorporar", treinador,
                Map.of("versao", enviada.get("versao").asLong()), 200);

        JsonNode lista = api.get("/alunos/" + aluno + "/avaliacoes-fisicas", treinador, 200);
        assertThat(lista).hasSize(2);
        assertThat(lista).extracting(a -> a.get("origem").asString()).containsExactlyInAnyOrder("PROFISSIONAL", "ALUNO");
        JsonNode informada = lista.get(0).get("origem").asString().equals("ALUNO") ? lista.get(0) : lista.get(1);
        assertThat(informada.get("medidas").get("cintura").decimalValue()).isEqualByComparingTo("79.5");
        assertThat(informada.get("fotos")).hasSize(1);
        var foto = mvc.perform(MockMvcRequestBuilders.get("/aluno/avaliacao-fotos/" + nova)
                .header("Authorization", ApiDeTeste.bearer(login))).andReturn().getResponse();
        assertThat(foto.getStatus()).isEqualTo(200);
        assertThat(foto.getHeader("Cache-Control")).contains("no-store");

        // Resumos fixos: nem medida nem observação na auditoria.
        String trilha = jdbc.queryForList("select resumo from auditoria where entidade = 'AVALIACAO_FISICA'").toString();
        assertThat(trilha).doesNotContain("79.5").doesNotContain("Fictícia");

        // Excluir a avaliação incorporada leva também o que a coleta guardava do aluno.
        api.delete("/avaliacoes-fisicas/" + informada.get("id").asString(), treinador, 204);
        assertThat(contar("select count(*) from avaliacao_coleta where aluno_id = ? "
                + "and (data is not null or cintura_cm is not null or observacao is not null)")).isZero();
    }

    private void verFoto(String fotoId, int esperado) throws Exception {
        assertThat(mvc.perform(MockMvcRequestBuilders.get("/alunos/" + aluno + "/avaliacao-fotos/" + fotoId)
                .header("Authorization", ApiDeTeste.bearer(treinador))).andReturn().getResponse().getStatus()).isEqualTo(esperado);
    }

    private int auditorias(String acao) {
        return jdbc.queryForObject("select count(*) from auditoria where acao = ? "
                + "and consultoria_id = (select consultoria_id from aluno where id = ?)", Integer.class, acao, aluno);
    }

    @Test
    void avaliacaoSoComFotosPodeSerEditadaEAsFotosDaEquipeFicamNaAuditoria() throws Exception {
        String id = pedir(List.of(), List.of("FRENTE")).get("id").asString();
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        subirFoto("/aluno/coleta-de-avaliacao/" + id + "/fotos", login, "FRENTE", Color.RED, 200);
        api.post("/aluno/coleta-de-avaliacao/" + id + "/enviar", login, Map.of("data", hoje.toString()), 204);
        long versao = api.get("/alunos/" + aluno + "/coletas-de-avaliacao", treinador, 200).get(0).get("versao").asLong();
        api.post("/coletas-de-avaliacao/" + id + "/incorporar", treinador, Map.of("versao", versao), 200);
        JsonNode avaliacao = api.get("/alunos/" + aluno + "/avaliacoes-fisicas", treinador, 200).get(0);
        String dela = avaliacao.get("id").asString();

        api.put("/avaliacoes-fisicas/" + dela, treinador, Map.of("data", hoje.toString(), "medidas", Map.of(),
                "observacao", "Fictícia", "versao", avaliacao.get("versao").asLong()), 200);

        String nova = subirFoto("/avaliacoes-fisicas/" + dela + "/fotos", treinador, "COSTAS", Color.BLUE, 200);
        api.delete("/alunos/" + aluno + "/avaliacao-fotos/" + nova, treinador, 204);
        assertThat(auditorias("AVALIACAO_FOTO_ADICIONADA")).isEqualTo(1);
        assertThat(auditorias("AVALIACAO_FOTO_REMOVIDA")).isEqualTo(1);
    }

    @Test
    void questionarioSoSegueComPedidoDeHojeECancelarODispensa() throws Exception {
        JsonNode novo = api.post("/questionarios", treinador,
                Map.of("nome", "Questionário fictício", "origem", "VAZIO", "finalidade", "ANAMNESE"), 200);
        String questionario = novo.get("id").asString();
        JsonNode salvo = api.put("/questionarios/" + questionario, treinador, Map.of("nome", "Questionário fictício",
                "versao", novo.get("versao").asLong(), "conteudo", Map.of("instrucoes", List.of(), "secoes", List.of(Map.of(
                        "uid", "s1", "titulo", "Geral", "perguntas",
                        List.of(Map.of("id", "p1", "tipo", "TEXTO", "rotulo", "Pergunta fictícia", "obrigatoria", false)))))), 200);
        api.post("/questionarios/" + questionario + "/publicar", treinador,
                Map.of("versao", salvo.get("versao").asLong(), "confirmarAvisos", false), 200);
        String rota = "/alunos/" + aluno + "/coletas-de-avaliacao";
        assertThat(api.post(rota, treinador, Map.of("medidas", List.of("cintura"), "questionarioId", questionario,
                "disponivelEm", hoje.plusDays(7).toString()), 422).toString()).contains("questionarioId");
        assertThat(contar("select count(*) from anamnese where aluno_id = ?")).isZero();

        JsonNode pedido = api.post(rota, treinador, Map.of("medidas", List.of("cintura"), "questionarioId", questionario), 200);
        api.post("/coletas-de-avaliacao/" + pedido.get("id").asString() + "/cancelar", treinador,
                Map.of("versao", pedido.get("versao").asLong()), 200);
        assertThat(jdbc.queryForObject("select situacao from anamnese where aluno_id = ?", String.class, aluno)).isEqualTo("DISPENSADA");
    }

    @Test
    void quemVeSoOsPropriosAlunosNaoMudaOsBlocosDaConsultoria() throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Travado fictício", "soAlunosProprios", true,
                "permissoes", List.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_SENSIVEL_ALTERAR")), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        JsonNode travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        api.get("/avaliacao-configuracao", travado, 200);
        assertThat(api.put("/avaliacao-configuracao", travado, Map.of("medidas", List.of("cintura")), 403)
                .get("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
    }

    @Test
    void conviteExternoConfirmaIdentidadeNaoExpoeHistoricoEUsaUmaVez() throws Exception {
        api.post("/alunos/" + aluno + "/avaliacoes-fisicas", treinador,
                Map.of("data", hoje.minusDays(30).toString(), "medidas", Map.of("cintura", 91.3)), 200);
        String id = pedir(List.of("cintura"), List.of("FRENTE")).get("id").asString();
        String codigo = convite(id);

        JsonNode antes = publico("consultar", Map.of("codigo", codigo), 200);
        assertThat(antes.get("confirmacao").asString()).isEqualTo("DATA_DE_NASCIMENTO");
        assertThat(antes.toString()).doesNotContain("Coleta Fictícia").doesNotContain("91.3");

        publico("abrir", Map.of("codigo", codigo, "confirmacao", "2000-01-01"), 422);
        JsonNode aberto = publico("abrir", Map.of("codigo", codigo, "confirmacao", NASCIMENTO), 200);
        assertThat(aberto.get("primeiroNome").asString()).isEqualTo("Coleta");
        assertThat(aberto.toString()).doesNotContain("Silva").doesNotContain("91.3");

        var foto = MockMvcRequestBuilders.multipart("/publico/coletas-de-avaliacao/fotos")
                .file(new MockMultipartFile("arquivo", "x.jpg", "image/jpeg", FotosDeTeste.jpeg(Color.RED)))
                .file(parte("codigo", codigo)).file(parte("confirmacao", NASCIMENTO)).file(parte("vista", "FRENTE"));
        assertThat(mvc.perform(foto).andReturn().getResponse().getStatus()).isEqualTo(200);

        var envio = Map.of("codigo", codigo, "confirmacao", NASCIMENTO, "data", hoje.toString(), "medidas", Map.of("cintura", 90));
        publico("enviar", envio, 204);
        publico("enviar", envio, 404);
        publico("consultar", Map.of("codigo", codigo), 404);
        assertThat(api.get("/alunos/" + aluno + "/avaliacoes-fisicas", treinador, 200)).hasSize(1);
    }

    @Test
    void conviteVencidoEsgotadoOuCanceladoNaoAbre() throws Exception {
        String id = pedir(List.of("cintura"), List.of()).get("id").asString();
        String codigo = convite(id);
        jdbc.update("update avaliacao_coleta set codigo_expira_em = now() - interval '1 minute' where id = ?::uuid", id);
        publico("consultar", Map.of("codigo", codigo), 404);

        String outro = convite(id);
        for (int i = 0; i < ColetaPublicaAcoes.TENTATIVAS_MAXIMAS; i++) {
            publico("abrir", Map.of("codigo", outro, "confirmacao", "2000-01-01"), 422);
        }
        publico("abrir", Map.of("codigo", outro, "confirmacao", NASCIMENTO), 404);

        String terceiro = convite(id);
        long versao = api.get("/alunos/" + aluno + "/coletas-de-avaliacao", treinador, 200).get(0).get("versao").asLong();
        api.post("/coletas-de-avaliacao/" + id + "/cancelar", treinador, Map.of("versao", versao), 200);
        publico("consultar", Map.of("codigo", terceiro), 404);
    }

    @Test
    void reavaliacaoProgramadaSoApareceNoDia() throws Exception {
        String id = api.post("/alunos/" + aluno + "/coletas-de-avaliacao", treinador,
                Map.of("medidas", List.of("cintura"), "disponivelEm", hoje.plusDays(30).toString()), 200).get("id").asString();
        JsonNode login = api.convidarEEntrar(treinador, aluno);
        api.get("/aluno/coleta-de-avaliacao", login, 204);
        api.post("/aluno/coleta-de-avaliacao/" + id + "/enviar", login,
                Map.of("data", hoje.toString(), "medidas", Map.of("cintura", 80)), 404);
        assertThat(api.post("/coletas-de-avaliacao/" + id + "/link", treinador, null, 409).get("codigo").asString())
                .isEqualTo("COLETA_PROGRAMADA");
    }

    @Test
    void isolamentoEPermissao() throws Exception {
        String id = pedir(List.of("cintura"), List.of("FRENTE")).get("id").asString();
        JsonNode outro = api.novoTreinador();
        api.get("/alunos/" + aluno + "/coletas-de-avaliacao", outro, 404);
        api.post("/alunos/" + aluno + "/coletas-de-avaliacao", outro, Map.of("medidas", List.of("cintura")), 404);
        api.post("/coletas-de-avaliacao/" + id + "/link", outro, null, 404);
        api.post("/coletas-de-avaliacao/" + id + "/cancelar", outro, Map.of("versao", 0), 404);

        UUID colega = api.criarAluno(treinador, "Colega Fictício");
        JsonNode loginDoColega = api.convidarEEntrar(treinador, colega);
        api.get("/aluno/coleta-de-avaliacao", loginDoColega, 204);
        api.post("/aluno/coleta-de-avaliacao/" + id + "/enviar", loginDoColega,
                Map.of("data", hoje.toString(), "medidas", Map.of("cintura", 80)), 404);
        api.get("/alunos/" + aluno + "/coletas-de-avaliacao", loginDoColega, 403);

        UUID usuario = UUID.fromString(treinador.path("usuario").path("id").asString());
        jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                + " and p.nome='Assistente'", usuario);
        try {
            api.get("/alunos/" + aluno + "/coletas-de-avaliacao", treinador, 403);
            api.post("/coletas-de-avaliacao/" + id + "/link", treinador, null, 403);
        } finally {
            jdbc.update("update usuario u set perfil_id=p.id from perfil p where u.id=? and p.consultoria_id=u.consultoria_id"
                    + " and p.nome='Administrador'", usuario);
        }
    }

    @Test
    void exportacaoLevaAsColetasEAnonimizarApagaTudo() throws Exception {
        String avaliacao = api.post("/alunos/" + aluno + "/avaliacoes-fisicas", treinador,
                Map.of("data", hoje.toString(), "medidas", Map.of("cintura", 80)), 200).get("id").asString();
        subirFoto("/avaliacoes-fisicas/" + avaliacao + "/fotos", treinador, "FRENTE", Color.RED, 200);
        pedir(List.of("cintura"), List.of("FRENTE"));
        convite(api.get("/alunos/" + aluno + "/coletas-de-avaliacao", treinador, 200).get(0).get("id").asString());

        JsonNode dados = api.get("/alunos/" + aluno + "/exportacao", treinador, 200);
        assertThat(dados.get("coletasDeAvaliacao").get("itens")).hasSize(1);
        assertThat(dados.get("coletasDeAvaliacao").toString()).doesNotContain("codigo");

        api.patch("/alunos/" + aluno + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", treinador, Map.of("nomeConfirmado", NOME), 200);
        assertThat(contar("select count(*) from avaliacao_fisica where aluno_id = ?")).isZero();
        assertThat(contar("select count(*) from avaliacao_coleta where aluno_id = ?")).isZero();
        assertThat(contar("select count(*) from avaliacao_foto where aluno_id = ?")).isZero();
    }
}
