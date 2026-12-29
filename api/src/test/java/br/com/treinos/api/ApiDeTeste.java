package br.com.treinos.api;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.termos.Termos;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Atalhos dos testes HTTP. Dados sempre fictícios. Requisições como cliente nativo (Bearer, sem cookie). */
public final class ApiDeTeste {

    public static final String SENHA = "senha-de-teste-123";
    private static final Pattern CODIGO_DO_CADASTRO = Pattern.compile("/cadastro-confirmar#codigo=([A-Za-z0-9_-]+)");
    private static final Pattern CODIGO_DE_SEIS_DIGITOS = Pattern.compile("Seu código: (\\d{6})");
    private static final String ASSUNTO_DO_CODIGO_DO_CONVITE = "Código para entrar na equipe";
    private static final String CAMINHO_DO_CONVITE_DE_EQUIPE = "/usuarios/convites";
    private static final String CAMINHO_DO_ACEITE_DE_EQUIPE = "/publico/convites-equipe/aceitar";
    /** Código do convite de equipe → e-mail convidado, e → o código de 6 dígitos já pedido (a suíte compartilha). */
    private static final Map<String, String> EMAIL_DO_CONVITE_DE_EQUIPE = new java.util.concurrent.ConcurrentHashMap<>();
    private static final Map<String, String> CODIGO_DO_EMAIL_DO_CONVITE = new java.util.concurrent.ConcurrentHashMap<>();

    private final MockMvc mvc;
    private final JsonMapper json;
    private final boolean bibliotecaAutomatica;

    public ApiDeTeste(MockMvc mvc, JsonMapper json) {
        this(mvc, json, true);
    }

    private ApiDeTeste(MockMvc mvc, JsonMapper json, boolean bibliotecaAutomatica) {
        this.mvc = mvc;
        this.json = json;
        this.bibliotecaAutomatica = bibliotecaAutomatica;
    }

    /**
     * Como este, mas sem criar na biblioteca o exercício principal que o plano enviado cita: para os testes que
     * precisam de um {@code exercicioId} que a consultoria não tem (a publicação o recusa).
     */
    public ApiDeTeste semBibliotecaAutomatica() {
        return new ApiDeTeste(mvc, json, false);
    }

    /** Corpo do POST /aluno/ciclo/ativar: aceite do texto atual, Ciclo natural desde hoje e o nível escolhido. */
    public static java.util.Map<String, Object> ligarOCiclo(String compartilhamento) {
        return java.util.Map.of("consentimentoVersao", br.com.treinos.api.ciclo.CicloMenstrual.VERSAO_CONSENTIMENTO,
                "compartilhamento", compartilhamento, "momento", java.util.Map.of("id", java.util.UUID.randomUUID(), "tipo", "CICLO_NATURAL",
                        "inicio", java.time.LocalDate.now(br.com.treinos.api.web.Fuso.BRASILIA).toString()));
    }

    public static String emailUnico(String prefixo) {
        return prefixo + "-" + UUID.randomUUID() + "@teste.local";
    }

    /**
     * Cadastra um treinador novo (consultoria nova) como cliente nativo e devolve a resposta de login: pedido pela API, código
     * lido do e-mail capturado ({@link EmailDeTeste}) e confirmação com a {@link #SENHA}, o fluxo de verdade. O e-mail de
     * confirmação é consumido (sai do {@link EmailDeTeste}): quem conta as mensagens do treinador vê a caixa como antes.
     */
    public JsonNode cadastrarTreinador(String email) throws Exception {
        int antes = mensagensDeCadastro(email).size();
        String pedido = json.writeValueAsString(pedidoDeCadastro("Consultoria " + email, "Treinador Teste", email));
        mvc.perform(MockMvcRequestBuilders.post("/auth/cadastro-treinador")
                        .header("X-Treinos-Cliente", "nativo")
                        .contentType(MediaType.APPLICATION_JSON).content(pedido))
                .andExpect(status().isAccepted());
        EnviadorDeEmail.Mensagem mensagem = aguardarMensagemDeCadastro(email, antes);
        EmailDeTeste.ENVIADAS.remove(mensagem);
        String confirmacao = json.writeValueAsString(new ConfirmacaoDeCadastro(codigoDoCadastro(mensagem), SENHA, true, Termos.VERSAO));
        MvcResult r = mvc.perform(MockMvcRequestBuilders.post("/auth/cadastro-treinador/confirmar")
                        .header("X-Treinos-Cliente", "nativo")
                        .contentType(MediaType.APPLICATION_JSON).content(confirmacao))
                .andExpect(status().isOk())
                .andReturn();
        return ler(r);
    }

