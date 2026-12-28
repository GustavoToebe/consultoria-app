package br.com.treinos.api.push;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.reengajamento.RotinaDeReengajamento;
import br.com.treinos.api.reengajamento.TextoDoReengajamento;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Rotina do reengajamento automático (V140) com o Expo de mentira: manda um push por sumiço ao aluno elegível, não repete no
 * mesmo dia nem no seguinte, volta a mandar depois de um novo registro e um novo sumiço, libera a reserva quando o envio falha
 * e deixa de fora quem não é elegível. O dia é o parâmetro de {@code rodar}; cada teste afirma só sobre os tokens e alunos que
 * criou (a rotina varre todas as consultorias do banco compartilhado). Nomes fictícios.
 */
@AutoConfigureMockMvc
class ReengajamentoAutomaticoIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RotinaDeReengajamento rotina;
    @Autowired private ContaLocalRepositorio contas;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;

    /** Um aluno com acesso, pasta vigente, treino publicado nela e aparelho registrado. */
    private record Aluno(UUID id, JsonNode login, String token, ApiDeTeste.TreinoDeTeste treino, String versaoId) { }

    @BeforeEach
    void preparar() throws Exception {
        EXPO.zerar();
        EXPO.modo(ExpoFalso.Modo.OK);
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private void ligar(JsonNode treinador, int dias) throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("ligado", true);
        corpo.put("dias", dias);
        corpo.put("texto", TextoDoReengajamento.PADRAO);
        corpo.put("versao", null);
        api.put("/reengajamento/configuracao", treinador, corpo, 200);
    }

    private Aluno aluno(JsonNode treinador, String nome, boolean comPasta) throws Exception {
        return aluno(treinador, nome, comPasta, hoje.plusDays(40));
    }

    /** {@code fim} nulo = pasta sem data de fim. */
    private Aluno aluno(JsonNode treinador, String nome, boolean comPasta, LocalDate fim) throws Exception {
        UUID id = UUID.fromString(api.post("/alunos", treinador, Map.of("nome", nome), 200).path("id").asString());
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        Map<String, Object> plano = new HashMap<>(Map.of("titulo", "Treino fictício"));
        if (comPasta) {
            Map<String, Object> corpoPasta = new HashMap<>(Map.of("titulo", "Pasta fictícia", "inicio", hoje.minusDays(40)));
            corpoPasta.put("fim", fim);
            String pasta = api.post("/alunos/" + id + "/pastas", treinador, corpoPasta, 200).path("id").asString();
            plano.put("pastaId", pasta);
        }
        JsonNode criado = api.post("/alunos/" + id + "/planos-treino", treinador, plano, 200);
        String planoId = criado.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + planoId + "/rascunho", treinador,
                ApiDeTeste.rascunho("Treino fictício", treino.conteudo(), criado.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + planoId + "/publicar", treinador,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        JsonNode login = api.convidarEEntrar(treinador, id);
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        api.put("/aluno/push-token", login, Map.of("token", token, "plataforma", "ANDROID"), 204);
        String versaoId = api.get("/aluno/painel", login, 200).path("treino").path("versaoId").asString();
        return new Aluno(id, login, token, treino, versaoId);
    }

    private void registrar(Aluno a, LocalDate data) throws Exception {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", a.versaoId());
        r.put("sessaoUid", a.treino().sessaoUid().toString());
        r.put("exercicioUid", a.treino().exercicioUid().toString());
        r.put("serieUid", a.treino().wsUid().toString());
        r.put("data", data.toString());
        r.put("carga", "50");
        r.put("repeticoes", 8);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        JsonNode resposta = api.post("/aluno/execucoes/lote", a.login(), Map.of("registros", List.of(r)), 200);
        assertThat(resposta.path("resultados").get(0).path("situacao").asString()).isEqualTo("ACEITO");
    }

    /** As mensagens que o Expo recebeu para este token. */
    private List<JsonNode> mensagensPara(Aluno a) {
        return EXPO.chamadas().stream().flatMap(c -> {
            JsonNode lista = json.readTree(c.corpo());
            List<JsonNode> minhas = new java.util.ArrayList<>();
            lista.forEach(m -> {
                if (a.token().equals(m.path("to").asString())) {
                    minhas.add(m);
                }
            });
            return minhas.stream();
        }).toList();
    }

    private List<LocalDate> avisos(Aluno a) {
        return jdbc.queryForList("select ultimo_registro from reengajamento_aviso where aluno_id = ? order by ultimo_registro",
                LocalDate.class, a.id());
    }

    private String nomeDaConsultoria(JsonNode treinador) {
        return jdbc.queryForObject("select c.nome from consultoria c join usuario u on u.consultoria_id = c.id where u.id = ?::uuid",
                String.class, treinador.path("usuario").path("id").asString());
    }

    @Test
    void mandaUmPorSumicoNaoRepeteEVoltaAMandarDepoisDeNovoSumico() throws Exception {
        ligar(admin, 7);
        Aluno ana = aluno(admin, "Ana Fictícia Reeng", true);
        LocalDate primeiro = hoje.minusDays(30);
        registrar(ana, primeiro);

        rotina.rodar(primeiro.plusDays(7)); // 7 dias ainda não é "mais de 7"
        assertThat(mensagensPara(ana)).isEmpty();

        rotina.rodar(primeiro.plusDays(8));
        List<JsonNode> enviadas = mensagensPara(ana);
        assertThat(enviadas).hasSize(1);
        assertThat(enviadas.get(0).path("title").asString()).isEqualTo("Hora de voltar ao treino");
        assertThat(enviadas.get(0).path("data").path("tipo").asString()).isEqualTo("treino");
        assertThat(enviadas.get(0).path("body").asString()).isEqualTo(TextoDoReengajamento.montar(TextoDoReengajamento.PADRAO,
                "Ana Fictícia Reeng", nomeDaConsultoria(admin))).startsWith("Oi, Ana!").doesNotContain("Reeng");
        assertThat(avisos(ana)).containsExactly(primeiro);

        // Mesma rodada de novo, no dia seguinte e semanas depois: o mesmo sumiço não repete.
        rotina.rodar(primeiro.plusDays(8));
        rotina.rodar(primeiro.plusDays(9));
        rotina.rodar(primeiro.plusDays(25));
        assertThat(mensagensPara(ana)).hasSize(1);

        // Painel: o aviso deste sumiço aparece no aluno sem registro.
        JsonNode semRegistro = api.get("/painel?dias=7", admin, 200).path("alunosSemRegistro");
        JsonNode linha = null;
        for (JsonNode l : semRegistro) {
            if (l.path("id").asString().equals(ana.id().toString())) {
                linha = l;
            }
        }
        assertThat(linha).isNotNull();
        assertThat(linha.path("avisoEnviadoEm").isNull()).isFalse();
        assertThat(Instant.parse(linha.path("avisoEnviadoEm").asString())).isBeforeOrEqualTo(Instant.now());

        // Registrou de novo e sumiu outra vez: novo aviso.
        registrar(ana, hoje);
        rotina.rodar(hoje.plusDays(3));
        assertThat(mensagensPara(ana)).hasSize(1);
        rotina.rodar(hoje.plusDays(8));
        assertThat(mensagensPara(ana)).hasSize(2);
        assertThat(avisos(ana)).containsExactly(primeiro, hoje);
        // Um item no sino por sumiço avisado, com o texto fixo (sem o nome que vai no push).
        List<String> noSino = jdbc.queryForList("select texto from notificacao where usuario_id = (select usuario_id from aluno "
                + "where id = ?) and tipo = 'REENGAJAMENTO'", String.class, ana.id());
        assertThat(noSino).hasSize(2).allSatisfy(t -> assertThat(t).isEqualTo("Seu treino está esperando. Abra o app."));
        assertThat(jdbc.queryForObject("select count(*) from push_envio where usuario_id = (select usuario_id from aluno where id = ?) "
                + "and tipo = 'REENGAJAMENTO'", Integer.class, ana.id())).as("não passa pela fila").isZero();
    }

    @Test
    void cardioAvulsoAdiaOAvisoDeQuemTreinavaENaoEstreiaQuemNuncaLancouSerie() throws Exception {
        ligar(admin, 7);
        Aluno ana = aluno(admin, "Ana Fictícia Avulso", true);
        Aluno bia = aluno(admin, "Bia Fictícia Avulso", true);
        registrar(ana, hoje.minusDays(30));
        for (Aluno a : List.of(ana, bia)) {
            Map<String, Object> r = Map.of("id", UUID.randomUUID().toString(), "data", hoje.minusDays(20).toString(),
                    "tipo", "ESTEIRA", "duracaoSeg", 1200, "alteradoNoAparelhoEm", Instant.now().toString());
            assertThat(api.post("/aluno/cardios", a.login(), Map.of("registros", List.of(r)), 200)
                    .path("resultados").get(0).path("situacao").asString()).isEqualTo("ACEITO");
        }

        rotina.rodar(hoje.minusDays(15));
        assertThat(mensagensPara(ana)).isEmpty();
        rotina.rodar(hoje.minusDays(12));
        assertThat(mensagensPara(ana)).hasSize(1);
        assertThat(avisos(ana)).containsExactly(hoje.minusDays(20));
        assertThat(mensagensPara(bia)).isEmpty();
    }

    @Test
    void painelSemAvisoDoSumicoAtualTrazNulo() throws Exception {
        Aluno bia = aluno(admin, "Bia Fictícia Reeng", true);
        registrar(bia, hoje.minusDays(20));
        // Aviso de um sumiço antigo (outro último registro) não conta para o atual.
        jdbc.update("insert into reengajamento_aviso (id, consultoria_id, aluno_id, ultimo_registro) "
                + "select ?, consultoria_id, id, ? from aluno where id = ?", UUID.randomUUID(), hoje.minusDays(50), bia.id());
        for (JsonNode l : api.get("/painel?dias=7", admin, 200).path("alunosSemRegistro")) {
            if (l.path("id").asString().equals(bia.id().toString())) {
                assertThat(l.has("avisoEnviadoEm")).isTrue();
                assertThat(l.path("avisoEnviadoEm").isNull()).isTrue();
                return;
            }
        }
        throw new AssertionError("Aluno sem registro não listado.");
    }

    @Test
    void desligadoNaoMandaNemReserva() throws Exception {
        Aluno caio = aluno(admin, "Caio Fictício Reeng", true);
        registrar(caio, hoje.minusDays(30));
        rotina.rodar(hoje);
        assertThat(mensagensPara(caio)).isEmpty();
        assertThat(avisos(caio)).isEmpty();
    }

    @Test
    void pastaVencidaNaoRecebeEPastaQueTerminaHojeRecebe() throws Exception {
        ligar(admin, 7);
        Aluno eva = aluno(admin, "Eva Fictícia Reeng", true); // pasta até hoje + 40
        registrar(eva, hoje.minusDays(30));

        rotina.rodar(hoje.plusDays(41)); // a pasta venceu ontem: não é mais a vigente de verdade
        assertThat(mensagensPara(eva)).isEmpty();
        assertThat(avisos(eva)).isEmpty();

        rotina.rodar(hoje.plusDays(40)); // fim == dia da rodada ainda vale
        assertThat(mensagensPara(eva)).hasSize(1);
    }

    @Test
    void pastaSemFimRecebe() throws Exception {
        ligar(admin, 7);
        Aluno ivo = aluno(admin, "Ivo Fictício Reeng", true, null);
        registrar(ivo, hoje.minusDays(30));
        rotina.rodar(hoje);
        assertThat(mensagensPara(ivo)).hasSize(1);
    }

    @Test
    void consultoriaSuspensaNaoManda() throws Exception {
        ligar(admin, 7);
        Aluno gil = aluno(admin, "Gil Fictício Reeng", true);
        registrar(gil, hoje.minusDays(30));
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, gil.id());
        UUID contratacao = UUID.randomUUID();
        contas.aplicarSeMaisNova(new DireitosLocais(consultoria, contratacao, 1L, "BLOQUEADA", true, null, null,
                "P", "Plano fictício", Map.of(), List.of(), Instant.now()));

        rotina.rodar(hoje);
        assertThat(mensagensPara(gil)).isEmpty();
        assertThat(avisos(gil)).isEmpty();

        // Reativada pela Central (versão maior, ATIVA e liberada): volta a mandar.
        contas.aplicarSeMaisNova(new DireitosLocais(consultoria, contratacao, 2L, "ATIVA", true, null, null,
                "P", "Plano fictício", Map.of(), List.of(), Instant.now()));
        rotina.rodar(hoje);
        assertThat(mensagensPara(gil)).hasSize(1);
    }

    @Test
    void falhaNoEnvioLiberaAReservaETentaNaProximaRodada() throws Exception {
        ligar(admin, 7);
        Aluno davi = aluno(admin, "Davi Fictício Reeng", true);
        registrar(davi, hoje.minusDays(30));
        EXPO.modo(ExpoFalso.Modo.ERRO_500);
        rotina.rodar(hoje);
        assertThat(avisos(davi)).as("reserva liberada").isEmpty();
        assertThat(api.get("/notificacoes/contagem", davi.login(), 200).path("naoLidas").asLong()).as("não chegou, sem item").isZero();

        EXPO.modo(ExpoFalso.Modo.OK);
        rotina.rodar(hoje.plusDays(1));
        assertThat(avisos(davi)).containsExactly(hoje.minusDays(30));
        long aceitas = EXPO.chamadas().stream().filter(c -> c.corpo().contains(davi.token())).count();
        assertThat(aceitas).isEqualTo(2); // a que falhou e a que chegou
    }

    @Test
    void deixaDeForaQuemNaoEElegivel() throws Exception {
        ligar(admin, 7);
        LocalDate antigo = hoje.minusDays(30);
        Aluno nuncaRegistrou = aluno(admin, "Aluno Novo Fictício", true);
        Aluno recente = aluno(admin, "Aluno Recente Fictício", true);
        registrar(recente, hoje.minusDays(2));
        Aluno semPasta = aluno(admin, "Aluno Sem Pasta Fictício", false);
        registrar(semPasta, antigo);
        Aluno semToken = aluno(admin, "Aluno Sem Aparelho Fictício", true);
        registrar(semToken, antigo);
        api.delete("/aluno/push-token", semToken.login(), 204);
        Aluno pausado = aluno(admin, "Aluno Pausado Fictício", true);
        registrar(pausado, antigo);
        jdbc.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'ATRASO' where id = ?", pausado.id());
        Aluno inativo = aluno(admin, "Aluno Inativo Fictício", true);
        registrar(inativo, antigo);
        jdbc.update("update aluno set ativo = false where id = ?", inativo.id());
        Aluno anonimizado = aluno(admin, "Aluno Anonimizado Fictício", true);
        registrar(anonimizado, antigo);
        jdbc.update("update aluno set anonimizado_em = now() where id = ?", anonimizado.id());
        Aluno elegivel = aluno(admin, "Aluno Elegível Fictício", true);
        registrar(elegivel, antigo);

        rotina.rodar(hoje);

        for (Aluno fora : List.of(nuncaRegistrou, recente, semPasta, semToken, pausado, inativo, anonimizado)) {
            assertThat(mensagensPara(fora)).as(fora.id().toString()).isEmpty();
            assertThat(avisos(fora)).isEmpty();
        }
        assertThat(mensagensPara(elegivel)).hasSize(1);
        assertThat(avisos(elegivel)).containsExactly(antigo);
    }

    @Test
    void configuracaoEAvisoDeOutraConsultoriaNaoVazam() throws Exception {
        ligar(admin, 7);
        Aluno daPrimeira = aluno(admin, "Eva Fictícia Reeng", true);
        registrar(daPrimeira, hoje.minusDays(30));
        JsonNode outro = api.novoTreinador(); // não ligou
        Aluno daOutra = aluno(outro, "Fabio Fictício Reeng", true);
        registrar(daOutra, hoje.minusDays(30));

        rotina.rodar(hoje);

        assertThat(mensagensPara(daPrimeira)).hasSize(1);
        assertThat(mensagensPara(daOutra)).isEmpty();
        assertThat(avisos(daOutra)).isEmpty();
        // O painel da outra consultoria não vê o aviso da primeira (nem o aluno dela).
        for (JsonNode l : api.get("/painel?dias=7", outro, 200).path("alunosSemRegistro")) {
            assertThat(l.path("id").asString()).isNotEqualTo(daPrimeira.id().toString());
            assertThat(l.path("avisoEnviadoEm").isNull()).isTrue();
        }
    }
}
