package br.com.treinos.api.push;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.automacoes.RotinaDeAutomacoes;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Automações (V222) com o Expo de mentira: nada sai sem regra ligada, uma vez por ocorrência (também com duas rodadas ao mesmo
 * tempo), revisão pelo treinador, pausa, silêncio, resposta privada, isolamento e LGPD. Cada teste afirma só sobre os alunos que
 * criou (a rotina varre todas as consultorias do banco compartilhado). Nomes fictícios.
 */
@AutoConfigureMockMvc
class AutomacoesIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RotinaDeAutomacoes rotina;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;

    private record Aluno(UUID id, JsonNode login) { }

    @BeforeEach
    void preparar() throws Exception {
        EXPO.zerar();
        EXPO.modo(ExpoFalso.Modo.OK);
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private LocalDateTime as(int hora) {
        return hoje.atTime(hora, 0);
    }

    private Aluno aluno(JsonNode treinador, String nome) throws Exception {
        UUID id = api.criarAluno(treinador, nome);
        return new Aluno(id, api.convidarEEntrar(treinador, id));
    }

    /** Um aluno que treinou há {@code dias} dias. */
    private Aluno parado(JsonNode treinador, String nome, int dias) throws Exception {
        Aluno a = aluno(treinador, nome);
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, a.id(), treino.conteudo());
        String versao = api.get("/aluno/painel", a.login(), 200).path("treino").path("versaoId").asString();
        api.marcarSerie(a.login(), versao, treino, hoje.minusDays(dias));
        return a;
    }

    private Map<String, Object> corpo(String evento, String modo, String texto) {
        Map<String, Object> c = new HashMap<>(Map.of("nome", "Regra fictícia", "evento", evento, "hora", 9, "modo", modo,
                "publico", "TODOS", "texto", texto));
        if (evento.equals("SEM_TREINO")) {
            c.put("dias", 7);
        }
        return c;
    }

    private String regra(JsonNode treinador, Map<String, Object> corpo) throws Exception {
        return api.post("/automacoes/regras", treinador, corpo, 200).path("id").asString();
    }

    private String ligada(String evento, String modo, String texto) throws Exception {
        String id = regra(admin, corpo(evento, modo, texto));
        api.post("/automacoes/regras/" + id + "/ativar", admin, null, 200);
        return id;
    }

    private List<JsonNode> mensagens(Aluno a) throws Exception {
        List<JsonNode> lista = new ArrayList<>();
        api.get("/aluno/mensagens", a.login(), 200).forEach(lista::add);
        return lista;
    }

    private int noSino(Aluno a) {
        return jdbc.queryForObject("select count(*) from notificacao where tipo = 'MENSAGEM' and usuario_id = "
                + "(select usuario_id from aluno where id = ?)", Integer.class, a.id());
    }

    @Test
    void regraDesligadaNaoEnviaEAtivadaEnviaUmaVezSoDentroDoHorario() throws Exception {
        Aluno ana = parado(admin, "Ana Fictícia Auto", 5); // ainda não ausente ao ligar
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        api.put("/aluno/push-token", ana.login(), Map.of("token", token, "plataforma", "ANDROID"), 204);
        String id = regra(admin, corpo("SEM_TREINO", "AUTOMATICO", "Oi, {primeiro_nome}! Faz {dias} dias."));

        rotina.rodar(as(10));
        assertThat(mensagens(ana)).isEmpty();

        api.post("/automacoes/regras/" + id + "/ativar", admin, null, 200);
        LocalDateTime dois = as(0).plusDays(3); // 8 dias sem treinar (o limite é "mais de 7")
        rotina.rodar(dois.withHour(8)); // antes da hora da regra
        rotina.rodar(dois.withHour(21)); // silêncio
        assertThat(mensagens(ana)).isEmpty();

        // Duas rodadas ao mesmo tempo: um aviso só.
        try (var fios = Executors.newFixedThreadPool(2)) {
            var um = fios.submit(() -> rotina.rodar(dois.withHour(10)));
            var outro = fios.submit(() -> rotina.rodar(dois.withHour(10)));
            um.get();
            outro.get();
        }
        rotina.rodar(dois.withHour(11));
        rotina.rodar(dois.withHour(10).plusDays(1));

        assertThat(mensagens(ana)).singleElement().satisfies(m -> {
            assertThat(m.path("texto").asString()).isEqualTo("Oi, Ana! Faz 8 dias.");
            assertThat(m.path("lida").asBoolean()).isFalse();
        });
        assertThat(noSino(ana)).isEqualTo(1);
        // O push é genérico: nada do texto nem do nome.
        String enviados = EXPO.chamadas().stream().map(c -> c.corpo()).filter(c -> c.contains(token)).reduce("", String::concat);
        assertThat(enviados).contains("Nova mensagem", "Abra o app para ler.").doesNotContain("Ana", "8 dias");

        // Excluir a regra que já enviou é recusado.
        api.delete("/automacoes/regras/" + id, admin, 409);
    }

    @Test
    void quemEntraNoPublicoJaSumidoHaTemposNaoRecebe() throws Exception {
        ligada("SEM_TREINO", "AUTOMATICO", "Oi, {primeiro_nome}.");
        Aluno leo = parado(admin, "Leo Fictício Auto", 20); // entra no público depois de ligada
        rotina.rodar(as(10));
        assertThat(mensagens(leo)).isEmpty();
        assertThat(noSino(leo)).isZero();
    }

    @Test
    void consultoriaSuspensaNaoEnvia() throws Exception {
        Aluno nina = parado(admin, "Nina Fictícia Auto", 5);
        ligada("SEM_TREINO", "AUTOMATICO", "Oi, {primeiro_nome}.");
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, nina.id());
        jdbc.update("""
                insert into direitos_locais (consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo,
                    plano_nome, confirmado_em) values (?, ?, 1, 'BLOQUEADA', false, 'PLANO_FICTICIO', 'Plano Fictício', now())""",
                consultoria, UUID.randomUUID());
        rotina.rodar(as(10).plusDays(3));
        jdbc.update("delete from direitos_locais where consultoria_id = ?", consultoria);
        assertThat(mensagens(nina)).isEmpty();
        assertThat(noSino(nina)).isZero();
    }

    @Test
    void revisarEhPrivadoAteOTreinadorEnviarEARespostaEhIdempotente() throws Exception {
        Aluno bia = parado(admin, "Bia Fictícia Auto", 20);
        ligada("SEM_TREINO", "REVISAR", "Oi, {primeiro_nome}.");
        rotina.rodar(as(10));
        rotina.rodar(as(10));

        JsonNode fila = api.get("/automacoes/revisar", admin, 200);
        assertThat(fila.path("total").asInt()).isEqualTo(1);
        String entrega = fila.path("itens").get(0).path("id").asString();
        assertThat(mensagens(bia)).as("o aluno não vê o aviso privado").isEmpty();
        api.post("/aluno/mensagens/" + entrega + "/lida", bia.login(), null, 404);

        api.post("/automacoes/entregas/" + entrega + "/enviar", admin, Map.of("texto", "Sentimos sua falta."), 200);
        api.post("/automacoes/entregas/" + entrega + "/enviar", admin, Map.of("texto", "De novo."), 409);
        assertThat(mensagens(bia)).singleElement().satisfies(m -> assertThat(m.path("texto").asString()).isEqualTo("Sentimos sua falta."));

        Map<String, Object> resposta = Map.of("id", UUID.randomUUID().toString(), "texto", "Volto amanhã.");
        api.post("/aluno/mensagens/" + entrega + "/respostas", bia.login(), resposta, 200);
        JsonNode depois = api.post("/aluno/mensagens/" + entrega + "/respostas", bia.login(), resposta, 200);
        assertThat(depois.path("respostas").size()).isEqualTo(1);
        JsonNode comResposta = api.get("/automacoes/revisar", admin, 200).path("itens").get(0);
        assertThat(comResposta.path("aguardaEquipe").asBoolean()).isTrue();
        assertThat(comResposta.path("respostas").get(0).path("texto").asString()).isEqualTo("Volto amanhã.");

        api.post("/automacoes/entregas/" + entrega + "/respostas", admin,
                Map.of("id", UUID.randomUUID().toString(), "texto", "Combinado."), 200);
        assertThat(api.get("/automacoes/revisar", admin, 200).path("total").asInt()).isZero();
        assertThat(mensagens(bia).getFirst().path("lida").asBoolean()).isFalse();

        // Exportação leva a conversa; anonimizar apaga.
        JsonNode exportado = api.get("/alunos/" + bia.id() + "/exportacao", admin, 200).path("mensagensDasAutomacoes").path("itens");
        assertThat(exportado.size()).isEqualTo(1);
        assertThat(exportado.get(0).path("respostas").size()).isEqualTo(2);
        api.patch("/alunos/" + bia.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + bia.id() + "/anonimizar", admin, Map.of("nomeConfirmado", "Bia Fictícia Auto"), 200);
        assertThat(jdbc.queryForObject("select count(*) from automacao_entrega where aluno_id = ?", Integer.class, bia.id())).isZero();
    }

    private int naFila(JsonNode quem) throws Exception {
        return api.get("/automacoes/revisar", quem, 200).path("total").asInt();
    }

    private String situacoes(Aluno a) {
        return jdbc.queryForObject("select coalesce(string_agg(situacao, ',' order by situacao), '') from automacao_entrega "
                + "where aluno_id = ?", String.class, a.id());
    }

    private void acao(String regra, String acao) throws Exception {
        api.post("/automacoes/regras/" + regra + "/" + acao, admin, null, 200);
    }

    @Test
    void ligarSemTreinoEmAutomaticoNaoEnviaAQuemJaEstavaAusenteNemAoReligar() throws Exception {
        Aluno hugo = parado(admin, "Hugo Fictício Auto", 30);
        String id = ligada("SEM_TREINO", "AUTOMATICO", "Oi.");
        rotina.rodar(as(10));
        acao(id, "pausar");
        acao(id, "ativar");
        rotina.rodar(as(10));
        assertThat(mensagens(hugo)).isEmpty();
        assertThat(noSino(hugo)).isZero();

        // Em revisão, os ausentes de agora aparecem, mesmo os que o automático ignorou.
        Map<String, Object> revisando = corpo("SEM_TREINO", "REVISAR", "Oi.");
        revisando.put("versao", api.get("/automacoes/regras", admin, 200).get(0).path("versao").asInt());
        assertThat(api.put("/automacoes/regras/" + id, admin, revisando, 200).path("ativa").asBoolean()).isFalse();
        acao(id, "ativar");
        rotina.rodar(as(10));
        assertThat(naFila(admin)).isEqualTo(1);
    }

    @Test
    void editarRegraLigadaDesligaECancelaPendenciasEReligarNaoPerdeNemDisparaOPassado() throws Exception {
        Aluno iris = parado(admin, "Íris Fictícia Auto", 20);
        Map<String, Object> corpo = corpo("SEM_TREINO", "REVISAR", "Oi.");
        String id = regra(admin, corpo);
        acao(id, "ativar");
        rotina.rodar(as(10));
        String entrega = api.get("/automacoes/revisar", admin, 200).path("itens").get(0).path("id").asString();

        // Nome e hora não mudam quem recebe o quê: continua ligada.
        corpo.put("nome", "Outro nome fictício");
        corpo.put("hora", 10);
        corpo.put("versao", api.get("/automacoes/regras", admin, 200).get(0).path("versao").asInt());
        JsonNode renomeada = api.put("/automacoes/regras/" + id, admin, corpo, 200);
        assertThat(renomeada.path("ativa").asBoolean()).isTrue();
        assertThat(naFila(admin)).isEqualTo(1);

        corpo.put("texto", "Outro texto.");
        corpo.put("versao", renomeada.path("versao").asInt());
        assertThat(api.put("/automacoes/regras/" + id, admin, corpo, 200).path("ativa").asBoolean()).isFalse();
        assertThat(naFila(admin)).isZero();
        assertThat(situacoes(iris)).isEqualTo("CANCELADA");

        // Religar em revisão traz o mesmo aviso de volta, com o texto novo.
        acao(id, "ativar");
        rotina.rodar(as(10));
        JsonNode devolta = api.get("/automacoes/revisar", admin, 200).path("itens").get(0);
        assertThat(devolta.path("id").asString()).isEqualTo(entrega);
        assertThat(devolta.path("texto").asString()).isEqualTo("Outro texto.");

        // Trocar para automático e religar não manda o que estava para trás.
        corpo.put("modo", "AUTOMATICO");
        corpo.put("versao", api.get("/automacoes/regras", admin, 200).get(0).path("versao").asInt());
        api.put("/automacoes/regras/" + id, admin, corpo, 200);
        acao(id, "ativar");
        rotina.rodar(as(10));
        assertThat(mensagens(iris)).isEmpty();
        assertThat(situacoes(iris)).isEqualTo("CANCELADA");
    }

    @Test
    void inativoOuComAcessoDesativadoNaoRecebe() throws Exception {
        ligada("BOAS_VINDAS", "AUTOMATICO", "Oi.");
        Aluno normal = aluno(admin, "Jade Fictícia Auto");
        Aluno inativo = aluno(admin, "Kauê Fictício Auto");
        Aluno desativado = aluno(admin, "Lia Fictícia Auto");
        api.patch("/alunos/" + inativo.id() + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + desativado.id() + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);
        rotina.rodar(as(10));
        assertThat(situacoes(normal)).isEqualTo("ENVIADA");
        assertThat(situacoes(inativo)).isEmpty();
        assertThat(situacoes(desativado)).isEmpty();
    }

    private JsonNode membro(Set<String> permissoes, boolean soProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil fictício " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro Fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    @Test
    void quemNaoEhAdministradorNaoMexeNasRegras() throws Exception {
        String id = regra(admin, corpo("SEM_TREINO", "REVISAR", "Oi."));
        JsonNode membro = membro(Set.of("MARCA_ALTERAR"), false);
        api.get("/automacoes/regras", membro, 403);
        api.post("/automacoes/regras", membro, corpo("SEM_TREINO", "REVISAR", "Oi."), 403);
        api.put("/automacoes/regras/" + id, membro, corpo("SEM_TREINO", "REVISAR", "Oi."), 403);
        api.post("/automacoes/regras/" + id + "/ativar", membro, null, 403);
        api.post("/automacoes/regras/" + id + "/pausar", membro, null, 403);
        api.delete("/automacoes/regras/" + id, membro, 403);
    }

    @Test
    void soOsPropriosAlunosValeNaCaixaENasEntregas() throws Exception {
        Aluno alheio = parado(admin, "Mel Fictícia Auto", 20);
        ligada("SEM_TREINO", "REVISAR", "Oi.");
        rotina.rodar(as(10));
        String entrega = api.get("/automacoes/revisar", admin, 200).path("itens").get(0).path("id").asString();
        JsonNode travado = membro(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "REGISTRO_LER", "REGISTRO_REAGIR"), true);

        assertThat(naFila(travado)).isZero();
        assertThat(api.get("/automacoes/historico", travado, 200).path("total").asInt()).isZero();
        String caminho = "/automacoes/entregas/" + entrega;
        api.post(caminho + "/enviar", travado, Map.of("texto", "Oi."), 404);
        api.post(caminho + "/resolver", travado, Map.of("manual", false), 404);
        api.post(caminho + "/vista", travado, null, 404);
        api.post(caminho + "/respostas", travado, Map.of("id", UUID.randomUUID().toString(), "texto", "Oi."), 404);
        assertThat(situacoes(alheio)).isEqualTo("PENDENTE");
    }

    @Test
    void voltarATreinarOuPausarTiraOAvisoDaFila() throws Exception {
        Aluno nina = parado(admin, "Nina Fictícia Auto", 20);
        ligada("SEM_TREINO", "REVISAR", "Oi.");
        rotina.rodar(as(10));
        assertThat(naFila(admin)).isEqualTo(1);
        // Treinou de novo: o último registro passa a ser hoje.
        jdbc.update("update execucao_serie set data = ? where aluno_id = ?", Date.valueOf(hoje), nina.id());
        rotina.rodar(as(10));
        assertThat(naFila(admin)).isZero();
        assertThat(situacoes(nina)).isEqualTo("CANCELADA");
    }

    @Test
    void pausarTiraOAvisoDaFila() throws Exception {
        Aluno caio = parado(admin, "Caio Fictício Auto", 20);
        String id = ligada("SEM_TREINO", "REVISAR", "Oi.");
        rotina.rodar(as(10));
        String entrega = api.get("/automacoes/revisar", admin, 200).path("itens").get(0).path("id").asString();

        api.post("/automacoes/regras/" + id + "/pausar", admin, null, 200);
        api.post("/automacoes/entregas/" + entrega + "/enviar", admin, Map.of("texto", "Oi."), 409);
        assertThat(api.get("/automacoes/revisar", admin, 200).path("total").asInt()).isZero();
        assertThat(mensagens(caio)).isEmpty();
    }

    @Test
    void boasVindasPulaQuemJaEntrouETreinoConcluidoEAniversarioSaemUmaVez() throws Exception {
        Aluno antigo = aluno(admin, "Duda Antiga Auto");
        ligada("BOAS_VINDAS", "AUTOMATICO", "Boas-vindas à {consultoria}, {primeiro_nome}!");
        Aluno novo = aluno(admin, "Eli Nova Auto");
        rotina.rodar(as(10));
        rotina.rodar(as(12));
        assertThat(mensagens(antigo)).isEmpty();
        assertThat(mensagens(novo)).hasSize(1);

        ligada("ANIVERSARIO", "AUTOMATICO", "Parabéns, {primeiro_nome}!");
        jdbc.update("update aluno set data_nascimento = ? where id = ?", Date.valueOf(hoje.minusYears(28)), antigo.id());
        ligada("TREINO_CONCLUIDO", "AUTOMATICO", "Mandou bem!");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        api.publicarTreino(admin, antigo.id(), treino.conteudo());
        String versao = api.get("/aluno/painel", antigo.login(), 200).path("treino").path("versaoId").asString();
        // Uma concluída hoje e uma antiga (como a de um histórico importado): só a de hoje elogia.
        for (LocalDate dia : List.of(hoje, hoje.minusDays(10))) {
            jdbc.update("insert into sessao_concluida (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida, "
                    + "resultado, alterado_no_aparelho_em) select ?, consultoria_id, id, ?::uuid, ?, ?, true, 'COMPLETA', now() "
                    + "from aluno where id = ?", UUID.randomUUID(), versao, treino.sessaoUid(), Date.valueOf(dia), antigo.id());
        }
        // Só de guia não é treino concluído (a mesma definição do placar e da frequência): não elogia.
        jdbc.update("insert into sessao_concluida (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida, "
                + "resultado, so_guia, alterado_no_aparelho_em) select ?, consultoria_id, id, ?::uuid, ?, ?, true, 'COMPLETA', true, "
                + "now() from aluno where id = ?", UUID.randomUUID(), versao, UUID.randomUUID(), Date.valueOf(hoje), antigo.id());
        rotina.rodar(as(10));
        rotina.rodar(as(10));
        assertThat(mensagens(antigo)).extracting(m -> m.path("texto").asString())
                .containsExactlyInAnyOrder("Parabéns, Duda!", "Mandou bem!");
    }

    @Test
    void outraConsultoriaEOutroAlunoNaoVeemEVariavelDesconhecidaEhRecusada() throws Exception {
        Aluno fabio = parado(admin, "Fábio Fictício Auto", 20);
        Aluno gil = aluno(admin, "Gil Fictício Auto");
        api.post("/automacoes/regras", admin, corpo("SEM_TREINO", "REVISAR", "Oi, {sobrenome}."), 422);
        api.post("/automacoes/regras", admin, corpo("ANIVERSARIO", "REVISAR", "Há {dias} dias."), 422);
        String id = ligada("SEM_TREINO", "REVISAR", "Oi.");
        rotina.rodar(as(10));
        String entrega = api.get("/automacoes/revisar", admin, 200).path("itens").get(0).path("id").asString();

        JsonNode outra = api.novoTreinador();
        api.post("/automacoes/entregas/" + entrega + "/enviar", outra, Map.of("texto", "Oi."), 404);
        api.post("/automacoes/regras/" + id + "/pausar", outra, null, 404);
        assertThat(api.get("/automacoes/revisar", outra, 200).path("total").asInt()).isZero();
        assertThat(api.get("/automacoes/regras", outra, 200).size()).isZero();

        api.post("/automacoes/entregas/" + entrega + "/enviar", admin, Map.of("texto", "Oi."), 200);
        api.post("/aluno/mensagens/" + entrega + "/respostas", gil.login(),
                Map.of("id", UUID.randomUUID().toString(), "texto", "Intruso."), 404);
        assertThat(mensagens(fabio)).hasSize(1);
        api.get("/automacoes/revisar", fabio.login(), 403);
    }

    private List<String> motivos(Aluno a) {
        return jdbc.queryForList("select coalesce(motivo, '') from automacao_entrega where aluno_id = ? order by motivo", String.class, a.id());
    }

    private Map<String, Integer> fora(JsonNode previa) {
        Map<String, Integer> m = new HashMap<>();
        previa.path("fora").forEach(f -> m.put(f.path("motivo").asString(), f.path("total").asInt()));
        return m;
    }

    @Test
    void aPreviaDizQuemRecebeQuandoEQuemFicaDeForaSemGravarNadaNemVazarParaOutros() throws Exception {
        Aluno ada = parado(admin, "Ada Fictícia Auto", 20);
        Aluno bento = parado(admin, "Bento Fictício Auto", 5);
        aluno(admin, "Cida Fictícia Auto"); // sem treino publicado
        api.criarAluno(admin, "Davi Fictício Auto"); // sem acesso ao app
        String id = regra(admin, corpo("SEM_TREINO", "AUTOMATICO", "Oi."));

        JsonNode previa = api.get("/automacoes/regras/" + id + "/proximos", admin, 200);
        assertThat(previa.path("total").asInt()).isEqualTo(1);
        assertThat(previa.path("itens").get(0).path("alunoId").asString()).isEqualTo(bento.id().toString());
        // 5 dias parado, limite de 7: conta como ausente daqui a 3 dias.
        assertThat(previa.path("itens").get(0).path("quando").asString()).isEqualTo(hoje.plusDays(3).toString());
        assertThat(fora(previa)).isEqualTo(Map.of("JA_AUSENTE", 1, "SEM_TREINO_PUBLICADO", 1, "SEM_ACESSO", 1));

        String boasVindas = regra(admin, corpo("BOAS_VINDAS", "AUTOMATICO", "Oi."));
        JsonNode dasBoasVindas = api.get("/automacoes/regras/" + boasVindas + "/proximos", admin, 200);
        assertThat(dasBoasVindas.path("total").asInt()).isZero();
        assertThat(fora(dasBoasVindas)).isEqualTo(Map.of("JA_ENTROU", 3, "SEM_ACESSO", 1));

        assertThat(jdbc.queryForObject("select count(*) from automacao_entrega where regra_id in (?::uuid, ?::uuid)", Integer.class,
                id, boasVindas)).isZero();
        // Importado (boas-vindas ignoradas sem nunca ter entrado) e prazo de acesso encerrado.
        jdbc.update("update usuario set ultimo_login_em = null where id = (select usuario_id from aluno where id = ?)", bento.id());
        jdbc.update("insert into automacao_entrega (id, consultoria_id, regra_id, aluno_id, ocorrencia, situacao, texto) "
                + "select gen_random_uuid(), consultoria_id, id, ?, 'unica', 'IGNORADA', '' from automacao_regra where id = ?::uuid",
                bento.id(), boasVindas);
        jdbc.update("update aluno set acesso_ate = ?, acesso_origem = 'TESTE', acesso_definido_em = now() where id = ?",
                Date.valueOf(hoje.minusDays(1)), ada.id());
        assertThat(fora(api.get("/automacoes/regras/" + boasVindas + "/proximos", admin, 200)))
                .isEqualTo(Map.of("JA_ENTROU", 1, "VEIO_DA_IMPORTACAO", 1, "SEM_ACESSO", 2));
        api.get("/automacoes/regras/" + id + "/proximos", api.novoTreinador(), 404);
        api.get("/automacoes/regras/" + id + "/proximos", membro(Set.of("MARCA_ALTERAR"), false), 403);
        api.get("/automacoes/regras/" + id + "/proximos", bento.login(), 403);
    }

    @Test
    void aPreviaSegueAFolgaDeTresDiasDaRotinaEContaCanceladaEInativoFora() throws Exception {
        String id = ligada("SEM_TREINO", "AUTOMATICO", "Oi.");
        Aluno noLimite = parado(admin, "Eva Fictícia Auto", 10); // 7 + 3: ainda sai
        parado(admin, "Ivo Fictício Auto", 11); // 7 + 4: já não sai
        Aluno cancelado = parado(admin, "Lia Fictícia Auto", 9);
        jdbc.update("insert into automacao_entrega (id, consultoria_id, regra_id, aluno_id, ocorrencia, situacao, texto) "
                + "select gen_random_uuid(), consultoria_id, id, ?, ?, 'CANCELADA', 'Oi.' from automacao_regra where id = ?::uuid",
                cancelado.id(), String.valueOf(hoje.minusDays(9)), id);

        JsonNode previa = api.get("/automacoes/regras/" + id + "/proximos", admin, 200);
        // Depois das 21h o primeiro envio é amanhã, e amanhã o do limite já passou da folga.
        boolean depoisDas21 = LocalTime.now(Fuso.BRASILIA).getHour() >= 21;
        assertThat(previa.path("total").asInt()).isEqualTo(depoisDas21 ? 0 : 1);
        if (!depoisDas21) {
            assertThat(previa.path("itens").get(0).path("alunoId").asString()).isEqualTo(noLimite.id().toString());
        }
        assertThat(fora(previa)).isEqualTo(Map.of("JA_AUSENTE", depoisDas21 ? 3 : 2));

        Map<String, Object> escolhidos = corpo("SEM_TREINO", "REVISAR", "Oi.");
        escolhidos.put("publico", "ALUNOS");
        escolhidos.put("alunos", List.of(noLimite.id(), cancelado.id()));
        String outra = regra(admin, escolhidos);
        jdbc.update("update aluno set ativo = false where id = ?", cancelado.id());
        assertThat(fora(api.get("/automacoes/regras/" + outra + "/proximos", admin, 200))).isEqualTo(Map.of("SEM_ACESSO", 1));
    }

    @Test
    void oAvisoQueSaiDaFilaGuardaOMotivoEOTreinoQueChegaAntesDoEnvioCancelaNaHora() throws Exception {
        Aluno rui = parado(admin, "Rui Fictício Auto", 20);
        Aluno sol = parado(admin, "Sol Fictícia Auto", 20);
        String id = ligada("SEM_TREINO", "REVISAR", "Oi.");
        rotina.rodar(as(10));
        String deRui = jdbc.queryForObject("select id::text from automacao_entrega where aluno_id = ?", String.class, rui.id());

        // O treino (até o registrado sem internet) chega antes do envio: o envio é recusado e o lembrete já sai da fila.
        jdbc.update("update execucao_serie set data = ? where aluno_id = ?", Date.valueOf(hoje), rui.id());
        api.post("/automacoes/entregas/" + deRui + "/enviar", admin, Map.of("texto", "Oi."), 409);
        assertThat(motivos(rui)).containsExactly("VOLTOU_A_TREINAR");
        assertThat(mensagens(rui)).isEmpty();

        api.post("/alunos/" + sol.id() + "/acesso/desativar", admin, Map.of("motivo", "MANUAL"), 200);
        rotina.rodar(as(10));
        assertThat(motivos(sol)).containsExactly("SEM_ACESSO");

        JsonNode naoEnviadas = api.get("/automacoes/historico?filtro=NAO_ENVIADAS", admin, 200);
        assertThat(naoEnviadas.path("total").asInt()).isEqualTo(2);
        assertThat(api.get("/automacoes/historico?filtro=RESPOSTAS", admin, 200).path("total").asInt()).isZero();

        api.post("/automacoes/regras/" + id + "/pausar", admin, null, 200);
        assertThat(motivos(sol)).containsExactly("SEM_ACESSO");
    }

    @Test
    void aPerguntaDaSemanaNovaSubstituiARevisaoAntigaEAsRespostasTemFiltro() throws Exception {
        Aluno teo = aluno(admin, "Téo Fictício Auto");
        Map<String, Object> corpo = corpo("PERGUNTA_SEMANAL", "REVISAR", "Como foi a semana?");
        corpo.put("diaDaSemana", hoje.getDayOfWeek().getValue());
        acao(regra(admin, corpo), "ativar");
        rotina.rodar(as(10));
        rotina.rodar(as(10).plusWeeks(1));
        assertThat(naFila(admin)).isEqualTo(1);
        assertThat(situacoes(teo)).isEqualTo("CANCELADA,PENDENTE");
        assertThat(motivos(teo)).contains("SUBSTITUIDA");

        String pendente = api.get("/automacoes/revisar", admin, 200).path("itens").get(0).path("id").asString();
        api.post("/automacoes/entregas/" + pendente + "/enviar", admin, Map.of("texto", "Como foi?"), 200);
        api.post("/aluno/mensagens/" + pendente + "/respostas", teo.login(),
                Map.of("id", UUID.randomUUID().toString(), "texto", "Foi bem."), 200);
        JsonNode comResposta = api.get("/automacoes/historico?filtro=RESPOSTAS", admin, 200);
        assertThat(comResposta.path("total").asInt()).isEqualTo(1);
        assertThat(comResposta.path("itens").get(0).path("id").asString()).isEqualTo(pendente);
    }

    @Test
    void aRegraQueFalhaApareceNoPainelEAProximaRodadaBoaLimpa() throws Exception {
        aluno(admin, "Uli Fictício Auto");
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where nome = 'Uli Fictício Auto' "
                + "order by criado_em desc limit 1", UUID.class);
        // Texto montado maior que a coluna: a regra falha inteira.
        jdbc.update("update consultoria set nome = ? where id = ?", "x".repeat(100), consultoria);
        ligada("BOAS_VINDAS", "AUTOMATICO", "{consultoria}".repeat(30));
        aluno(admin, "Vivi Fictícia Auto");
        assertThat(rotina.rodar(as(10)).falhas()).isPositive();
        assertThat(api.get("/automacoes/regras", admin, 200).get(0).path("falhouEm").isNull()).isFalse();

        jdbc.update("update consultoria set nome = 'Curta' where id = ?", consultoria);
        rotina.rodar(as(10));
        assertThat(api.get("/automacoes/regras", admin, 200).get(0).path("falhouEm").isNull()).isTrue();

        // "Ligar" também limpa a falha antiga.
        String id = api.get("/automacoes/regras", admin, 200).get(0).path("id").asString();
        jdbc.update("update automacao_regra set falhou_em = now() where id = ?::uuid", id);
        assertThat(api.post("/automacoes/regras/" + id + "/ativar", admin, null, 200).path("falhouEm").isNull()).isTrue();
    }
}