    /** Mensagens de confirmação de cadastro já capturadas para o destinatário, na ordem de envio. */
    public static List<EnviadorDeEmail.Mensagem> mensagensDeCadastro(String email) {
        return EmailDeTeste.para(email).stream().filter(m -> CODIGO_DO_CADASTRO.matcher(m.texto()).find()).toList();
    }

    /**
     * Espera o e-mail de confirmação de cadastro que chega depois de {@code antes} mensagens (o envio sai em thread virtual
     * depois do commit) e devolve o mais recente.
     */
    public static EnviadorDeEmail.Mensagem aguardarMensagemDeCadastro(String email, int antes) {
        await("e-mail de confirmação do cadastro (o e-mail já tem conta ou convite, um limite barrou, EmailDeTeste.FALHAR "
                + "ligado ou o cadastro está sem e-mail de verdade?)")
                .pollDelay(Duration.ZERO).pollInterval(Duration.ofMillis(10)).atMost(Duration.ofSeconds(15))
                .until(() -> mensagensDeCadastro(email).size() > antes);
        return mensagensDeCadastro(email).getLast();
    }

    /** O código do link {@code …/cadastro-confirmar#codigo=…} (no fragmento) da mensagem. */
    public static String codigoDoCadastro(EnviadorDeEmail.Mensagem mensagem) {
        Matcher m = CODIGO_DO_CADASTRO.matcher(mensagem.texto());
        if (!m.find()) {
            throw new IllegalStateException("A mensagem não traz o link de confirmação do cadastro.");
        }
        return m.group(1);
    }

    public JsonNode novoTreinador() throws Exception {
        return cadastrarTreinador(emailUnico("treinador"));
    }

    // ---- HTTP genérico ----

    public JsonNode get(String caminho, JsonNode login, int esperado) throws Exception {
        return executar(MockMvcRequestBuilders.get(caminho), login, null,
                esperado);
    }

    public JsonNode post(String caminho, JsonNode login, Object corpo, int esperado) throws Exception {
        if (CAMINHO_DO_CONVITE_DE_EQUIPE.equals(caminho) && esperado == 200) {
            JsonNode resposta = executar(MockMvcRequestBuilders.post(caminho), login, corpo, 200);
            EMAIL_DO_CONVITE_DE_EQUIPE.put(resposta.path("codigo").asString(), json.valueToTree(corpo).path("email").asString());
            return resposta;
        }
        if (CAMINHO_DO_ACEITE_DE_EQUIPE.equals(caminho)) {
            corpo = comCodigoDoEmail(corpo);
        }
        return executar(MockMvcRequestBuilders.post(caminho), login, corpo,
                esperado);
    }

