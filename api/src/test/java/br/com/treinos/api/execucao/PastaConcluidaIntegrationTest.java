package br.com.treinos.api.execucao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.planos.liberacao.RotinaDeLiberacaoDePlanos;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Feito no plano anterior (D6 de {@code docs/planos/pedidos-saraiva-01-12.md}, revista em 29/12): o que o aluno fez no plano
 * antigo que ainda estava no aparelho é aceito na versão executada. Com data DEPOIS do dia da conclusão (Brasília) e a pasta
 * já fora de atual, sai marcado para o treinador; a concluída que ainda é a atual (D5) e o que foi feito até o dia da
 * conclusão não marcam. Outro aluno e outra consultoria continuam sem acesso.
 */
@AutoConfigureMockMvc
class PastaConcluidaIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private RotinaDeLiberacaoDePlanos rotina;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;
    private ApiDeTeste.TreinoDeTeste treino;
    private ApiDeTeste.MobilidadeDeTeste mobilidade;
    private String pasta;
    private String versaoTreino;
    private String versaoMobilidade;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício");
        treino = ApiDeTeste.treino();
        mobilidade = ApiDeTeste.mobilidade();
        pasta = novaPasta("Plano 1");
        publicar("planos-treino", pasta, treino.conteudo());
        publicar("planos-mobilidade", pasta, mobilidade.conteudo());
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoTreino = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        versaoMobilidade = api.get("/aluno/mobilidade", aluno, 200).get("mobilidade").get("id").asString();
    }

    @Test
    void concluidaQueAindaEAAtualAceitaTreinoEMobilidade() throws Exception {
        assertThat(api.get("/aluno/mobilidade", aluno, 200).get("pastaConcluidaEm").isNull()).isTrue();
        finalizarHaTresDias();

        // Renovou e a pasta nova ainda está em rascunho: a concluída segue sendo a atual e funcional (D5).
        JsonNode pacote = api.get("/aluno/mobilidade", aluno, 200);
        assertThat(pacote.get("pastaConcluidaEm").isNull()).isFalse();
        assertThat(pacote.get("pastaAtual").asBoolean()).isTrue();
        JsonNode treinos = enviarTreino(aluno, List.of(serie(UUID.randomUUID(), versaoTreino, hoje)));
        assertThat(situacoes(treinos)).containsExactly("ACEITO");
        assertThat(treinos.at("/resultados/0").hasNonNull("codigo")).isFalse();
        assertThat(situacoes(enviarMobilidade(aluno, List.of(item(UUID.randomUUID(), versaoMobilidade, hoje)))))
                .containsExactly("ACEITO");

        // Publicada a nova depois, o que foi feito enquanto a antiga era a atual não ganha a marca.
        publicar("planos-treino", novaPasta("Plano 2"), treino.conteudo());
        assertThat(marcadas("execucao_serie")).isZero();
        assertThat(marcadas("mobilidade_registro")).isZero();
    }

    /**
     * O caso do dono: o aluno fica sem internet, o treinador conclui a pasta e publica outra, o aluno treina no dia seguinte
     * com o plano antigo e só depois a internet volta. Nada se perde, e reenviar não duplica.
     */
    @Test
    void offlineComOPlanoAntigoNadaSePerdeEFicaMarcado() throws Exception {
        finalizarHaTresDias();
        // A pasta nova publica o treino e vira a atual; a mobilidade ativa segue sendo a da pasta concluída.
        publicar("planos-treino", novaPasta("Plano 2"), treino.conteudo());
        String versaoNova = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        assertThat(versaoNova).isNotEqualTo(versaoTreino);
        assertThat(api.get("/aluno/mobilidade", aluno, 200).get("pastaAtual").asBoolean()).isFalse();

        LocalDate diaSeguinte = hoje.minusDays(2);
        UUID serieDepois = UUID.randomUUID();
        List<Map<String, Object>> series = List.of(serie(UUID.randomUUID(), versaoTreino, hoje.minusDays(3)),
                serie(serieDepois, versaoTreino, diaSeguinte));
        List<Map<String, Object>> itens = List.of(item(UUID.randomUUID(), versaoMobilidade, diaSeguinte));
        Map<String, Object> conclusao = conclusao(versaoTreino, diaSeguinte);

        JsonNode treinos = enviarTreino(aluno, series);
        assertThat(situacoes(treinos)).containsExactly("ACEITO", "ACEITO");
        assertThat(treinos.at("/resultados/1").hasNonNull("codigo")).isFalse();
        assertThat(situacoes(enviarMobilidade(aluno, itens))).containsExactly("ACEITO");
        assertThat(situacoes(api.post("/aluno/sessoes-concluidas", aluno, Map.of("registros", List.of(conclusao)), 200)))
                .containsExactly("ACEITO");

        // Na versão que o aluno fez de verdade, e marcado só o que é depois do dia da conclusão.
        assertThat(jdbc.queryForObject("select plano_versao_id::text from execucao_serie where id = ?", String.class, serieDepois))
                .isEqualTo(versaoTreino);
        assertThat(marcadas("execucao_serie")).isEqualTo(1);
        assertThat(marcadas("mobilidade_registro")).isEqualTo(1);
        JsonNode dias = api.get("/alunos/" + alunoId + "/execucoes", treinador, 200);
        assertThat(dias.valueStream().map(d -> d.at("/sessoes/0/planoAnterior").asBoolean()).toList())
                .containsExactly(true, false);
        assertThat(api.get("/alunos/" + alunoId + "/mobilidade/registros", treinador, 200).at("/0/planoAnterior").asBoolean())
                .isTrue();

        // O aparelho reenvia: não duplica nem perde a marca, mesmo depois de uma terceira pasta virar a atual.
        publicar("planos-treino", novaPasta("Plano 3", hoje), treino.conteudo());
        assertThat(situacoes(enviarTreino(aluno, series))).containsExactly("IGNORADO_ANTIGO", "IGNORADO_ANTIGO");
        assertThat(situacoes(enviarTreino(aluno, List.of(serie(serieDepois, versaoTreino, diaSeguinte)))))
                .containsExactly("ACEITO");
        assertThat(situacoes(enviarMobilidade(aluno, itens))).containsExactly("IGNORADO_ANTIGO");
        assertThat(situacoes(api.post("/aluno/sessoes-concluidas", aluno, Map.of("registros", List.of(conclusao)), 200)))
                .containsExactly("IGNORADO_ANTIGO");
        assertThat(jdbc.queryForObject("select count(*) from sessao_concluida where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from mobilidade_registro where aluno_id = ?", Integer.class, alunoId))
                .isEqualTo(1);
        assertThat(marcadas("execucao_serie")).isEqualTo(1);
    }

    /** "Copiar e agendar" com "Finalizar": o treino offline na pasta antiga até a nova começar chega depois da liberação. */
    @Test
    void novaAgendadaMarcaDoDiaEmQueElaComecaEmDiante() throws Exception {
        finalizarHaTresDias();
        String nova = novaPasta("Plano 2", hoje.minusDays(1));
        JsonNode plano = api.post("/alunos/" + alunoId + "/planos-treino", treinador,
                Map.of("titulo", "Plano", "pastaId", nova), 200);
        String id = plano.get("plano").get("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano", treino.conteudo(), plano.get("plano").get("versao").asLong()), 200);
        api.post("/planos-treino/" + id + "/publicar", treinador, Map.of("versao", salvo.get("plano").get("versao").asLong(),
                "confirmarAvisos", true, "liberarEm", hoje.plusDays(1).toString()), 200);
        rotina.rodarNa(jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId),
                hoje.plusDays(1));
        assertThat(api.get("/aluno/mobilidade", aluno, 200).get("pastaAtual").asBoolean()).isFalse();

        // Entre a conclusão e o início da nova: sem marca. Do dia do início em diante: marcado.
        assertThat(situacoes(enviarTreino(aluno, List.of(
                serie(UUID.randomUUID(), versaoTreino, hoje.minusDays(2)),
                serie(UUID.randomUUID(), versaoTreino, hoje.minusDays(1)),
                serie(UUID.randomUUID(), versaoTreino, hoje))))).containsExactly("ACEITO", "ACEITO", "ACEITO");
        assertThat(situacoes(enviarMobilidade(aluno, List.of(
                item(UUID.randomUUID(), versaoMobilidade, hoje.minusDays(2)),
                item(UUID.randomUUID(), versaoMobilidade, hoje.minusDays(1)),
                item(UUID.randomUUID(), versaoMobilidade, hoje))))).containsExactly("ACEITO", "ACEITO", "ACEITO");
        assertThat(marcadas("execucao_serie")).isEqualTo(2);
        assertThat(marcadas("mobilidade_registro")).isEqualTo(2);
    }

    /** A dieta ativa leva a pasta como a mobilidade: de plano anterior (pasta concluída, outra atual), o app mostra a faixa. */
    @Test
    void dietaDePastaConcluidaQueJaNaoEAAtualVemComPastaAtualFalso() throws Exception {
        publicar("planos-dieta", pasta, dieta());
        JsonNode daAtual = api.get("/aluno/dieta", aluno, 200);
        assertThat(daAtual.get("pastaAtual").asBoolean()).isTrue();
        assertThat(daAtual.get("pastaConcluidaEm").isNull()).isTrue();

        // Concluída e ainda a atual (pasta nova em rascunho): sem faixa.
        finalizarHaTresDias();
        String nova = novaPasta("Plano 2");
        assertThat(api.get("/aluno/dieta", aluno, 200).get("pastaAtual").asBoolean()).isTrue();

        // A pasta nova publica só o treino: a dieta que o aluno vê é a da pasta concluída, que já não é a atual.
        publicar("planos-treino", nova, treino.conteudo());
        JsonNode anterior = api.get("/aluno/dieta", aluno, 200);
        assertThat(anterior.get("dieta").isNull()).isFalse();
        assertThat(anterior.get("pastaAtual").asBoolean()).isFalse();
        assertThat(anterior.get("pastaConcluidaEm").isNull()).isFalse();

        // Publicada a dieta da pasta nova, volta a ser a da pasta atual.
        publicar("planos-dieta", nova, dieta());
        JsonNode depois = api.get("/aluno/dieta", aluno, 200);
        assertThat(depois.get("pastaAtual").asBoolean()).isTrue();
        assertThat(depois.get("pastaConcluidaEm").isNull()).isTrue();
    }

    @Test
    void semDietaPublicadaADietaVemNulaENaoPedeFaixa() throws Exception {
        JsonNode semDieta = api.get("/aluno/dieta", aluno, 200);
        assertThat(semDieta.get("dieta").isNull()).isTrue();
        assertThat(semDieta.get("pastaAtual").asBoolean()).isTrue();
    }

    private static ConteudoDieta dieta() {
        return new ConteudoDieta(null, null, null, List.of(new ConteudoDieta.Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new ConteudoDieta.Opcao(UUID.randomUUID(), "A", List.of(new ConteudoDieta.Item(UUID.randomUUID(), null,
                        "Item manual", new BigDecimal("100"), "g", new BigDecimal("100"), BigDecimal.ONE, BigDecimal.TEN,
                        BigDecimal.ZERO, true)))))), List.of(), null, List.of());
    }

    @Test
    void outroAlunoEOutraConsultoriaNaoRegistramNaVersao() throws Exception {
        finalizarHaTresDias();
        publicar("planos-treino", novaPasta("Plano 2"), treino.conteudo());

        JsonNode outroTreinador = api.novoTreinador();
        UUID alunoDeFora = api.criarAluno(outroTreinador, "Aluno de fora");
        JsonNode deFora = api.convidarEEntrar(outroTreinador, alunoDeFora);
        JsonNode colega = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Colega Fictício"));
        assertThat(situacoes(enviarTreino(colega, List.of(serie(UUID.randomUUID(), versaoTreino, hoje)))))
                .containsExactly("RECUSADO");
        assertThat(situacoes(enviarMobilidade(colega, List.of(item(UUID.randomUUID(), versaoMobilidade, hoje)))))
                .containsExactly("RECUSADO");

        JsonNode treinos = enviarTreino(deFora, List.of(serie(UUID.randomUUID(), versaoTreino, hoje.plusDays(1))));
        assertThat(situacoes(treinos)).containsExactly("RECUSADO");
        assertThat(treinos.at("/resultados/0/motivo").asString()).isEqualTo("Plano não encontrado para este aluno.");
        assertThat(treinos.at("/resultados/0").hasNonNull("codigo")).isFalse();
        JsonNode itens = enviarMobilidade(deFora, List.of(item(UUID.randomUUID(), versaoMobilidade, hoje.plusDays(1))));
        assertThat(situacoes(itens)).containsExactly("RECUSADO");
        assertThat(itens.at("/resultados/0/motivo").asString()).isEqualTo("Mobilidade não encontrada para este aluno.");
        assertThat(itens.at("/resultados/0").hasNonNull("codigo")).isFalse();
        api.get("/aluno/pastas/" + pasta, deFora, 404);
    }

    /**
     * Finaliza a pasta e recua a conclusão 3 dias: o servidor não aceita data futura, então o "depois da conclusão" do teste
     * tem de ser um dia que já passou.
     */
    private void finalizarHaTresDias() throws Exception {
        api.post("/pastas/" + pasta + "/finalizar", treinador, Map.of(), 200);
        jdbc.update("update pasta_plano set concluida_em = now() - interval '3 days' where id = ?::uuid", pasta);
    }

    private String novaPasta(String titulo) throws Exception {
        return novaPasta(titulo, hoje.minusDays(10));
    }

    private String novaPasta(String titulo, LocalDate inicio) throws Exception {
        return api.post("/alunos/" + alunoId + "/pastas", treinador, Map.of("titulo", titulo,
                "inicio", inicio.toString(), "fim", hoje.plusDays(10).toString()), 200).get("id").asString();
    }

    private void publicar(String tipo, String pastaId, Object conteudo) throws Exception {
        JsonNode plano = api.post("/alunos/" + alunoId + "/" + tipo, treinador, Map.of("titulo", "Plano", "pastaId", pastaId), 200);
        String id = plano.get("plano").get("id").asString();
        JsonNode salvo = api.put("/" + tipo + "/" + id + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano", conteudo, plano.get("plano").get("versao").asLong()), 200);
        api.post("/" + tipo + "/" + id + "/publicar", treinador,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);
    }

    private Map<String, Object> serie(UUID id, String versao, LocalDate data) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versao);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("exercicioUid", treino.exercicioUid().toString());
        r.put("serieUid", treino.wsUid().toString());
        r.put("data", data.toString());
        r.put("carga", "30");
        r.put("repeticoes", 5);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        return r;
    }

    private Map<String, Object> item(UUID id, String versao, LocalDate data) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versao);
        r.put("secaoUid", mobilidade.secaoUid().toString());
        r.put("itemUid", mobilidade.itemUid().toString());
        r.put("data", data.toString());
        r.put("feito", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        return r;
    }

    private Map<String, Object> conclusao(String versao, LocalDate data) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", versao);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("data", data.toString());
        r.put("concluida", true);
        r.put("resultado", "PARCIAL");
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        return r;
    }

    private int marcadas(String tabela) {
        return jdbc.queryForObject("select count(*) from " + tabela + " where aluno_id = ? and plano_anterior", Integer.class, alunoId);
    }

    private JsonNode enviarTreino(JsonNode login, List<Map<String, Object>> registros) throws Exception {
        return api.post("/aluno/execucoes/lote", login, Map.of("registros", registros), 200);
    }

    private JsonNode enviarMobilidade(JsonNode login, List<Map<String, Object>> registros) throws Exception {
        return api.post("/aluno/mobilidade/registros", login, Map.of("registros", registros), 200);
    }

    private static List<String> situacoes(JsonNode resposta) {
        return resposta.get("resultados").valueStream().map(r -> r.get("situacao").asString()).toList();
    }
}
