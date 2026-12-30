package br.com.treinos.api.cardio;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Cardio;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Cardio C1-01: lote idempotente, do plano e avulso, remoção, prazo, pasta concluída, isolamento, restrito e nada de XP. */
@AutoConfigureMockMvc
class CardioRegistroIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private CardioService cardios;

    private ApiDeTeste api;
    private JsonNode treinador;
    private JsonNode aluno;
    private UUID alunoId;
    private UUID esteira;
    private String nomeDaEsteira;
    private String pasta;
    private String versaoId;
    private final UUID sessaoUid = UUID.randomUUID();
    private final UUID exercicioUid = UUID.randomUUID();
    private final UUID serie1 = UUID.randomUUID();
    private final UUID serie2 = UUID.randomUUID();
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício do Cardio");
        nomeDaEsteira = "Esteira " + UUID.randomUUID();
        Map<String, Object> exercicio = new LinkedHashMap<>();
        exercicio.put("nome", nomeDaEsteira);
        exercicio.put("modalidade", "CARDIO");
        exercicio.put("tipoDeCardio", "ESTEIRA");
        esteira = UUID.fromString(api.post("/exercicios", treinador, exercicio, 200).get("id").asString());
        pasta = novaPasta("Plano 1");
        publicar(pasta);
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
    }

    @Test
    void painelTrazOTipoDoCardioDoPlano() throws Exception {
        assertThat(api.get("/aluno/painel", aluno, 200).get("tiposDeCardio").get(esteira.toString()).asString())
                .isEqualTo("ESTEIRA");
    }

    @Test
    void doPlanoEUmPorSerieEDiaEReenviarNaoDuplica() throws Exception {
        Instant quando = Instant.now().minusSeconds(600);
        Map<String, Object> r = doPlano(UUID.randomUUID(), serie1, quando);
        assertThat(situacoes(enviar(r))).containsExactly("ACEITO");
        assertThat(situacoes(enviar(r))).containsExactly("IGNORADO_ANTIGO");
        assertThat(contar()).isEqualTo(1);

        // Outro id na mesma chave natural (app reinstalado): atualiza a linha, se for mais novo.
        Map<String, Object> outro = doPlano(UUID.randomUUID(), serie1, quando.plusSeconds(60));
        outro.put("duracaoSeg", 1500);
        assertThat(situacoes(enviar(outro))).containsExactly("ACEITO");
        assertThat(situacoes(enviar(doPlano(UUID.randomUUID(), serie1, quando.minusSeconds(60))))).containsExactly("IGNORADO_ANTIGO");
        assertThat(contar()).isEqualTo(1);

        JsonNode lido = api.get("/aluno/cardios", aluno, 200);
        assertThat(lido).hasSize(1);
        assertThat(lido.get(0).get("id").asString()).isEqualTo(r.get("id"));
        assertThat(lido.get(0).get("duracaoSeg").asInt()).isEqualTo(1500);
        assertThat(lido.get(0).get("distanciaM").asInt()).isEqualTo(3000);
        assertThat(lido.get(0).get("exercicioId").asString()).isEqualTo(esteira.toString());
        assertThat(lido.get(0).get("removido").asBoolean()).isFalse();
    }

    @Test
    void duasSeriesEDoisAvulsosNoDiaEOIdDeOutroRegistroERecusado() throws Exception {
        UUID primeiro = UUID.randomUUID();
        UUID avulso = UUID.randomUUID();
        assertThat(situacoes(enviar(doPlano(primeiro, serie1, Instant.now()), doPlano(UUID.randomUUID(), serie2, Instant.now()),
                avulso(avulso, Instant.now()), avulso(UUID.randomUUID(), Instant.now()))))
                .containsExactly("ACEITO", "ACEITO", "ACEITO", "ACEITO");
        assertThat(contar()).isEqualTo(4);
        assertThat(api.get("/aluno/cardios?de=" + hoje + "&ate=" + hoje, aluno, 200)).hasSize(4);

        Instant depois = Instant.now().plusSeconds(60);
        JsonNode trocas = enviar(doPlano(primeiro, serie2, depois), avulso(primeiro, depois), doPlano(avulso, serie1, depois));
        assertThat(situacoes(trocas)).containsExactly("RECUSADO", "RECUSADO", "RECUSADO");
        assertThat(motivo(trocas, 0)).isEqualTo("Identificador já usado por outro registro.");

        // A data do avulso pode ser corrigida: continua a mesma linha.
        Map<String, Object> ontem = avulso(avulso, depois);
        ontem.put("data", hoje.minusDays(1).toString());
        assertThat(situacoes(enviar(ontem))).containsExactly("ACEITO");
        assertThat(contar()).isEqualTo(4);
    }

    @Test
    void removerODoPlanoTiraSoOCheckDaSerieSemPerderOResto() throws Exception {
        Instant quando = Instant.now().minusSeconds(600);
        Map<String, Object> serie = new LinkedHashMap<>(doPlano(UUID.randomUUID(), serie1, quando));
        serie.put("concluida", true);
        serie.put("observacao", "Observação fictícia");
        api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(serie)), 200);
        enviar(doPlano(UUID.randomUUID(), serie1, quando.plusSeconds(10)));

        Map<String, Object> tira = doPlano(UUID.randomUUID(), serie1, quando.plusSeconds(60));
        tira.put("removido", true);
        assertThat(situacoes(enviar(tira))).containsExactly("ACEITO");

        Map<String, Object> gravada = jdbc.queryForMap("select concluida, observacao from execucao_serie where aluno_id = ?", alunoId);
        assertThat(gravada.get("concluida")).isEqualTo(false);
        assertThat(gravada.get("observacao")).isEqualTo("Observação fictícia");
    }

    @Test
    void removerSoMarcaEOReenvioAntigoNaoRessuscita() throws Exception {
        Instant quando = Instant.now().minusSeconds(600);
        UUID id = UUID.randomUUID();
        Map<String, Object> plano = doPlano(UUID.randomUUID(), serie1, quando);
        Map<String, Object> solto = avulso(id, quando);
        enviar(plano, solto);

        Map<String, Object> tiraPlano = doPlano(UUID.randomUUID(), serie1, quando.plusSeconds(60));
        tiraPlano.put("removido", true);
        Map<String, Object> tiraAvulso = avulso(id, quando.plusSeconds(60));
        tiraAvulso.put("removido", true);
        assertThat(situacoes(enviar(tiraPlano, tiraAvulso))).containsExactly("ACEITO", "ACEITO");
        assertThat(situacoes(enviar(tiraPlano, plano, solto))).containsExactly("IGNORADO_ANTIGO", "IGNORADO_ANTIGO", "IGNORADO_ANTIGO");
        assertThat(contar()).isEqualTo(2);
        assertThat(api.get("/aluno/cardios", aluno, 200)).isEmpty();

        // Nunca recebido: aceito sem gravar, mesmo fora do prazo.
        Map<String, Object> fantasma = avulso(UUID.randomUUID(), quando);
        fantasma.put("removido", true);
        fantasma.put("data", hoje.minusDays(90).toString());
        Map<String, Object> fantasmaDoPlano = doPlano(UUID.randomUUID(), serie2, quando);
        fantasmaDoPlano.put("removido", true);
        assertThat(situacoes(enviar(fantasma, fantasmaDoPlano))).containsExactly("ACEITO", "ACEITO");
        assertThat(contar()).isEqualTo(2);
    }

    @Test
    void registroRuimViraRecusadoSemDerrubarOLoteEATravaGravaNulo() throws Exception {
        Map<String, Object> curto = avulso(UUID.randomUUID(), Instant.now());
        curto.put("duracaoSeg", 5);
        Map<String, Object> estranho = avulso(UUID.randomUUID(), Instant.now());
        estranho.put("tipo", "PATINS");
        Map<String, Object> meio = avulso(UUID.randomUUID(), Instant.now());
        meio.put("serieUid", serie1.toString());
        Map<String, Object> velho = avulso(UUID.randomUUID(), Instant.now());
        velho.put("data", hoje.minusDays(61).toString());
        Map<String, Object> futuro = avulso(UUID.randomUUID(), Instant.now());
        futuro.put("data", hoje.plusDays(1).toString());
        Map<String, Object> noLimite = avulso(UUID.randomUUID(), Instant.now());
        noLimite.put("data", hoje.minusDays(60).toString());
        Map<String, Object> outroExercicio = doPlano(UUID.randomUUID(), serie1, Instant.now());
        outroExercicio.put("exercicioId", UUID.randomUUID().toString());
        Map<String, Object> serieErrada = doPlano(UUID.randomUUID(), UUID.randomUUID(), Instant.now());
        UUID travado = UUID.randomUUID();
        Map<String, Object> sensivel = avulso(travado, Instant.now());
        sensivel.put("batimentoMedio", 999);
        sensivel.put("calorias", 300);
        sensivel.put("exercicioId", UUID.randomUUID().toString());

        JsonNode resposta = enviar(curto, estranho, meio, velho, futuro, noLimite, outroExercicio, serieErrada, sensivel);
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "ACEITO",
                "RECUSADO", "RECUSADO", "ACEITO");
        assertThat(motivo(resposta, 0)).isEqualTo("O tempo precisa ficar entre 10 segundos e 10 horas.");
        assertThat(motivo(resposta, 2)).isEqualTo("Registro incompleto.");
        assertThat(motivo(resposta, 3)).startsWith("Data fora do período aceito");
        assertThat(motivo(resposta, 4)).startsWith("Data no futuro");
        assertThat(contar()).isEqualTo(2);
        Map<String, Object> linha = jdbc.queryForMap(
                "select batimento_medio, calorias, esforco, exercicio_id from registro_cardio where id = ?", travado);
        assertThat(linha.get("batimento_medio")).isNull();
        assertThat(linha.get("calorias")).isNull();
        assertThat(linha.get("exercicio_id")).isNull(); // id que não é cardio da biblioteca não é guardado
        assertThat(((Number) linha.get("esforco")).intValue()).isEqualTo(6);
    }

    @Test
    void trocaLivrePorOutroCardioEAceita() throws Exception {
        String nome = "Bike " + UUID.randomUUID();
        UUID bike = UUID.fromString(api.post("/exercicios", treinador,
                Map.of("nome", nome, "modalidade", "CARDIO", "tipoDeCardio", "BIKE"), 200).get("id").asString());
        jdbc.update("update consultoria set aluno_troca_livre = true where id = (select consultoria_id from aluno where id = ?)",
                alunoId);
        UUID id = UUID.randomUUID();
        Map<String, Object> r = doPlano(id, serie1, Instant.now());
        r.put("tipo", "BIKE");
        r.put("exercicioId", bike.toString());

        assertThat(situacoes(enviar(r))).containsExactly("ACEITO");
        assertThat(jdbc.queryForObject("select exercicio_id from registro_cardio where id = ?", UUID.class, id)).isEqualTo(bike);
        assertThat(api.get("/alunos/" + alunoId + "/cardios", treinador, 200).get(0).get("exercicioNome").asString()).isEqualTo(nome);
    }

    @Test
    void doPlanoAnteriorEAceitoEMarcadoSoOQueEDoPlano() throws Exception {
        api.post("/pastas/" + pasta + "/finalizar", treinador, Map.of(), 200);
        jdbc.update("update pasta_plano set concluida_em = now() - interval '3 days' where id = ?::uuid", pasta);
        publicar(novaPasta("Plano 2"));

        Map<String, Object> antes = doPlano(UUID.randomUUID(), serie2, Instant.now());
        antes.put("data", hoje.minusDays(4).toString());
        Map<String, Object> depois = doPlano(UUID.randomUUID(), serie1, Instant.now());
        JsonNode resposta = enviar(depois, antes, avulso(UUID.randomUUID(), Instant.now()));
        assertThat(situacoes(resposta)).containsExactly("ACEITO", "ACEITO", "ACEITO");
        assertThat(situacoes(enviar(depois))).containsExactly("IGNORADO_ANTIGO");
        assertThat(jdbc.queryForList("select id::text from registro_cardio where aluno_id = ? and plano_anterior", String.class,
                alunoId)).containsExactly((String) depois.get("id"));
        assertThat(api.get("/alunos/" + alunoId + "/cardios", treinador, 200).valueStream()
                .filter(c -> c.get("planoAnterior").asBoolean()).map(c -> c.get("id").asString()).toList())
                .containsExactly((String) depois.get("id"));
    }

    @Test
    void outroAlunoEOutraConsultoriaNaoAlcancamNada() throws Exception {
        UUID id = UUID.randomUUID();
        enviar(doPlano(UUID.randomUUID(), serie1, Instant.now()), avulso(id, Instant.now()));

        UUID colegaId = api.criarAluno(treinador, "Colega Fictício");
        JsonNode colega = api.convidarEEntrar(treinador, colegaId);
        JsonNode outroTreinador = api.novoTreinador();
        JsonNode deFora = api.convidarEEntrar(outroTreinador, api.criarAluno(outroTreinador, "Aluno de fora"));
        for (JsonNode intruso : List.of(colega, deFora)) {
            Instant depois = Instant.now().plusSeconds(60);
            Map<String, Object> apagar = avulso(id, depois);
            apagar.put("removido", true);
            JsonNode resposta = enviarComo(intruso, List.of(doPlano(UUID.randomUUID(), serie1, depois), avulso(id, depois), apagar));
            assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "RECUSADO");
            assertThat(motivo(resposta, 0)).isEqualTo("Plano não encontrado para este aluno.");
            assertThat(api.get("/aluno/cardios", intruso, 200)).isEmpty();
        }
        assertThat(api.get("/aluno/cardios", aluno, 200)).hasSize(2);
        api.get("/alunos/" + alunoId + "/cardios", outroTreinador, 404);
        api.get("/alunos/" + alunoId + "/cardios", aluno, 403);
    }

    @Test
    void treinadorVeDoPlanoEPorContaPropriaERestritoSemPermissaoSensivel() throws Exception {
        Map<String, Object> solto = avulso(UUID.randomUUID(), Instant.now());
        solto.put("exercicioId", esteira.toString());
        enviar(doPlano(UUID.randomUUID(), serie1, Instant.now().minusSeconds(60)), solto, avulso(UUID.randomUUID(), Instant.now()));
        String url = "/alunos/" + alunoId + "/cardios";

        JsonNode lista = api.get(url, membro(Set.of("REGISTRO_LER", "ALUNO_LER", "ALUNO_SENSIVEL_LER")), 200);
        assertThat(lista).hasSize(3);
        assertThat(lista.valueStream().filter(c -> c.get("doPlano").asBoolean()).toList()).singleElement()
                .satisfies(c -> assertThat(c.get("exercicioNome").asString()).isEqualTo(nomeDaEsteira));
        lista.forEach(c -> {
            assertThat(c.get("restrito").asBoolean()).isFalse();
            assertThat(c.get("esforco").asInt()).isEqualTo(6);
            assertThat(c.get("duracaoSeg").asInt()).isEqualTo(1200);
        });

        api.get(url, membro(Set.of("REGISTRO_LER", "ALUNO_LER")), 200).forEach(c -> {
            assertThat(c.get("restrito").asBoolean()).isTrue();
            assertThat(c.get("esforco").isNull()).isTrue();
            assertThat(c.get("batimentoMedio").isNull()).isTrue();
            assertThat(c.get("duracaoSeg").asInt()).isEqualTo(1200);
        });
        api.get(url, membro(Set.of("ALUNO_LER")), 403);

        // Exportação: traz também o removido e, sem a permissão sensível, sem os três campos.
        jdbc.update("update registro_cardio set removido = true where aluno_id = ?", alunoId);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        var completo = TenantContext.executarComo(consultoria, () -> cardios.completoDoAluno(alunoId));
        assertThat(completo).hasSize(3).allSatisfy(c -> {
            assertThat(c.registro().removido()).isTrue();
            assertThat(c.registro().esforco()).isNull();
        });
    }

    @Test
    void cardioNaoCriaExecucaoSessaoNemXp() throws Exception {
        enviar(avulso(UUID.randomUUID(), Instant.now()), doPlano(UUID.randomUUID(), serie1, Instant.now()));
        for (String tabela : List.of("execucao_serie", "sessao_concluida", "xp_lancamento")) {
            assertThat(jdbc.queryForObject("select count(*) from " + tabela + " where aluno_id = ?", Integer.class, alunoId))
                    .as(tabela).isZero();
        }
    }

    @Test
    void treinadorVeOPedidoDaVersaoExecutadaSoNoDoPlanoEOHistoricoInteiro() throws Exception {
        enviar(doPlano(UUID.randomUUID(), serie1, Instant.now()), avulso(UUID.randomUUID(), Instant.now()));

        JsonNode lista = api.get("/alunos/" + alunoId + "/cardios?de=2000-01-01", treinador, 200);
        assertThat(lista).hasSize(2);
        lista.forEach(c -> {
            if (c.get("doPlano").asBoolean()) {
                assertThat(c.at("/pedido/duracaoSeg").asInt()).isEqualTo(600);
                assertThat(c.at("/pedido/distanciaM").asInt(0)).isZero();
            } else {
                assertThat(c.at("/pedido/duracaoSeg").isMissingNode()).isTrue();
            }
        });
        assertThat(api.get("/aluno/cardios?de=2000-01-01", aluno, 200)).hasSize(2);
        api.get("/aluno/cardios?de=" + hoje.plusDays(1), aluno, 400);
    }

    @Test
    void avulsoGanhaEmblemaDeCardioSemXpEORetroativoEntraVisto() throws Exception {
        Map<String, Object> corrida = avulso(UUID.randomUUID(), Instant.now());
        corrida.put("tipo", "CORRIDA_AO_AR_LIVRE");
        corrida.put("data", hoje.minusDays(10).toString());
        corrida.put("duracaoSeg", 3600);
        corrida.put("distanciaM", 10_000);
        // Bike não conta.
        Map<String, Object> bike = avulso(UUID.randomUUID(), Instant.now());
        bike.put("tipo", "BIKE");
        bike.put("duracaoSeg", 18_000);
        bike.put("distanciaM", 200_000);
        assertThat(situacoes(enviar(corrida, bike))).containsExactly("ACEITO", "ACEITO");

        assertThat(jdbc.queryForList("select tipo from conquista_aluno where aluno_id = ? and visto_em is not null order by tipo",
                String.class, alunoId)).containsExactly("CARDIO_10K", "CARDIO_5K");
        assertThat(jdbc.queryForObject("select count(*) from xp_lancamento where aluno_id = ?", Integer.class, alunoId)).isZero();
        assertThat(jdbc.queryForObject("select xp_total from gamificacao_aluno where aluno_id = ?", Long.class, alunoId)).isZero();
    }

    // ---- Apoio ----

    @Test
    void dataAbsurdaERecusadaEOAvulsoTemTetoPorDia() throws Exception {
        Map<String, Object> antiga = avulso(UUID.randomUUID(), Instant.now());
        antiga.put("data", "1900-01-01");
        antiga.put("removido", true);
        assertThat(enviar(antiga).toString()).contains("RECUSADO", "Data ou horário do aparelho inválido.");

        List<Map<String, Object>> muitos = new java.util.ArrayList<>();
        for (int i = 0; i <= CardioService.AVULSOS_POR_DIA; i++) {
            muitos.add(avulso(UUID.randomUUID(), Instant.now()));
        }
        String resposta = enviar(muitos.toArray(Map[]::new)).toString();
        assertThat(resposta.split("\"ACEITO\"", -1)).hasSize(CardioService.AVULSOS_POR_DIA + 1);
        assertThat(resposta).contains("Limite de cardios avulsos deste dia atingido.");
        // Corrigir um que já existe continua aceito.
        Map<String, Object> correcao = new java.util.HashMap<>(muitos.get(0));
        correcao.put("alteradoNoAparelhoEm", Instant.now().plusSeconds(60).toString());
        assertThat(enviar(correcao).toString()).contains("ACEITO");
    }

    private Map<String, Object> avulso(UUID id, Instant alterado) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("data", hoje.toString());
        r.put("tipo", "ESTEIRA");
        r.put("duracaoSeg", 1200);
        r.put("distanciaM", 3000);
        r.put("esforco", 6);
        r.put("removido", false);
        r.put("alteradoNoAparelhoEm", alterado.toString());
        return r;
    }

    private Map<String, Object> doPlano(UUID id, UUID serieUid, Instant alterado) {
        Map<String, Object> r = avulso(id, alterado);
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", sessaoUid.toString());
        r.put("exercicioUid", exercicioUid.toString());
        r.put("serieUid", serieUid.toString());
        return r;
    }

    @SafeVarargs
    private JsonNode enviar(Map<String, Object>... registros) throws Exception {
        return enviarComo(aluno, List.of(registros));
    }

    private JsonNode enviarComo(JsonNode login, List<Map<String, Object>> registros) throws Exception {
        return api.post("/aluno/cardios", login, Map.of("registros", registros), 200);
    }

    private static List<String> situacoes(JsonNode resposta) {
        return resposta.get("resultados").valueStream().map(r -> r.get("situacao").asString()).toList();
    }

    private static String motivo(JsonNode resposta, int i) {
        return resposta.get("resultados").get(i).get("motivo").asString();
    }

    private int contar() {
        return jdbc.queryForObject("select count(*) from registro_cardio where aluno_id = ?", Integer.class, alunoId);
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private String novaPasta(String titulo) throws Exception {
        return api.post("/alunos/" + alunoId + "/pastas", treinador, Map.of("titulo", titulo,
                "inicio", hoje.minusDays(10).toString(), "fim", hoje.plusDays(10).toString()), 200).get("id").asString();
    }

    private void publicar(String pastaId) throws Exception {
        List<Serie> series = List.of(serie1, serie2).stream()
                .map(uid -> Serie.de(uid, null, null, null, null).comCardio(new Cardio(10, null, null, 2, null))).toList();
        ExercicioPlano exercicio = new ExercicioPlano(exercicioUid, esteira, nomeDaEsteira, "CARDIO", null, null, null, "nenhuma",
                series);
        ConteudoTreino conteudo = new ConteudoTreino("Objetivo fictício", null, List.of(
                new Sessao(sessaoUid, "Segunda - Cardio", 1, "TREINO", null, null, null, List.of(exercicio)),
                new Sessao(UUID.randomUUID(), "Domingo - Off", 7, "DESCANSO", null, null, null, List.of())));
        JsonNode plano = api.post("/alunos/" + alunoId + "/planos-treino", treinador,
                Map.of("titulo", "Plano", "pastaId", pastaId), 200);
        String id = plano.get("plano").get("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano", conteudo, plano.get("plano").get("versao").asLong()), 200);
        api.post("/planos-treino/" + id + "/publicar", treinador,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);
    }
}