    /**
     * O aceite do convite de equipe pede o código de 6 dígitos enviado ao e-mail convidado. Para os testes que convidam pelo
     * {@link #post} e aceitam, o corpo sem {@code codigoEmail} ganha aqui o código: pedido pela rota pública e lido do e-mail capturado
     * ({@link EmailDeTeste}), como o membro faria; guardado por convite, para um segundo aceite (senha recusada antes) não esbarrar no
     * intervalo do reenvio. Convite desconhecido (o do sistema) ou que já não aceita código passa como veio. O contrato de verdade é
     * testado com o MockMvc direto ({@code ConviteDeEquipeComCodigoNoEmailIntegrationTest}).
     */
    private Object comCodigoDoEmail(Object corpo) throws Exception {
        JsonNode lido = json.valueToTree(corpo);
        String codigo = lido.path("codigo").asString();
        String email = EMAIL_DO_CONVITE_DE_EQUIPE.get(codigo);
        if (lido.has("codigoEmail") || email == null) {
            return corpo;
        }
        String seis = CODIGO_DO_EMAIL_DO_CONVITE.get(codigo);
        if (seis == null) {
            int antes = mensagensDeCodigoDoConviteDeEquipe(email).size();
            int status = mvc.perform(MockMvcRequestBuilders.post("/publico/convites-equipe/enviar-codigo").header("X-Treinos-Cliente", "nativo")
                    .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("codigo", codigo))))
                    .andReturn().getResponse().getStatus();
            if (status != 202) {
                return corpo;
            }
            await("e-mail com o código do aceite do convite de equipe").pollDelay(Duration.ZERO).pollInterval(Duration.ofMillis(10))
                    .atMost(Duration.ofSeconds(15)).until(() -> mensagensDeCodigoDoConviteDeEquipe(email).size() > antes);
            seis = codigoDeSeisDigitos(mensagensDeCodigoDoConviteDeEquipe(email).getLast());
            CODIGO_DO_EMAIL_DO_CONVITE.put(codigo, seis);
        }
        return ((tools.jackson.databind.node.ObjectNode) lido).put("codigoEmail", seis);
    }

    /** Mensagens com o código de 6 dígitos do aceite do convite de equipe já capturadas para o destinatário, na ordem de envio. */
    public static List<EnviadorDeEmail.Mensagem> mensagensDeCodigoDoConviteDeEquipe(String email) {
        return EmailDeTeste.para(email).stream().filter(m -> m.assunto().startsWith(ASSUNTO_DO_CODIGO_DO_CONVITE)).toList();
    }

    /** Os 6 dígitos de "Seu código: …" da mensagem. */
    public static String codigoDeSeisDigitos(EnviadorDeEmail.Mensagem mensagem) {
        Matcher m = CODIGO_DE_SEIS_DIGITOS.matcher(mensagem.texto());
        if (!m.find()) {
            throw new IllegalStateException("A mensagem não traz o código de 6 dígitos.");
        }
        return m.group(1);
    }

    public JsonNode put(String caminho, JsonNode login, Object corpo, int esperado) throws Exception {
        return executar(MockMvcRequestBuilders.put(caminho), login, corpo,
                esperado);
    }

    public JsonNode patch(String caminho, JsonNode login, Object corpo, int esperado) throws Exception {
        return executar(MockMvcRequestBuilders.patch(caminho), login, corpo,
                esperado);
    }

    public JsonNode delete(String caminho, JsonNode login, int esperado) throws Exception {
        return executar(MockMvcRequestBuilders.delete(caminho), login, null, esperado);
    }

    /** DELETE com corpo (o token de push vai no corpo, nunca no caminho). */
    public JsonNode delete(String caminho, JsonNode login, Object corpo, int esperado) throws Exception {
        return executar(MockMvcRequestBuilders.delete(caminho), login, corpo, esperado);
    }

    private JsonNode executar(MockHttpServletRequestBuilder req, JsonNode login, Object corpo, int esperado)
            throws Exception {
        req.header("X-Treinos-Cliente", "nativo");
        if (login != null) {
            req.header(HttpHeaders.AUTHORIZATION, bearer(login));
        }
        if (corpo != null) {
            String texto = json.writeValueAsString(corpo);
            if (bibliotecaAutomatica && login != null && texto.contains("\"sessoes\"")) {
                garantirNaBiblioteca(login, json.readTree(texto));
            }
            req.contentType(MediaType.APPLICATION_JSON).content(texto);
        }
        MvcResult r = mvc.perform(req).andExpect(status().is(esperado)).andReturn();
        String texto = r.getResponse().getContentAsString(StandardCharsets.UTF_8);
        return texto.isBlank() ? json.nullNode() : json.readTree(texto);
    }

    // ---- Biblioteca de exercícios ----

    /**
     * A publicação confere o {@code exercicioId} do exercício principal contra a biblioteca da consultoria. Os testes
     * montam o treino antes de existir consultoria ({@link #treino()}, ids sorteados): ao enviar um corpo que traz
     * {@code sessoes[].exercicios[].exercicioId}, cada id vira um exercício da biblioteca da consultoria do login, com
     * esse mesmo id (o que o teste lê depois continua valendo). Só o principal: as alternativas o teste cria.
     */
    // shortcut: mascara id principal inexistente (todo teste publica); o teste de id inválido usa semBibliotecaAutomatica(), troque se os testes passarem a criar o exercício antes.
    private void garantirNaBiblioteca(JsonNode login, JsonNode corpo) {
        if (corpo.isArray()) {
            corpo.forEach(filho -> garantirNaBiblioteca(login, filho));
            return;
        }
        if (!corpo.isObject()) {
            return;
        }
        for (JsonNode sessao : corpo.path("sessoes")) {
            for (JsonNode exercicio : sessao.path("exercicios")) {
                String id = exercicio.path("exercicioId").asString(null);
                if (id != null) {
                    String nome = exercicio.path("nome").asString("Exercício de teste").strip();
                    String unico = (nome.length() > 80 ? nome.substring(0, 80) : nome) + " (" + id + ")";
                    BANCO.get().update("insert into exercicio (id, consultoria_id, nome, grupo_muscular) "
                            + "select ?::uuid, consultoria_id, ?, null from usuario where id = ?::uuid "
                            + "on conflict (id) do nothing", id, unico, login.path("usuario").path("id").asString());
                }
            }
        }
        corpo.forEach(filho -> garantirNaBiblioteca(login, filho));
    }

    /** Conexão própria ao Postgres da suíte (insere com o id escolhido, que a API não aceita no corpo). */
    private static final java.util.function.Supplier<JdbcTemplate> BANCO = new java.util.function.Supplier<>() {
        private JdbcTemplate jdbc;

        @Override
        public synchronized JdbcTemplate get() {
            if (jdbc == null) {
                jdbc = new JdbcTemplate(new DriverManagerDataSource(AbstractIntegrationTest.POSTGRES.getJdbcUrl(),
                        AbstractIntegrationTest.POSTGRES.getUsername(), AbstractIntegrationTest.POSTGRES.getPassword()));
            }
            return jdbc;
        }
    };

    /** Cria um exercício na biblioteca da consultoria do treinador (pela API) e devolve o id. */
    public UUID criarExercicio(JsonNode treinador, String nome) throws Exception {
        JsonNode e = post("/exercicios", treinador, Map.of("nome", nome, "modalidade", "MAQUINA"), 200);
        return UUID.fromString(e.get("id").asString());
    }

    // ---- Alunos e convite ----

    public UUID criarAluno(JsonNode treinador, String nome) throws Exception {
        JsonNode aluno = post("/alunos", treinador, Map.of("nome", nome), 200);
        return UUID.fromString(aluno.get("id").asString());
    }

    /** Gera o convite e aceita como o aluno; devolve o login do aluno (cliente nativo). */
    public JsonNode convidarEEntrar(JsonNode treinador, UUID alunoId) throws Exception {
        String codigo = post("/alunos/" + alunoId + "/convite", treinador, null, 200).get("codigo").asString();
        return post("/publico/convites/aceitar", null,
                Map.of("codigo", codigo, "email", emailUnico("aluno"), "senha", SENHA), 200);
    }

    /** Aceita a versão vigente do aviso: sem o aceite o aluno não entra no ranking. */
    public void aceitarTermos(JsonNode... logins) throws Exception {
        for (JsonNode login : logins) {
            post("/termos/aceite", login, Map.of("versao", Termos.VERSAO), 200);
        }
    }

    // ---- Planos ----

    /** Treino válido com uids conhecidos: uma sessão de treino (segunda) e um descanso (domingo). */
    public record TreinoDeTeste(ConteudoTreino conteudo, UUID sessaoUid, UUID exercicioUid, UUID exercicioId,
                                UUID fsUid, UUID wsUid, UUID backOffUid) {
    }

    public static TreinoDeTeste treino() {
        UUID sessao = UUID.randomUUID();
        UUID exercicio = UUID.randomUUID();
        UUID exercicioId = UUID.randomUUID();
        UUID fs = UUID.randomUUID();
        UUID ws = UUID.randomUUID();
        UUID backOff = UUID.randomUUID();
        List<Serie> series = List.of(
                Serie.de(fs, "FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 50, null)),
                Serie.de(ws, "WORKING", 3, 6, Carga.de("CARGA_TRABALHO")),
                Serie.de(backOff, "BACK_OFF", 6, 8, Carga.percentual("PERCENTUAL_WS", 85, null)));
        ExercicioPlano ex = new ExercicioPlano(exercicio, exercicioId, "Remada baixa na polia", "MAQUINA",
                "https://www.youtube.com/watch?v=exemplo", null, true, "kg", series);
        ConteudoTreino c = new ConteudoTreino("Objetivo fictício", null, List.of(
                new Sessao(sessao, "Segunda - Costas", 1, "TREINO", null, null, null, List.of(ex)),
                new Sessao(UUID.randomUUID(), "Domingo - Off", 7, "DESCANSO", null, null, null, List.of())));
        return new TreinoDeTeste(c, sessao, exercicio, exercicioId, fs, ws, backOff);
    }

    /**
     * Como {@link #marcarSerie(JsonNode, String, TreinoDeTeste, java.time.LocalDate)}, para quem só tem o uid da sessão: lê o
     * primeiro exercício no painel do aluno e marca a primeira série que não é aquecimento nem feeder (essas não concluem o
     * treino); na sessão só de guia, a primeira.
     */
    public void marcarSerie(JsonNode loginDoAluno, String versaoId, String sessaoUid, java.time.LocalDate data) throws Exception {
        JsonNode conteudo = get("/aluno/painel", loginDoAluno, 200).path("treino").path("conteudo");
        List<JsonNode> sessoes = new java.util.ArrayList<>();
        conteudo.path("sessoes").forEach(sessoes::add);
        conteudo.path("semanas").forEach(semana -> semana.path("sessoes").forEach(sessoes::add));
        for (JsonNode sessao : sessoes) {
            if (sessaoUid.equals(sessao.path("uid").asString())) {
                JsonNode exercicio = sessao.path("exercicios").get(0);
                JsonNode serie = exercicio.path("series").valueStream()
                        .filter(x -> !List.of("WARM_UP", "FEEDER").contains(x.path("tipo").asString("")))
                        .findFirst().orElse(exercicio.path("series").get(0));
                marcarSerie(loginDoAluno, versaoId, UUID.fromString(sessaoUid), UUID.fromString(exercicio.path("uid").asString()),
                        UUID.fromString(serie.path("uid").asString()), data);
                return;
            }
        }
        throw new AssertionError("Sessão não está no treino publicado do aluno.");
    }

    /**
     * Marca uma série (a de trabalho de {@link #treino()}, sem carga) da sessão no dia, como o app envia antes de concluir: a API só
     * aceita concluir o treino com pelo menos uma série marcada. Uma chamada por dia basta.
     */
    public void marcarSerie(JsonNode loginDoAluno, String versaoId, TreinoDeTeste treino, java.time.LocalDate data) throws Exception {
        marcarSerie(loginDoAluno, versaoId, treino.sessaoUid(), treino.exercicioUid(), treino.wsUid(), data);
    }

    private void marcarSerie(JsonNode loginDoAluno, String versaoId, UUID sessaoUid, UUID exercicioUid, UUID serieUid,
                             java.time.LocalDate data) throws Exception {
        Map<String, Object> serie = new LinkedHashMap<>();
        serie.put("id", UUID.randomUUID().toString());
        serie.put("planoVersaoId", versaoId);
        serie.put("sessaoUid", sessaoUid.toString());
        serie.put("exercicioUid", exercicioUid.toString());
        serie.put("serieUid", serieUid.toString());
        serie.put("data", data.toString());
        // Sem carga nem repetições: não cria recorde, volume nem progresso que outros testes não esperam.
        serie.put("concluida", true);
        serie.put("alteradoNoAparelhoEm", java.time.Instant.now().toString());
        JsonNode resposta = post("/aluno/execucoes/lote", loginDoAluno, Map.of("registros", List.of(serie)), 200);
        if (!"ACEITO".equals(resposta.get("resultados").get(0).get("situacao").asString())) {
            throw new AssertionError("Série de teste não aceita: " + resposta.get("resultados").get(0));
        }
    }

    /** Mobilidade válida com uids conhecidos: uma seção com dois itens. */
    public record MobilidadeDeTeste(Map<String, Object> conteudo, UUID secaoUid, UUID itemUid, UUID outroItemUid) {
    }

    public static MobilidadeDeTeste mobilidade() {
        UUID secao = UUID.randomUUID();
        UUID item = UUID.randomUUID();
        UUID outro = UUID.randomUUID();
        Map<String, Object> primeiro = Map.of("uid", item, "nome", "Lunge Stretch", "prescricao", "2 x 20s");
        Map<String, Object> segundo = Map.of("uid", outro, "nome", "Gato e vaca", "prescricao", "10 repetições");
        Map<String, Object> conteudo = Map.of("orientacoes", "Todos os dias.",
                "secoes", List.of(Map.of("uid", secao, "titulo", "Alongamentos", "itens", List.of(primeiro, segundo))));
        return new MobilidadeDeTeste(conteudo, secao, item, outro);
    }

    /** Cria o plano de mobilidade, salva o conteúdo no rascunho e publica. Devolve o detalhe publicado. */
    public JsonNode publicarMobilidade(JsonNode treinador, UUID alunoId, Map<String, Object> conteudo) throws Exception {
        JsonNode plano = post("/alunos/" + alunoId + "/planos-mobilidade", treinador, Map.of("titulo", "Mobilidade de teste"), 200);
        String id = plano.get("plano").get("id").asString();
        JsonNode salvo = put("/planos-mobilidade/" + id + "/rascunho", treinador,
                rascunho("Mobilidade de teste", conteudo, plano.get("plano").get("versao").asLong()), 200);
        return post("/planos-mobilidade/" + id + "/publicar", treinador,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);
    }

    /** Cria o plano, salva o conteúdo no rascunho e publica. Devolve o detalhe publicado. */
    /**
     * Publica um treino e o recua {@code dias} dias no banco ("Sem registro": quem nunca registrou conta os dias desde o primeiro
     * treino publicado, 14/12). A versão é imutável na JPA; o recuo é só um {@code update} de teste.
     */
    public void publicarTreinoHa(JsonNode treinador, UUID alunoId, int dias, org.springframework.jdbc.core.JdbcTemplate jdbc) throws Exception {
        publicarTreino(treinador, alunoId, treino().conteudo());
        jdbc.update("update plano_treino_versao set publicado_em = publicado_em - make_interval(days => ?) "
                + "where plano_id in (select id from plano_treino where aluno_id = ?)", dias, alunoId);
    }

    public JsonNode publicarTreino(JsonNode treinador, UUID alunoId, ConteudoTreino conteudo) throws Exception {
        JsonNode plano = post("/alunos/" + alunoId + "/planos-treino", treinador, Map.of("titulo", "Plano de teste"), 200);
        String id = plano.get("plano").get("id").asString();
        JsonNode salvo = put("/planos-treino/" + id + "/rascunho", treinador,
                rascunho("Plano de teste", conteudo, plano.get("plano").get("versao").asLong()), 200);
        return post("/planos-treino/" + id + "/publicar", treinador,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);
    }

    public static Map<String, Object> rascunho(String titulo, Object conteudo, long versao) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("titulo", titulo);
        corpo.put("conteudo", conteudo);
        corpo.put("versao", versao);
        return corpo;
    }

    // ---- Utilidades ----

    public JsonNode ler(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    public String corpoLogin(String email, String senha) {
        return json.writeValueAsString(new Login(email, senha));
    }

    public String paraJson(Object valor) {
        return json.writeValueAsString(valor);
    }

    public static String bearer(JsonNode login) {
        return "Bearer " + login.get("accessToken").asString();
    }

    /**
     * Corpo válido de {@code POST /auth/cadastro-treinador} com os dados de cobrança fictícios (pessoa física, nome de cobrança igual
     * ao nome, sem o complemento, o único opcional). Mapa mutável: o teste troca ou tira um campo para conferir a validação.
     */
    public static Map<String, Object> pedidoDeCadastro(String nomeConsultoria, String nome, String email) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nomeConsultoria", nomeConsultoria);
        corpo.put("nome", nome);
        corpo.put("email", email);
        corpo.put("whatsapp", "(45) 99999-8888");
        corpo.put("tipoPessoa", "PF");
        corpo.put("documento", Documentos.cpf());
        corpo.put("nomeCobranca", nome);
        corpo.put("cep", "85800-000");
        corpo.put("logradouro", "Rua Fictícia");
        corpo.put("numero", "100");
        corpo.put("bairro", "Centro");
        corpo.put("cidade", "Cascavel");
        corpo.put("uf", "PR");
        return corpo;
    }

    private record ConfirmacaoDeCadastro(String codigo, String senha, boolean aceitouTermos, String versaoTermos) {
    }

    private record Login(String email, String senha) {
    }
}
