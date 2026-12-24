package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.automacoes.RotinaDeAutomacoes;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Ferramentas de leitura dos módulos (docs/planos/over-sabe-o-sistema-23-12.md): para cada uma, o caminho feliz, sem permissão,
 * outra consultoria ou fora de "só os próprios alunos" e nada de contato ou texto livre no resultado. Provedor simulado.
 */
@AutoConfigureMockMvc
class AgenteModulosIntegrationTest extends AbstractIntegrationTest {

    private static final String TELEFONE = "11987654321";
    private static final String SEGREDO = "Texto reservado fictício";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RotinaDeAutomacoes rotina;

    private ApiDeTeste api;
    private JsonNode admin;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    // ---- apoio ----

    /** O que o provedor recebeu: se a ferramenta foi oferecida e o resultado dela. */
    private record Uso(boolean ofertada, boolean erro, String texto, JsonNode dados, String conversa) {
    }

    private Uso usar(JsonNode login, String ferramenta, Object... entrada) throws Exception {
        Map<String, Object> pedido = new LinkedHashMap<>();
        for (int i = 0; i < entrada.length; i += 2) pedido.put((String) entrada[i], entrada[i + 1]);
        AtomicReference<String> ofertadas = new AtomicReference<>();
        AtomicReference<JsonNode> resultado = new AtomicReference<>();
        ProvedorDoAgenteDeTeste.ROTEIRO.addLast(p -> {
            ofertadas.set(p.ferramentas().toString());
            return ProvedorDoAgenteDeTeste.ferramenta("t1", ferramenta, json.writeValueAsString(pedido));
        });
        ProvedorDoAgenteDeTeste.ROTEIRO.addLast(p -> {
            resultado.set(p.mensagens().get(p.mensagens().size() - 1).path("content").get(0));
            return ProvedorDoAgenteDeTeste.texto("Feito.");
        });
        // a consulta de um aluno só existe na conversa dele; quem não a pode abrir tenta pela geral
        Object aluno = login.equals(admin) ? pedido.get("alunoId") : null;
        String conversa = api.post("/agente/conversas", login, aluno == null ? Map.of() : Map.of("alunoId", aluno), 200)
                .path("id").asString();
        api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", "Consulta fictícia"), 200);
        String texto = resultado.get().path("content").asString();
        return new Uso(ofertadas.get().contains("\"" + ferramenta + "\""), resultado.get().path("is_error").asBoolean(), texto,
                json.readTree(texto.replace("<dados_do_sistema>", "").replace("</dados_do_sistema>", "")), conversa);
    }

    private Uso feliz(JsonNode login, String ferramenta, Object... entrada) throws Exception {
        Uso uso = usar(login, ferramenta, entrada);
        assertThat(uso.ofertada()).isTrue();
        assertThat(uso.erro()).as(uso.texto()).isFalse();
        assertThat(uso.texto()).doesNotContain(TELEFONE).doesNotContain("@").doesNotContain(SEGREDO);
        return uso;
    }

    private void semPermissao(String ferramenta, Object... entrada) throws Exception {
        Uso uso = usar(membro(false, "BIBLIOTECA_LER"), ferramenta, entrada);
        assertThat(uso.ofertada()).isFalse();
        assertThat(uso.erro()).isTrue();
        assertThat(uso.texto()).contains("não está disponível");
    }

    private JsonNode membro(boolean soProprios, String... permissoes) throws Exception {
        List<String> lista = new ArrayList<>(List.of(permissoes));
        lista.add("AGENTE_USAR");
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil fictício " + UUID.randomUUID(), "permissoes", Set.copyOf(lista),
                "soAlunosProprios", soProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private record Aluno(UUID id, JsonNode login) {
    }

    /** Aluno do administrador, com telefone e acesso ao app. */
    private Aluno aluno(String nome) throws Exception {
        UUID id = UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome, "telefone", TELEFONE,
                "responsavelId", usuarioId(admin)), 200).path("id").asString());
        return new Aluno(id, api.convidarEEntrar(admin, id));
    }

    private static String usuarioId(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private String versaoPublicada(Aluno a, ApiDeTeste.TreinoDeTeste treino) throws Exception {
        api.publicarTreino(admin, a.id(), treino.conteudo());
        return api.get("/aluno/painel", a.login(), 200).path("treino").path("versaoId").asString();
    }

    private boolean citado(UUID alunoId) {
        return jdbc.queryForObject("select count(*) from agente_mensagem where jsonb_exists(alunos_citados, ?)", Integer.class,
                alunoId.toString()) > 0;
    }

    // ---- ferramentas ----

    @Test
    void gamificacaoDoAluno() throws Exception {
        Aluno ana = aluno("Ana Fictícia Gama");

        Uso r = feliz(admin, "ver_gamificacao_aluno", "alunoId", ana.id().toString());
        assertThat(r.dados().path("patente").asString()).startsWith("Ferro");
        assertThat(r.dados().path("xp").asInt()).isZero();

        semPermissao("ver_gamificacao_aluno", "alunoId", ana.id().toString());
        // fora da carteira não abre a conversa do aluno, e pela geral nada vem
        JsonNode travado = membro(true, "ALUNO_LER");
        api.post("/agente/conversas", travado, Map.of("alunoId", ana.id()), 404);
        Uso alheio = usar(travado, "ver_gamificacao_aluno", "alunoId", ana.id().toString());
        assertThat(alheio.erro()).isTrue();
        assertThat(alheio.texto()).contains("Só consulto o aluno desta conversa").doesNotContain("patente");
        assertThat(usar(api.novoTreinador(), "ver_gamificacao_aluno", "alunoId", ana.id().toString()).erro()).isTrue();

        api.put("/consultoria/gamificacao", admin, Map.of("gamificacaoAtiva", false, "rankingAtivo", false), 200);
        assertThat(feliz(admin, "ver_gamificacao_aluno", "alunoId", ana.id().toString()).dados().has("patente")).isFalse();
    }

    @Test
    void desafiosEPlacar() throws Exception {
        Aluno ana = aluno("Ana Alfa Fictícia");
        String id = api.post("/comunidade/desafios", admin, Map.of("titulo", "Desafio fictício", "premio", "Uma camiseta",
                "empate", "Sorteio", "inicio", hoje.minusDays(2).toString(), "fim", hoje.plusDays(5).toString()), 200).path("id").asString();
        api.post("/comunidade/desafios/" + id + "/publicar", admin, Map.of(), 200);
        api.put("/aluno/comunidade/desafios/" + id + "/participacao", ana.login(), Map.of(), 204);

        Uso r = feliz(admin, "ver_desafios");
        JsonNode desafio = r.dados().path("desafios").get(0);
        assertThat(desafio.path("tipo").asString()).isEqualTo("CONSTANCIA");
        assertThat(desafio.path("titulo").asString()).isEqualTo("Desafio fictício");
        assertThat(desafio.path("placar").get(0).path("nome").asString()).isEqualTo("Ana Alfa Fictícia");
        assertThat(citado(ana.id())).isTrue();

        semPermissao("ver_desafios");
        assertThat(feliz(membro(true, "TREINO_LER"), "ver_desafios").texto()).doesNotContain("Alfa");
        assertThat(feliz(api.novoTreinador(), "ver_desafios").dados().path("total").asInt()).isZero();
    }

    @Test
    void campeonatoDeMarcaTrazOTipoESemContagemDeTreinos() throws Exception {
        Aluno ana = aluno("Ana Alfa Fictícia");
        jdbc.update("update aluno set data_nascimento = ?, sexo = 'FEMININO' where id = ?", hoje.minusYears(30), ana.id());
        String id = api.post("/comunidade/desafios", admin, Map.of("tipo", "MARCA", "titulo", "Supino fictício", "premio", "Uma camiseta",
                "descricao", "Barra toca o peito.", "inicio", hoje.minusDays(2).toString(), "fim", hoje.plusDays(5).toString(),
                "exercicioId", api.criarExercicio(admin, "Supino fictício").toString(), "criterio", "CARGA"), 200).path("id").asString();
        api.post("/comunidade/desafios/" + id + "/publicar", admin, Map.of(), 200);
        api.put("/aluno/comunidade/desafios/" + id + "/participacao", ana.login(), Map.of("aceitouRegras", true), 204);
        // o placar só tem quem teve tentativa validada: envia um vídeo de mentira (só a assinatura de MP4) e valida
        byte[] video = new byte[2048];
        System.arraycopy(new byte[]{0, 0, 0, 24, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'}, 0, video, 0, 12);
        UUID tentativa = UUID.randomUUID();
        String caminho = "/aluno/comunidade/desafios/" + id + "/tentativas/" + tentativa;
        JsonNode iniciado = api.put(caminho, ana.login(), Map.of("cargaKg", "60", "repeticoes", 1,
                "video", Map.of("tamanho", video.length, "contentType", "video/mp4", "duracaoSegundos", 20)), 200);
        HttpRequest.Builder envio = HttpRequest.newBuilder(URI.create(iniciado.path("urlPut").asString()))
                .PUT(HttpRequest.BodyPublishers.ofByteArray(video));
        iniciado.path("cabecalhos").properties().forEach(e -> envio.header(e.getKey(), e.getValue().asString()));
        assertThat(HttpClient.newHttpClient().send(envio.build(), HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(200);
        api.post(caminho + "/confirmar", ana.login(), null, 200);
        api.post("/comunidade/desafios/tentativas/" + tentativa + "/validar", admin, Map.of(), 200);

        JsonNode desafio = feliz(admin, "ver_desafios").dados().path("desafios").get(0);

        assertThat(desafio.path("tipo").asString()).isEqualTo("MARCA");
        assertThat(desafio.path("placar").get(0).path("nome").asString()).isEqualTo("Ana Alfa Fictícia");
        assertThat(desafio.path("placar").get(0).has("treinos")).isFalse();
    }

    private boolean oculta(JsonNode login, String conversa) throws Exception {
        return api.get("/agente/conversas/" + conversa, login, 200).toString().contains("\"oculta\":true");
    }

    @Test
    void historicoGeralSoSomePorQuemSaiuDeVerdadeEDesafioNaoExigeCarteiraDeQuemJaNaoAlcancava() throws Exception {
        Aluno ana = aluno("Ana Alfa Fictícia");
        String id = api.post("/comunidade/desafios", admin, Map.of("titulo", "Desafio fictício", "premio", "Uma camiseta",
                "empate", "Sorteio", "inicio", hoje.minusDays(2).toString(), "fim", hoje.plusDays(5).toString()), 200).path("id").asString();
        api.post("/comunidade/desafios/" + id + "/publicar", admin, Map.of(), 200);
        api.put("/aluno/comunidade/desafios/" + id + "/participacao", ana.login(), Map.of(), 204);

        // quem só vê os próprios alunos não alcança a Ana: o placar já saiu abreviado, e o histórico dele continua (e é reenviado)
        JsonNode restrito = membro(true, "TREINO_LER");
        String doRestrito = feliz(restrito, "ver_desafios").conversa();
        assertThat(oculta(restrito, doRestrito)).isFalse();
        api.post("/agente/conversas/" + doRestrito + "/mensagens", restrito, Map.of("texto", "E agora?"), 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Feito.");
        assertThat(oculta(restrito, doRestrito)).isFalse();

        // quem a alcançava ao ler perde o histórico quando ela sai da carteira
        JsonNode responsavel = membro(true, "TREINO_LER");
        jdbc.update("update aluno set responsavel_id = ?::uuid where id = ?", usuarioId(responsavel), ana.id());
        String daCarteira = feliz(responsavel, "ver_desafios").conversa();
        assertThat(oculta(responsavel, daCarteira)).isFalse();
        jdbc.update("update aluno set responsavel_id = ?::uuid where id = ?", usuarioId(admin), ana.id());
        assertThat(oculta(responsavel, daCarteira)).isTrue();

        String doAdmin = feliz(admin, "ver_desafios").conversa();
        api.patch("/alunos/" + ana.id() + "/situacao", admin, Map.of("ativo", false), 200);
        assertThat(oculta(admin, doAdmin)).isFalse();
        jdbc.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'MANUAL' where id = ?", ana.id());
        assertThat(oculta(admin, doAdmin)).isTrue();
        assertThat(oculta(restrito, doRestrito)).isTrue();
    }

    @Test
    void automacoesNoHistoricoExigemContinuarAdministrador() throws Exception {
        String conversa = feliz(admin, "ver_automacoes_ligadas").conversa();
        assertThat(oculta(admin, conversa)).isFalse();
        // mesma permissão, sem o perfil Administrador
        JsonNode membro = membro(false, "MARCA_ALTERAR");
        jdbc.update("update usuario set perfil_id = (select perfil_id from usuario where id = ?::uuid) where id = ?::uuid",
                usuarioId(membro), usuarioId(admin));
        assertThat(oculta(admin, conversa)).isTrue();
    }

    /** Inscrição pública aberta e uma interessada com retorno vencido; devolve o item da fila (id e versao). */
    private JsonNode interessadaComRetorno(JsonNode login) throws Exception {
        JsonNode config = api.get("/inscricoes/configuracao", login, 200);
        Map<String, Object> abrir = new HashMap<>();
        abrir.put("aberta", true);
        abrir.put("responsavelId", null);
        abrir.put("texto", null);
        abrir.put("versao", config.path("versao").isNull() ? null : config.path("versao").asLong());
        String codigo = api.put("/inscricoes/configuracao", login, abrir, 200).path("codigo").asString();
        api.post("/publico/inscricoes/" + codigo, null, Map.of("nome", "Interessada Fictícia", "whatsapp", TELEFONE,
                "email", ApiDeTeste.emailUnico("interessada")), 202);
        JsonNode item = api.get("/inscricoes?situacao=TODAS", login, 200).path("itens").get(0);
        api.post("/inscricoes/" + item.path("id").asString() + "/retornos", login, Map.of("descricao", SEGREDO,
                "data", hoje.minusDays(1).toString(), "responsavelId", usuarioId(login)), 200);
        return item;
    }

    @Test
    void anonimizarQuemEraInteressadoApagaAConversaSoDaConsultoriaDele() throws Exception {
        JsonNode item = interessadaComRetorno(admin);
        String inscricao = item.path("id").asString();
        String conversa = feliz(admin, "ver_retornos_de_interessados").conversa();
        assertThat(citado(UUID.fromString(inscricao))).isTrue();

        JsonNode outro = api.novoTreinador();
        interessadaComRetorno(outro);
        String alheia = feliz(outro, "ver_retornos_de_interessados").conversa();
        // isolamento: mesmo com o id gravado na conversa de outra consultoria, a anonimização não a alcança
        jdbc.update("update agente_mensagem set alunos_citados = ?::jsonb where conversa_id = ?::uuid and alunos_citados is not null",
                "[\"" + inscricao + "\"]", alheia);

        String aluno = api.post("/inscricoes/" + inscricao + "/aceitar", admin,
                Map.of("convidar", false, "versao", item.path("versao").asLong(), "semCobranca", true), 200).path("alunoId").asString();
        // na exportação, a conversa que só o citou como interessado entra como metadado; a da outra consultoria, não
        JsonNode exportada = api.get("/alunos/" + aluno + "/exportacao", admin, 200).at("/assistente/itens");
        assertThat(exportada).hasSize(1);
        assertThat(exportada.get(0).path("tipo").asString()).isEqualTo("CONVERSA");
        api.get("/alunos/" + aluno + "/exportacao", outro, 404);
        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + aluno + "/anonimizar", admin, Map.of("nomeConfirmado", "Interessada Fictícia"), 200);

        api.get("/agente/conversas/" + conversa, admin, 404);
        api.get("/agente/conversas/" + alheia, outro, 200);
    }

    @Test
    void retornosDeInteressadosSemContato() throws Exception {
        interessadaComRetorno(admin);

        Uso r = feliz(admin, "ver_retornos_de_interessados");
        assertThat(r.dados().path("atrasados").asInt()).isEqualTo(1);
        assertThat(r.dados().path("retornos").get(0).path("interessado").asString()).isEqualTo("Interessada Fictícia");

        semPermissao("ver_retornos_de_interessados");
        assertThat(feliz(api.novoTreinador(), "ver_retornos_de_interessados").dados().path("pendentes").asInt()).isZero();
    }

    private String regra(String nome) throws Exception {
        return api.post("/automacoes/regras", admin, Map.of("nome", nome, "evento", "SEM_TREINO", "dias", 7, "hora", 9,
                "modo", "REVISAR", "publico", "TODOS", "texto", SEGREDO), 200).path("id").asString();
    }

    @Test
    void automacoesLigadas() throws Exception {
        api.post("/automacoes/regras/" + regra("Regra fictícia ligada") + "/ativar", admin, null, 200);
        regra("Regra fictícia parada");

        Uso r = feliz(admin, "ver_automacoes_ligadas");
        assertThat(r.dados().path("ligadas").asInt()).isEqualTo(1);
        assertThat(r.dados().path("pausadas").asInt()).isEqualTo(1);
        assertThat(r.dados().path("regras").get(0).path("nome").asString()).isEqualTo("Regra fictícia ligada");

        semPermissao("ver_automacoes_ligadas");
        // a permissão sem o perfil Administrador não basta, como na rota
        assertThat(usar(membro(false, "MARCA_ALTERAR"), "ver_automacoes_ligadas").ofertada()).isFalse();
        assertThat(feliz(api.novoTreinador(), "ver_automacoes_ligadas").dados().path("ligadas").asInt()).isZero();
    }

    @Test
    void avisosParaRevisar() throws Exception {
        Aluno mel = aluno("Mel Fictícia Aviso");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        api.marcarSerie(mel.login(), versaoPublicada(mel, treino), treino, hoje.minusDays(20));
        api.post("/automacoes/regras/" + regra("Sumidos") + "/ativar", admin, null, 200);
        rotina.rodar(hoje.atTime(10, 0));

        Uso r = feliz(admin, "ver_avisos_para_revisar");
        assertThat(r.dados().path("avisos").get(0).path("aluno").asString()).isEqualTo("Mel Fictícia Aviso");
        assertThat(citado(mel.id())).isTrue();

        semPermissao("ver_avisos_para_revisar");
        assertThat(feliz(membro(true, "ALUNO_LER", "ALUNO_SENSIVEL_LER", "REGISTRO_LER"), "ver_avisos_para_revisar").dados()
                .path("total").asInt()).isZero();
        assertThat(feliz(api.novoTreinador(), "ver_avisos_para_revisar").dados().path("total").asInt()).isZero();
    }

    @Test
    void satisfacaoSemOsRelatos() throws Exception {
        Aluno ana = aluno("Ana Fictícia Nota");
        JsonNode config = api.get("/satisfacao/configuracao", admin, 200);
        List<Map<String, Object>> areas = new ArrayList<>();
        config.path("areas").forEach(a -> areas.add(Map.of("codigo", a.path("codigo").asString(), "ativa", true)));
        Map<String, Object> ligar = new HashMap<>();
        ligar.put("ligada", true);
        ligar.put("areas", areas);
        ligar.put("versao", config.path("versao").isNull() ? null : config.path("versao").asLong());
        api.put("/satisfacao/configuracao", admin, ligar, 200);
        api.post("/satisfacao/pedir", admin, null, 200);
        List<Map<String, Object>> notas = new ArrayList<>();
        api.get("/aluno/satisfacao/pendente", ana.login(), 200).path("areas")
                .forEach(a -> notas.add(Map.of("codigo", a.path("codigo").asString(), "nota", 9)));
        api.post("/aluno/satisfacao/responder", ana.login(), Map.of("notaGeral", 10, "motivo", SEGREDO, "autorizaContato", true,
                "teveProblema", true, "relatoProblema", SEGREDO, "areas", notas), 201);

        Uso r = feliz(admin, "ver_satisfacao", "dias", 30);
        assertThat(r.dados().path("nps").asInt()).isEqualTo(100);
        assertThat(r.dados().path("areas")).isNotEmpty();
        assertThat(r.texto()).doesNotContain("Ana Fictícia");

        semPermissao("ver_satisfacao");
        assertThat(feliz(membro(true, "SATISFACAO_LER", "ALUNO_LER"), "ver_satisfacao").dados().path("respostas").asInt()).isZero();
        assertThat(feliz(api.novoTreinador(), "ver_satisfacao").dados().path("respostas").asInt()).isZero();
    }

    @Test
    void agendaDaSemana() throws Exception {
        Aluno ana = aluno("Ana Fictícia Agenda");
        api.post("/agenda/compromissos", admin, Map.of("alunoIds", List.of(ana.id()), "responsavelId", usuarioId(admin),
                "data", hoje.plusDays(1).toString(), "hora", "10:00", "duracaoMinutos", 60, "local", SEGREDO, "observacao", SEGREDO), 200);

        Uso r = feliz(admin, "ver_agenda", "dias", 7);
        JsonNode compromisso = r.dados().path("compromissos").get(0);
        assertThat(compromisso.path("hora").asString()).isEqualTo("10:00");
        assertThat(compromisso.path("alunos").get(0).path("nome").asString()).isEqualTo("Ana Fictícia Agenda");
        assertThat(citado(ana.id())).isTrue();

        semPermissao("ver_agenda");
        assertThat(feliz(membro(true, "AGENDA_LER", "ALUNO_LER"), "ver_agenda", "dias", 7).dados().path("total").asInt()).isZero();
        assertThat(feliz(api.novoTreinador(), "ver_agenda", "dias", 7).dados().path("total").asInt()).isZero();
    }

    @Test
    void atualizacoesAtrasadas() throws Exception {
        Aluno ana = aluno("Ana Fictícia Atrasada");
        LocalDate fim = hoje.minusDays(2);
        String pasta = api.post("/alunos/" + ana.id() + "/pastas", admin,
                Map.of("titulo", "Período fictício", "inicio", fim.minusDays(27), "fim", fim), 200).path("id").asString();
        JsonNode plano = api.post("/alunos/" + ana.id() + "/planos-treino", admin,
                Map.of("titulo", "Treino fictício", "pastaId", pasta), 200);
        String id = plano.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", admin, ApiDeTeste.rascunho("Treino fictício",
                ApiDeTeste.treino().conteudo(), plano.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + id + "/publicar", admin,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);

        Uso r = feliz(admin, "ver_atualizacoes_pendentes");
        assertThat(r.dados().path("contagens").path("ATRASADAS").asInt()).isEqualTo(1);
        assertThat(r.dados().path("atualizacoes").get(0).path("aluno").asString()).isEqualTo("Ana Fictícia Atrasada");
        assertThat(citado(ana.id())).isTrue();

        semPermissao("ver_atualizacoes_pendentes");
        assertThat(usar(membro(false, "ALUNO_LER", "ALUNO_SENSIVEL_LER"), "ver_atualizacoes_pendentes").ofertada()).isFalse();
        assertThat(feliz(membro(true, "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_LER"), "ver_atualizacoes_pendentes").texto())
                .doesNotContain("Ana Fictícia");
        assertThat(feliz(api.novoTreinador(), "ver_atualizacoes_pendentes").texto()).doesNotContain("Ana Fictícia");
    }

    @Test
    void treinosConcluidosEFrequencia() throws Exception {
        Aluno ana = aluno("Ana Fictícia Treino");
        String versao = versaoPublicada(ana, ApiDeTeste.treino());
        jdbc.update("insert into sessao_concluida(id,consultoria_id,aluno_id,plano_versao_id,sessao_uid,data,concluida,resultado,"
                + "comentario,alterado_no_aparelho_em,criado_em,atualizado_em) select ?, consultoria_id, id, ?::uuid, ?, ?, true, "
                + "'COMPLETA', ?, now(), now(), now() from aluno where id = ?", UUID.randomUUID(), versao, UUID.randomUUID(), hoje,
                SEGREDO, ana.id());
        // só de guia, sem série: não conta em nenhum dos dois
        jdbc.update("insert into sessao_concluida(id,consultoria_id,aluno_id,plano_versao_id,sessao_uid,data,concluida,so_guia,"
                + "resultado,alterado_no_aparelho_em,criado_em,atualizado_em) select ?, consultoria_id, id, ?::uuid, ?, ?, true, true, "
                + "'COMPLETA', now(), now(), now() from aluno where id = ?", UUID.randomUUID(), versao, UUID.randomUUID(), hoje, ana.id());

        Uso geral = feliz(admin, "ver_treinos_concluidos");
        assertThat(geral.dados().path("treinos").asInt()).isEqualTo(1);
        assertThat(geral.dados().path("alunos").get(0).path("aluno").asString()).isEqualTo("Ana Fictícia Treino");
        assertThat(citado(ana.id())).isTrue();
        Uso dela = feliz(admin, "ver_treinos_concluidos", "alunoId", ana.id().toString());
        assertThat(dela.dados().path("treinos").asInt()).isEqualTo(1);
        assertThat(dela.dados().path("sessoes").get(0).path("resultado").asString()).isEqualTo("COMPLETA");

        semPermissao("ver_treinos_concluidos");
        JsonNode travado = membro(true, "REGISTRO_LER", "ALUNO_LER");
        assertThat(feliz(travado, "ver_treinos_concluidos").dados().path("treinos").asInt()).isZero();
        assertThat(usar(travado, "ver_treinos_concluidos", "alunoId", ana.id().toString()).erro()).isTrue();
        JsonNode outro = api.novoTreinador();
        assertThat(feliz(outro, "ver_treinos_concluidos").dados().path("treinos").asInt()).isZero();
        assertThat(usar(outro, "ver_treinos_concluidos", "alunoId", ana.id().toString()).erro()).isTrue();
    }
}
