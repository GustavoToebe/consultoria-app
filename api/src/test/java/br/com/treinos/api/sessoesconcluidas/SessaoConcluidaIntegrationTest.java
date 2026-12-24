package br.com.treinos.api.sessoesconcluidas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.dieta.ConteudoDieta.Opcao;
import br.com.treinos.api.dieta.ConteudoDieta.Refeicao;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaDtos.RegistroSessaoConcluida;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaDtos.SessaoConcluidaLinha;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Concluir treino": o aluno conclui e reabre sessões do treino. Idempotência, versão de treino publicada do próprio aluno,
 * janela de datas, resultado e duração coerentes, comentário (dado sensível) e isolamento. Só dados fictícios.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class SessaoConcluidaIntegrationTest extends AbstractIntegrationTest {

    private static final String COMENTARIO = "Comentário fictício SEGREDO-ABC-123";
    private static final String NOME = "Nome fictício NOME-XYZ-789";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;
    private ApiDeTeste.TreinoDeTeste treino;
    private String versaoId;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    /** Dias em que o {@code enviar} já marcou uma série do aluno. */
    private final Set<LocalDate> comSerie = new java.util.HashSet<>();

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício");
        treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, alunoId, treino.conteudo());
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = versaoDoTreino(aluno);
    }

    private String versaoDoTreino(JsonNode login) throws Exception {
        return api.get("/aluno/painel", login, 200).get("treino").get("versaoId").asString();
    }

    @Test
    void concluirEReenviarNaoDuplicaEOGetDevolveSoOAceitoComOComentarioDoProprioAluno() throws Exception {
        UUID id = UUID.randomUUID();
        var lote = List.of(registro(id, hoje, true, "COMPLETA", 3600L, COMENTARIO, Instant.now()));

        assertThat(situacoes(enviar(lote))).containsExactly("ACEITO");
        // Reenvio do mesmo registro (a fila do aparelho repete até confirmar): não duplica nem muda nada.
        assertThat(situacoes(enviar(lote))).containsExactly("IGNORADO_ANTIGO");
        assertThat(contar()).isEqualTo(1);

        JsonNode lido = api.get("/aluno/sessoes-concluidas", aluno, 200);
        assertThat(lido.get("totalConcluidos").asLong()).isEqualTo(1);
        assertThat(lido.get("sessoes")).hasSize(1);
        JsonNode s = lido.get("sessoes").get(0);
        assertThat(s.get("planoVersaoId").asString()).isEqualTo(versaoId);
        assertThat(s.get("sessaoUid").asString()).isEqualTo(treino.sessaoUid().toString());
        assertThat(s.get("data").asString()).isEqualTo(hoje.toString());
        assertThat(s.get("concluida").asBoolean()).isTrue();
        assertThat(s.get("resultado").asString()).isEqualTo("COMPLETA");
        assertThat(s.get("duracaoSegundos").asInt()).isEqualTo(3600);
        assertThat(s.get("comentario").asString()).isEqualTo(COMENTARIO);
        // O que o aluno lê leva o id do aparelho (o do "Visto", 0.5) e o nome da sessão, nunca a situação; sem "Visto".
        assertThat(s.get("id").asString()).isEqualTo(id.toString());
        assertThat(s.get("sessaoNome").asString()).isEqualTo("Segunda - Costas");
        assertThat(s.get("vistoEm").isNull()).isTrue();
        assertThat(s.has("situacao")).isFalse();
        // Chave ligada na suíte: o app mostra o recurso.
        assertThat(api.get("/eu", aluno, 200).get("retornoHabilitado").asBoolean()).isTrue();
    }

    @Test
    void oRegistroMaisNovoVenceInclusiveReabrirEOMaisAntigoQueChegaDepoisEIgnorado() throws Exception {
        UUID id = UUID.randomUUID();
        Instant concluiu = Instant.now().minusSeconds(120);
        Instant reabriu = concluiu.plusSeconds(60);

        enviar(List.of(registro(id, hoje, true, "PARCIAL", 1800L, COMENTARIO, concluiu)));
        // Reabrir é o mesmo registro com concluida = false, sem resultado nem duração (é o que o app manda).
        assertThat(situacoes(enviar(List.of(registro(id, hoje, false, null, null, null, reabriu))))).containsExactly("ACEITO");
        assertThat(contar()).isEqualTo(1);
        JsonNode lido = api.get("/aluno/sessoes-concluidas", aluno, 200);
        assertThat(lido.get("totalConcluidos").asLong()).isZero();
        JsonNode s = lido.get("sessoes").get(0);
        assertThat(s.get("concluida").asBoolean()).isFalse();
        assertThat(s.get("resultado").isNull()).isTrue();
        assertThat(s.get("duracaoSegundos").isNull()).isTrue();
        assertThat(s.get("comentario").isNull()).isTrue();

        // A conclusão mais antiga que chega depois não desfaz o "reabrir".
        assertThat(situacoes(enviar(List.of(registro(id, hoje, true, "COMPLETA", null, null, concluiu.plusSeconds(10))))))
                .containsExactly("IGNORADO_ANTIGO");
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0).get("concluida").asBoolean()).isFalse();

        // Concluir de novo, mais novo ainda, com outro id mas a mesma chave natural: atualiza a mesma linha.
        assertThat(situacoes(enviar(List.of(registro(UUID.randomUUID(), hoje, true, "COMPLETA", 2400L, null,
                reabriu.plusSeconds(60)))))).containsExactly("ACEITO");
        assertThat(contar()).isEqualTo(1);
        JsonNode depois = api.get("/aluno/sessoes-concluidas", aluno, 200);
        assertThat(depois.get("totalConcluidos").asLong()).isEqualTo(1);
        assertThat(depois.get("sessoes").get(0).get("resultado").asString()).isEqualTo("COMPLETA");
    }

    @Test
    void cadaRecusaPorRegistroNaoDerrubaOLoteENuncaRepeteOComentarioNemADuracao() throws Exception {
        String segredo = "SEGREDO-DA-RECUSA-777";
        List<Map<String, Object>> lote = new ArrayList<>();
        lote.add(registro(UUID.randomUUID(), hoje, true, "COMPLETA", 3000L, null, Instant.now()));
        // concluída sem resultado, com resultado desconhecido, reaberta com resultado ou com duração
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(1), true, null, 3333L, segredo, Instant.now()));
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(2), true, "TOTAL", 3333L, segredo, Instant.now()));
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(3), false, "COMPLETA", null, segredo, Instant.now()));
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(4), false, null, 3333L, segredo, Instant.now()));
        // duração fora do intervalo
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(5), true, "COMPLETA", 59L, segredo, Instant.now()));
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(6), true, "COMPLETA", 21601L, segredo, Instant.now()));
        // comentário longo demais, data no futuro e antiga, horário do aparelho absurdo
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(7), true, "COMPLETA", 3333L, "x".repeat(1001), Instant.now()));
        // caractere nulo no comentário: o Postgres não o guarda, e isso não pode derrubar o lote
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(9), true, "COMPLETA", 3333L, "a\u0000b " + segredo, Instant.now()));
        lote.add(registro(UUID.randomUUID(), hoje.plusDays(1), true, "COMPLETA", 3333L, segredo, Instant.now()));
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(61), true, "COMPLETA", 3333L, segredo, Instant.now()));
        lote.add(registro(UUID.randomUUID(), hoje.minusDays(8), true, "COMPLETA", 3333L, segredo,
                Instant.now().plusSeconds(3 * 86400L)));

        JsonNode resposta = enviar(lote);
        List<String> situacoes = situacoes(resposta);
        assertThat(situacoes.get(0)).isEqualTo("ACEITO");
        assertThat(situacoes.subList(1, situacoes.size())).hasSize(11).containsOnly("RECUSADO");
        assertThat(contar()).isEqualTo(1);
        // Nem o motivo nem nada na resposta repete o comentário ou a duração que o aluno mandou.
        // A duração (3333) é conferida só nos motivos: os ids aleatórios da resposta podem conter esses dígitos por acaso.
        String motivos = String.join("|", resposta.get("resultados").valueStream()
                .map(r -> r.path("motivo").asString("")).toList());
        assertThat(resposta.toString()).doesNotContain(segredo).doesNotContain("xxxxxxxxxx");
        assertThat(motivos).doesNotContain("3333");
        assertThat(resposta.get("resultados").get(9).get("motivo").asString()).contains("futuro");
    }

    @Test
    void registroIncompletoEVersaoInexistenteSaoRecusados() throws Exception {
        List<Map<String, Object>> lote = new ArrayList<>();
        for (String campo : List.of("id", "planoVersaoId", "sessaoUid", "data", "concluida", "alteradoNoAparelhoEm")) {
            Map<String, Object> r = registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now());
            r.remove(campo);
            lote.add(r);
        }
        Map<String, Object> versaoInexistente = registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now());
        versaoInexistente.put("planoVersaoId", UUID.randomUUID().toString());
        lote.add(versaoInexistente);

        JsonNode resposta = enviar(lote);
        assertThat(situacoes(resposta)).containsOnly("RECUSADO").hasSize(7);
        assertThat(resposta.get("resultados").get(1).get("motivo").asString()).isEqualTo("Registro incompleto.");
        assertThat(resposta.get("resultados").get(6).get("motivo").asString()).contains("não encontrado");
        assertThat(contar()).isZero();
    }

    @Test
    void versaoDeOutroAlunoDeDietaOuDeMobilidadeERecusadaComAMesmaMensagem() throws Exception {
        UUID outroAlunoId = api.criarAluno(treinador, "Outro Aluno Fictício");
        api.publicarTreino(treinador, outroAlunoId, ApiDeTeste.treino().conteudo());
        JsonNode outro = api.convidarEEntrar(treinador, outroAlunoId);
        String versaoDoOutro = versaoDoTreino(outro);

        api.publicarMobilidade(treinador, alunoId, ApiDeTeste.mobilidade().conteudo());
        String versaoDeMobilidade = api.get("/aluno/mobilidade", aluno, 200).get("mobilidade").get("id").asString();
        publicarDieta(alunoId);
        String versaoDeDieta = api.get("/aluno/dieta", aluno, 200).get("dieta").get("id").asString();

        List<Map<String, Object>> lote = new ArrayList<>();
        for (String versao : List.of(versaoDoOutro, versaoDeMobilidade, versaoDeDieta)) {
            Map<String, Object> r = registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now());
            r.put("planoVersaoId", versao);
            lote.add(r);
        }
        JsonNode resposta = enviar(lote);
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "RECUSADO");
        assertThat(resposta.get("resultados").valueStream().map(r -> r.get("motivo").asString()).distinct().toList())
                .containsExactly("Treino não encontrado para este aluno.");
        assertThat(contar()).isZero();
        assertThat(contarDe(outroAlunoId)).isZero();
    }

    @Test
    void sessaoForaDaVersaoERecusadaEGuardadaSemComentarioENinguemLe() throws Exception {
        UUID bom = UUID.randomUUID();
        UUID inexistente = UUID.randomUUID();
        Map<String, Object> ruim = registro(inexistente, hoje, true, "COMPLETA", 3600L, COMENTARIO, Instant.now());
        ruim.put("sessaoUid", UUID.randomUUID().toString());

        JsonNode resposta = enviar(List.of(
                registro(bom, hoje, true, "COMPLETA", null, null, Instant.now()), ruim));
        assertThat(situacoes(resposta)).containsExactly("ACEITO", "RECUSADO");
        assertThat(resposta.get("resultados").get(1).get("motivo").asString()).contains("não existe");
        assertThat(resposta.toString()).doesNotContain("SEGREDO-ABC-123");

        // Guardada como RECUSADO (a versão é imutável, então é permanente), sem resultado, duração nem comentário.
        Map<String, Object> linha = jdbc.queryForMap("select concluida, resultado, duracao_segundos, comentario, motivo "
                + "from sessao_concluida where id = ?", inexistente);
        assertThat(linha.get("concluida")).isEqualTo(false);
        assertThat(linha.get("resultado")).isNull();
        assertThat(linha.get("duracao_segundos")).isNull();
        assertThat(linha.get("comentario")).isNull();
        assertThat(jdbc.queryForObject("select situacao from sessao_concluida where id = ?", String.class, inexistente))
                .isEqualTo("RECUSADO");
        // Ninguém lê o recusado.
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes")).hasSize(1);
        assertThat(api.get("/alunos/" + alunoId + "/sessoes-concluidas", treinador, 200).get("sessoes")).hasSize(1);
    }

    @Test
    void janelaDeDatasHojeESessentaDiasAtrasAceitosAmanhaE61DiasRecusados() throws Exception {
        JsonNode resposta = enviar(List.of(
                registro(UUID.randomUUID(), hoje.plusDays(1), true, "COMPLETA", null, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(61), true, "COMPLETA", null, null, Instant.now()),
                registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(60), true, "COMPLETA", null, null, Instant.now())));
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "ACEITO", "ACEITO");
        assertThat(contar()).isEqualTo(2);
    }

    @Test
    void duracaoDe60A21600SegundosVale59E21601SaoRecusadasEAusenteVale() throws Exception {
        JsonNode resposta = enviar(List.of(
                registro(UUID.randomUUID(), hoje.minusDays(1), true, "COMPLETA", 59L, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(2), true, "COMPLETA", 21601L, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(3), true, "COMPLETA", 60L, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(4), true, "PARCIAL", 21600L, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(5), true, "PARCIAL", null, null, Instant.now())));
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "ACEITO", "ACEITO", "ACEITO");
        assertThat(jdbc.queryForList("select duracao_segundos from sessao_concluida where aluno_id = ? and duracao_segundos is not null "
                + "order by duracao_segundos", Integer.class, alunoId)).containsExactly(60, 21600);
    }

    @Test
    void comentarioDe1000CaracteresVale1001ERecusadoEBrancoViraNulo() throws Exception {
        UUID branco = UUID.randomUUID();
        UUID comEspacos = UUID.randomUUID();
        JsonNode resposta = enviar(List.of(
                registro(UUID.randomUUID(), hoje.minusDays(1), true, "COMPLETA", null, "a".repeat(1001), Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(2), true, "COMPLETA", null, "a".repeat(1000), Instant.now()),
                registro(branco, hoje.minusDays(3), true, "COMPLETA", null, "   \n  ", Instant.now()),
                // O limite é contado depois do strip: 1000 letras com espaços em volta cabem.
                registro(comEspacos, hoje.minusDays(4), true, "COMPLETA", null, "  " + "b".repeat(1000) + "  ", Instant.now())));
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "ACEITO", "ACEITO", "ACEITO");
        assertThat(jdbc.queryForObject("select comentario from sessao_concluida where id = ?", String.class, branco)).isNull();
        assertThat(jdbc.queryForObject("select comentario from sessao_concluida where id = ?", String.class, comEspacos))
                .isEqualTo("b".repeat(1000));
    }

    @Test
    void totalConcluidosContaSoAsConcluidasEInclusiveAsForaDoPeriodo() throws Exception {
        enviar(List.of(
                registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(1), true, "PARCIAL", null, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(2), false, null, null, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(40), true, "COMPLETA", null, null, Instant.now())));

        // Padrão: 13 dias para trás. A de 40 dias não aparece na lista, mas conta no total.
        JsonNode padrao = api.get("/aluno/sessoes-concluidas", aluno, 200);
        assertThat(padrao.get("sessoes")).hasSize(3);
        assertThat(padrao.get("totalConcluidos").asLong()).isEqualTo(3);
        JsonNode curto = api.get("/aluno/sessoes-concluidas?de=" + hoje + "&ate=" + hoje, aluno, 200);
        assertThat(curto.get("sessoes")).hasSize(1);
        assertThat(curto.get("totalConcluidos").asLong()).isEqualTo(3);
        assertThat(api.get("/aluno/sessoes-concluidas?de=" + hoje.minusDays(50) + "&ate=" + hoje, aluno, 200).get("sessoes"))
                .hasSize(4);
        // Do mais novo para o mais antigo.
        assertThat(padrao.get("sessoes").get(0).get("data").asString()).isEqualTo(hoje.toString());

        api.get("/aluno/sessoes-concluidas?de=" + hoje.minusDays(400) + "&ate=" + hoje, aluno, 400);
        api.get("/aluno/sessoes-concluidas?de=" + hoje.minusDays(366) + "&ate=" + hoje, aluno, 200);
        api.get("/aluno/sessoes-concluidas?de=" + hoje + "&ate=" + hoje.minusDays(1), aluno, 400);
    }

    @Test
    void idDeOutroAlunoERecusadoEORegistroDeLeNaoMuda() throws Exception {
        UUID outroAlunoId = api.criarAluno(treinador, "Outro Aluno Fictício");
        ApiDeTeste.TreinoDeTeste treinoDoOutro = ApiDeTeste.treino();
        api.publicarTreino(treinador, outroAlunoId, treinoDoOutro.conteudo());
        JsonNode outro = api.convidarEEntrar(treinador, outroAlunoId);
        // Sessão do outro aluno: o uid vem do painel dele.
        JsonNode painel = api.get("/aluno/painel", outro, 200).get("treino");
        String versaoDoOutro = painel.get("versaoId").asString();
        String sessaoDoOutro = painel.get("conteudo").get("sessoes").get(0).get("uid").asString();
        api.marcarSerie(outro, versaoDoOutro, treinoDoOutro, hoje);

        UUID idDoOutro = UUID.randomUUID();
        Map<String, Object> deB = registro(idDoOutro, hoje, true, "COMPLETA", 3000L, COMENTARIO, Instant.now().minusSeconds(20));
        deB.put("planoVersaoId", versaoDoOutro);
        deB.put("sessaoUid", sessaoDoOutro);
        assertThat(situacoes(api.post("/aluno/sessoes-concluidas", outro, Map.of("registros", List.of(deB)), 200)))
                .containsExactly("ACEITO");

        JsonNode colisao = enviar(List.of(registro(idDoOutro, hoje, false, null, null, null, Instant.now())));
        assertThat(situacoes(colisao)).containsExactly("RECUSADO");
        assertThat(colisao.get("resultados").get(0).get("motivo").asString()).contains("já usado");

        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes")).isEmpty();
        JsonNode doOutro = api.get("/aluno/sessoes-concluidas", outro, 200);
        assertThat(doOutro.get("sessoes")).hasSize(1);
        assertThat(doOutro.get("sessoes").get(0).get("concluida").asBoolean()).isTrue();
        assertThat(doOutro.get("totalConcluidos").asLong()).isEqualTo(1);
    }

    @Test
    void treinadorSemAlunoSensivelLerNaoVeOComentarioEComEleVe() throws Exception {
        enviar(List.of(registro(UUID.randomUUID(), hoje, true, "COMPLETA", 3000L, COMENTARIO, Instant.now())));
        String url = "/alunos/" + alunoId + "/sessoes-concluidas";

        JsonNode semSensivel = api.get(url, membro(Set.of("REGISTRO_LER", "ALUNO_LER")), 200);
        assertThat(semSensivel.toString()).doesNotContain("SEGREDO-ABC-123");
        assertThat(semSensivel.get("totalConcluidos").asLong()).isEqualTo(1);
        JsonNode linha = semSensivel.get("sessoes").get(0);
        assertThat(linha.get("comentario").isNull()).isTrue();
        assertThat(linha.get("restrito").asBoolean()).isTrue();
        // O resto da linha continua lá.
        assertThat(linha.get("resultado").asString()).isEqualTo("COMPLETA");
        assertThat(linha.get("duracaoSegundos").asInt()).isEqualTo(3000);

        JsonNode comSensivel = api.get(url, membro(Set.of("REGISTRO_LER", "ALUNO_LER", "ALUNO_SENSIVEL_LER")), 200).get("sessoes").get(0);
        assertThat(comSensivel.get("comentario").asString()).isEqualTo(COMENTARIO);
        assertThat(comSensivel.get("restrito").asBoolean()).isFalse();
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0).get("restrito").asBoolean()).isFalse();
        assertThat(api.get(url, treinador, 200).get("sessoes").get(0).get("comentario").asString()).isEqualTo(COMENTARIO);
        // Sem REGISTRO_LER nem isso.
        api.get(url, membro(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER")), 403);
    }

    @Test
    void outraConsultoriaRecebe404ESoOAlunoGravaETreinadorNaoUsaARotaDoAluno() throws Exception {
        JsonNode deOutraConsultoria = api.novoTreinador();
        api.get("/alunos/" + alunoId + "/sessoes-concluidas", deOutraConsultoria, 404);
        api.get("/alunos/" + alunoId + "/sessoes-concluidas", null, 401);
        // O aluno não chama a rota do treinador; o treinador não chama a do aluno.
        api.get("/alunos/" + alunoId + "/sessoes-concluidas", aluno, 403);
        api.post("/aluno/sessoes-concluidas", treinador, Map.of("registros", List.of()), 403);
        api.get("/aluno/sessoes-concluidas", treinador, 403);
        api.post("/aluno/sessoes-concluidas", null, Map.of("registros", List.of()), 401);
    }

    @Test
    void loteComMaisDe300RegistrosERecusado() throws Exception {
        List<Map<String, Object>> grande = new ArrayList<>();
        for (int i = 0; i < 301; i++) {
            grande.add(registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now()));
        }
        api.post("/aluno/sessoes-concluidas", aluno, Map.of("registros", grande), 400);
        assertThat(contar()).isZero();
    }

    @Test
    void toStringDosDtosNaoRepeteOComentarioNemADuracao() {
        UUID id = UUID.randomUUID();
        var registro = new RegistroSessaoConcluida(id, id, id, hoje, true, "COMPLETA", 4321L, NOME, Instant.now(), 7L, COMENTARIO, Instant.now());
        var linha = new SessaoConcluidaLinha(id, id, id, "Treino A", hoje, true, "COMPLETA", 4321, NOME, Instant.now(), 7, COMENTARIO, true, 2, null, false, false,
                "Fulano Fictício", true, true, 1L, 3, null);
        var lote = new SessaoConcluidaDtos.LoteSessoesConcluidasRequest(List.of(registro));
        var resposta = new SessaoConcluidaDtos.SessoesConcluidasResponse(1, List.of(linha), null);
        for (Object o : List.of(registro, linha, lote, resposta)) {
            assertThat(o.toString()).doesNotContain("SEGREDO-ABC-123").doesNotContain("NOME-XYZ-789").doesNotContain("4321");
        }
        assertThat(new SessaoConcluidaUpsert.Linha(id, id, id, id, id, hoje, true, "COMPLETA", 4321, NOME, Instant.now(), 7, COMENTARIO, "ACEITO",
                null, Instant.now(), false).toString()).doesNotContain("SEGREDO-ABC-123").doesNotContain("NOME-XYZ-789").doesNotContain("4321");
    }

    @Test
    void nomeInicioEsforcoEComentarioDe1000SaemNaLeituraDoAlunoEDoTreinadorEAAtualizacaoMaisNovaTroca() throws Exception {
        UUID id = UUID.randomUUID();
        // Já em microssegundos: o Postgres arredonda (não trunca) as casas além do micro e a comparação abaixo falhava às vezes.
        Instant inicio = Instant.now().minusSeconds(3600).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        Instant t0 = Instant.now().minusSeconds(120);
        Map<String, Object> r = registro(id, hoje, true, "COMPLETA", 3600L, "c".repeat(1000), t0);
        r.put("nome", "  Treino de pernas  ");
        r.put("inicioEm", inicio.toString());
        r.put("esforco", 8);
        assertThat(situacoes(enviar(List.of(r)))).containsExactly("ACEITO");

        JsonNode s = api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0);
        assertThat(s.get("nome").asString()).isEqualTo("Treino de pernas");
        assertThat(Instant.parse(s.get("inicioEm").asString())).isEqualTo(inicio.truncatedTo(java.time.temporal.ChronoUnit.MICROS));
        assertThat(s.get("esforco").asInt()).isEqualTo(8);
        assertThat(s.get("comentario").asString()).hasSize(1000);
        assertThat(s.get("comNota").asBoolean()).isFalse();
        assertThat(s.get("midias").asInt()).isZero();

        // O treinador sem ALUNO_SENSIVEL_LER vê o nome do treino, a data e a duração; o esforço e o comentário não vêm (restrito).
        JsonNode doTreinador = api.get("/alunos/" + alunoId + "/sessoes-concluidas",
                membro(Set.of("REGISTRO_LER", "ALUNO_LER")), 200).get("sessoes").get(0);
        assertThat(doTreinador.get("nome").asString()).isEqualTo("Treino de pernas");
        assertThat(doTreinador.get("duracaoSegundos").asInt()).isEqualTo(3600);
        assertThat(doTreinador.get("esforco").isNull()).isTrue();
        assertThat(doTreinador.get("comentario").isNull()).isTrue();
        assertThat(doTreinador.get("restrito").asBoolean()).isTrue();
        assertThat(api.get("/alunos/" + alunoId + "/sessoes-concluidas", treinador, 200).get("sessoes").get(0).get("esforco").asInt())
                .isEqualTo(8);

        // Um registro mais novo troca os campos novos; um mais antigo é ignorado.
        Map<String, Object> novo = registro(id, hoje, true, "PARCIAL", 1800L, null, t0.plusSeconds(30));
        novo.put("esforco", 3);
        assertThat(situacoes(enviar(List.of(novo)))).containsExactly("ACEITO");
        JsonNode depois = api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0);
        assertThat(depois.get("nome").isNull()).isTrue();
        assertThat(depois.get("inicioEm").isNull()).isTrue();
        assertThat(depois.get("esforco").asInt()).isEqualTo(3);
        Map<String, Object> velho = registro(id, hoje, true, "COMPLETA", 3000L, null, t0.minusSeconds(30));
        velho.put("esforco", 9);
        assertThat(situacoes(enviar(List.of(velho)))).containsExactly("IGNORADO_ANTIGO");
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0).get("esforco").asInt()).isEqualTo(3);
    }

    @Test
    void nomeEmBrancoViraNuloEEsforcoNuloOuNosLimitesVale() throws Exception {
        UUID branco = UUID.randomUUID();
        Map<String, Object> a = registro(branco, hoje, true, "COMPLETA", null, null, Instant.now());
        a.put("nome", "   ");
        a.put("esforco", 0);
        Map<String, Object> b = registro(UUID.randomUUID(), hoje.minusDays(1), true, "COMPLETA", null, null, Instant.now());
        b.put("esforco", 10);
        b.put("nome", "n".repeat(120));
        assertThat(situacoes(enviar(List.of(a, b)))).containsExactly("ACEITO", "ACEITO");
        assertThat(jdbc.queryForObject("select nome from sessao_concluida where id = ?", String.class, branco)).isNull();
        assertThat(jdbc.queryForObject("select esforco from sessao_concluida where id = ?", Integer.class, branco)).isZero();
    }

    @Test
    void recusasDeNomeEsforcoEInicioTemMotivoFixoESemRepetirOValor() throws Exception {
        String segredo = "SEGREDO-NOME-555";
        Map<String, Object> nomeLongo = registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now());
        nomeLongo.put("nome", segredo + "n".repeat(121));
        Map<String, Object> nomeComNulo = registro(UUID.randomUUID(), hoje.minusDays(1), true, "COMPLETA", null, null, Instant.now());
        nomeComNulo.put("nome", "a\u0000" + segredo);
        Map<String, Object> esforcoAlto = registro(UUID.randomUUID(), hoje.minusDays(2), true, "COMPLETA", null, null, Instant.now());
        esforcoAlto.put("esforco", 11);
        Map<String, Object> esforcoNegativo = registro(UUID.randomUUID(), hoje.minusDays(3), true, "COMPLETA", null, null, Instant.now());
        esforcoNegativo.put("esforco", -1);
        Map<String, Object> inicioFuturo = registro(UUID.randomUUID(), hoje.minusDays(4), true, "COMPLETA", null, null, Instant.now());
        inicioFuturo.put("inicioEm", Instant.now().plusSeconds(600).toString());
        // Dois dias antes da data da sessão: nem o dia dela nem a véspera.
        Map<String, Object> inicioLonge = registro(UUID.randomUUID(), hoje.minusDays(5), true, "COMPLETA", null, null, Instant.now());
        inicioLonge.put("inicioEm", hoje.minusDays(7).atTime(12, 0).atZone(Fuso.BRASILIA).toInstant().toString());
        // Depois do dia da sessão (início de ontem para uma sessão de anteontem).
        Map<String, Object> inicioDepois = registro(UUID.randomUUID(), hoje.minusDays(6), true, "COMPLETA", null, null, Instant.now());
        inicioDepois.put("inicioEm", hoje.minusDays(4).atTime(12, 0).atZone(Fuso.BRASILIA).toInstant().toString());
        // A véspera vale (treino que atravessa a meia-noite) e o dia da sessão também.
        Map<String, Object> vespera = registro(UUID.randomUUID(), hoje.minusDays(8), true, "COMPLETA", null, null, Instant.now());
        vespera.put("inicioEm", hoje.minusDays(9).atTime(23, 30).atZone(Fuso.BRASILIA).toInstant().toString());
        Map<String, Object> mesmoDia = registro(UUID.randomUUID(), hoje.minusDays(9), true, "COMPLETA", null, null, Instant.now());
        mesmoDia.put("inicioEm", hoje.minusDays(9).atTime(7, 0).atZone(Fuso.BRASILIA).toInstant().toString());

        JsonNode resposta = enviar(List.of(nomeLongo, nomeComNulo, esforcoAlto, esforcoNegativo, inicioFuturo, inicioLonge,
                inicioDepois, vespera, mesmoDia));
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO", "RECUSADO",
                "RECUSADO", "ACEITO", "ACEITO");
        assertThat(resposta.get("resultados").get(4).get("motivo").asString()).contains("futuro");
        assertThat(resposta.toString()).doesNotContain(segredo);
        assertThat(contar()).isEqualTo(2);
    }

    @Test
    void comNotaVaiMesmoSemAlunoSensivelLerEMidiasContaSoAsOk() throws Exception {
        UUID id = UUID.randomUUID();
        enviar(List.of(registro(id, hoje, true, "COMPLETA", null, COMENTARIO, Instant.now())));
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0).get("comNota").asBoolean()).isFalse();

        // Nota com texto de um exercício desta sessão e dia.
        UUID notaId = UUID.randomUUID();
        Map<String, Object> nota = new LinkedHashMap<>();
        nota.put("id", notaId.toString());
        nota.put("planoVersaoId", versaoId);
        nota.put("sessaoUid", treino.sessaoUid().toString());
        nota.put("exercicioUid", treino.exercicioUid().toString());
        nota.put("exercicioId", treino.exercicioId().toString());
        nota.put("data", hoje.toString());
        nota.put("texto", "Nota fictícia NOTA-SECRETA-1");
        nota.put("alteradoNoAparelhoEm", Instant.now().toString());
        assertThat(situacoes(api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", List.of(nota)), 200)))
                .containsExactly("ACEITO");

        // Duas mídias OK e uma pendente (a tabela é da onda de mídia; aqui só o contador).
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        for (String situacao : List.of("OK", "OK", "PENDENTE")) {
            jdbc.update("insert into sessao_midia (id, consultoria_id, aluno_id, sessao_concluida_id, tipo, ordem, tamanho, "
                    + "content_type, situacao, objeto_chave) values (?, ?, ?, ?, 'FOTO', 1, 1000, 'image/jpeg', ?, ?)",
                    UUID.randomUUID(), consultoria, alunoId, id, situacao, "chave-ficticia-" + UUID.randomUUID());
        }

        JsonNode doAluno = api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0);
        assertThat(doAluno.get("comNota").asBoolean()).isTrue();
        assertThat(doAluno.get("midias").asInt()).isEqualTo(2);
        JsonNode semSensivel = api.get("/alunos/" + alunoId + "/sessoes-concluidas", membro(Set.of("REGISTRO_LER", "ALUNO_LER")), 200);
        assertThat(semSensivel.get("sessoes").get(0).get("comNota").asBoolean()).isTrue();
        // Restrito: nem a contagem das fotos e do vídeo vem (o app não chama as rotas da mídia, que dariam 403).
        assertThat(semSensivel.get("sessoes").get(0).get("midias").asInt()).isZero();
        assertThat(api.get("/alunos/" + alunoId + "/sessoes-concluidas", treinador, 200).get("sessoes").get(0).get("midias").asInt())
                .isEqualTo(2);
        assertThat(semSensivel.toString()).doesNotContain("NOTA-SECRETA-1");

        // Nota apagada: deixa de contar.
        nota.put("texto", null);
        nota.put("alteradoNoAparelhoEm", Instant.now().plusSeconds(5).toString());
        api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", List.of(nota)), 200);
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0).get("comNota").asBoolean()).isFalse();
    }

    // ---- "Visto" da nota (decisão do Gustavo, 30/11): o treinador com ALUNO_SENSIVEL_LER abre o treino e o aluno vê "Visto" ----

    @Test
    void notasVistasSoComSensivelIdempotenteSoDasNotasDaSessaoEOAlunoVeSoAsProprias(CapturedOutput saida) throws Exception {
        UUID sessao = UUID.randomUUID();
        enviar(List.of(registro(sessao, hoje, true, "COMPLETA", 3000L, COMENTARIO, Instant.now())));
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        jdbc.update("insert into regra_de_atencao (id, consultoria_id, tipo, ativa) values (gen_random_uuid(), ?, 'NOTA_NO_TREINO', true)",
                consultoria);
        Instant t0 = Instant.now().minusSeconds(60);
        UUID notaId = UUID.randomUUID();
        enviarNota(notaId, hoje, "Nota fictícia NOTA-SECRETA-1", t0);
        // Nota de outro dia (outra sessão): não é marcada pelo treino de hoje.
        UUID deOntem = UUID.randomUUID();
        enviarNota(deOntem, hoje.minusDays(1), "Nota fictícia NOTA-SECRETA-2", t0);
        String visto = "/alunos/" + alunoId + "/sessoes-concluidas/" + sessao + "/notas/visto";

        // Modo restrito não conta como "abriu": 403 e nada muda. Sem REGISTRO_LER, também 403.
        api.put(visto, membro(Set.of("REGISTRO_LER", "ALUNO_LER")), Map.of(), 403);
        api.put(visto, membro(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER")), Map.of(), 403);
        assertThat(vistoDaNota(notaId)).isNull();

        // Outra consultoria, outro aluno no caminho e sessão inexistente: 404; o aluno não usa a rota do treinador.
        api.put(visto, api.novoTreinador(), Map.of(), 404);
        UUID outroAlunoId = api.criarAluno(treinador, "Outro Aluno Fictício");
        api.publicarTreino(treinador, outroAlunoId, ApiDeTeste.treino().conteudo());
        JsonNode outro = api.convidarEEntrar(treinador, outroAlunoId);
        api.put("/alunos/" + outroAlunoId + "/sessoes-concluidas/" + sessao + "/notas/visto", treinador, Map.of(), 404);
        api.put("/alunos/" + alunoId + "/sessoes-concluidas/" + UUID.randomUUID() + "/notas/visto", treinador, Map.of(), 404);
        api.put(visto, aluno, Map.of(), 403);
        api.put(visto, null, Map.of(), 401);
        assertThat(vistoDaNota(notaId)).isNull();

        // Quem lê o texto marca; repetir não muda o instante; a nota de ontem fica sem marca; o aviso da regra também fica visto.
        api.put(visto, membro(Set.of("REGISTRO_LER", "ALUNO_LER", "ALUNO_SENSIVEL_LER")), Map.of(), 204);
        String primeiro = vistoDaNota(notaId);
        assertThat(primeiro).isNotNull();
        api.put(visto, treinador, Map.of(), 204);
        assertThat(vistoDaNota(notaId)).isEqualTo(primeiro);
        assertThat(vistoDaNota(deOntem)).isNull();
        assertThat(jdbc.queryForObject("select count(*) from aviso_nota_no_treino where nota_id = ? and visto_em is not null",
                Integer.class, notaId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from aviso_nota_no_treino where nota_id = ? and visto_em is null",
                Integer.class, deOntem)).isEqualTo(1);

        // O outro aluno não vê as notas (nem o "Visto") deste.
        assertThat(api.get("/aluno/notas-de-exercicio?de=" + hoje.minusDays(2) + "&ate=" + hoje, outro, 200).get("notas")).isEmpty();

        // Reenvio com o mesmo texto mantém o "Visto"; texto novo zera (o treinador ainda não leu a versão nova).
        enviarNota(notaId, hoje, "Nota fictícia NOTA-SECRETA-1", t0.plusSeconds(5));
        assertThat(vistoDaNota(notaId)).isEqualTo(primeiro);
        enviarNota(notaId, hoje, "Nota fictícia NOTA-SECRETA-3", t0.plusSeconds(10));
        assertThat(vistoDaNota(notaId)).isNull();

        // O texto da nota e do comentário nunca vai ao log.
        assertThat(saida.getAll()).doesNotContain("NOTA-SECRETA").doesNotContain("SEGREDO-ABC-123");
    }

    private void enviarNota(UUID id, LocalDate data, String texto, Instant quando) throws Exception {
        Map<String, Object> nota = new LinkedHashMap<>();
        nota.put("id", id.toString());
        nota.put("planoVersaoId", versaoId);
        nota.put("sessaoUid", treino.sessaoUid().toString());
        nota.put("exercicioUid", treino.exercicioUid().toString());
        nota.put("exercicioId", treino.exercicioId().toString());
        nota.put("data", data.toString());
        nota.put("texto", texto);
        nota.put("alteradoNoAparelhoEm", quando.toString());
        assertThat(situacoes(api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", List.of(nota)), 200)))
                .containsExactly("ACEITO");
    }

    /** O "vistoEm" da nota como o próprio aluno lê ({@code GET /aluno/notas-de-exercicio}); nulo se não viu. */
    private String vistoDaNota(UUID notaId) throws Exception {
        JsonNode notas = api.get("/aluno/notas-de-exercicio?de=" + hoje.minusDays(2) + "&ate=" + hoje, aluno, 200).get("notas");
        JsonNode n = notas.valueStream().filter(x -> x.get("id").asString().equals(notaId.toString())).findFirst().orElseThrow();
        return n.get("vistoEm").isNull() ? null : n.get("vistoEm").asString();
    }

    // ---- concluir exige pelo menos uma série marcada (21/12) ----

    @Test
    void concluirSemNenhumaSerieERecusadoComCodigoEMotivoFixosENaoGrava() throws Exception {
        UUID id = UUID.randomUUID();
        for (String resultado : List.of("COMPLETA", "PARCIAL")) {
            JsonNode resposta = enviarSemMarcarSerie(List.of(registro(id, hoje, true, resultado, 3000L, COMENTARIO, Instant.now())));
            JsonNode r = resposta.get("resultados").get(0);
            assertThat(r.get("situacao").asString()).isEqualTo("RECUSADO");
            assertThat(r.get("codigo").asString()).isEqualTo("SEM_SERIES_MARCADAS");
            assertThat(r.get("motivo").asString()).isEqualTo("Marque pelo menos uma série para concluir o treino.");
            assertThat(resposta.toString()).doesNotContain("SEGREDO-ABC-123");
        }
        assertThat(contar()).isZero();
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("totalConcluidos").asLong()).isZero();
    }

    @Test
    void comSerieMarcadaAntesOuNaMesmaSincronizacaoAConclusaoEAceita() throws Exception {
        // "Lote anterior": a série já está gravada quando a conclusão chega, e a recusa de antes não foi guardada.
        UUID id = UUID.randomUUID();
        Map<String, Object> conclusao = registro(id, hoje, true, "COMPLETA", null, null, Instant.now());
        assertThat(situacoes(enviarSemMarcarSerie(List.of(conclusao)))).containsExactly("RECUSADO");
        enviarSerie(UUID.randomUUID(), hoje, true, Instant.now());
        assertThat(situacoes(enviarSemMarcarSerie(List.of(conclusao)))).containsExactly("ACEITO");
        // Mesma sincronização do app: série e conclusão em sequência, cada uma na sua rota, e mais de um dia no lote.
        LocalDate ontem = hoje.minusDays(1);
        enviarSerie(UUID.randomUUID(), ontem, true, Instant.now());
        JsonNode resposta = enviarSemMarcarSerie(List.of(
                registro(UUID.randomUUID(), ontem, true, "PARCIAL", null, null, Instant.now()),
                registro(UUID.randomUUID(), hoje.minusDays(2), true, "COMPLETA", null, null, Instant.now())));
        assertThat(situacoes(resposta)).containsExactly("ACEITO", "RECUSADO");
        assertThat(resposta.get("resultados").get(1).get("codigo").asString()).isEqualTo("SEM_SERIES_MARCADAS");
        assertThat(resposta.get("resultados").get(0).path("codigo").isNull() || resposta.get("resultados").get(0).path("codigo").isMissingNode())
                .isTrue();
        assertThat(contar()).isEqualTo(2);
    }

    @Test
    void serieSoDesmarcadaOuDeOutroDiaOuDeOutroAlunoNaoContaEReabrirNaoPedeSerie() throws Exception {
        // Só desmarcada.
        enviarSerie(UUID.randomUUID(), hoje, false, Instant.now());
        assertThat(situacoes(enviarSemMarcarSerie(List.of(registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now())))))
                .containsExactly("RECUSADO");
        // Marcada e depois desmarcada (a mais nova vence): volta a não valer.
        LocalDate ontem = hoje.minusDays(1);
        UUID serie = UUID.randomUUID();
        Instant t0 = Instant.now().minusSeconds(120);
        enviarSerie(serie, ontem, true, t0);
        enviarSerie(serie, ontem, false, t0.plusSeconds(30));
        assertThat(situacoes(enviarSemMarcarSerie(List.of(registro(UUID.randomUUID(), ontem, true, "COMPLETA", null, null, Instant.now())))))
                .containsExactly("RECUSADO");
        // Série de outro dia não vale para o dia da conclusão, e a de outro aluno da mesma consultoria também não.
        UUID outroAlunoId = api.criarAluno(treinador, "Outro Aluno Fictício");
        ApiDeTeste.TreinoDeTeste treinoDoOutro = ApiDeTeste.treino();
        api.publicarTreino(treinador, outroAlunoId, treinoDoOutro.conteudo());
        JsonNode outro = api.convidarEEntrar(treinador, outroAlunoId);
        api.marcarSerie(outro, versaoDoTreino(outro), treinoDoOutro, hoje.minusDays(3));
        api.marcarSerie(aluno, versaoId, treino, hoje.minusDays(4));
        assertThat(situacoes(enviarSemMarcarSerie(List.of(
                registro(UUID.randomUUID(), hoje.minusDays(3), true, "COMPLETA", null, null, Instant.now())))))
                .containsExactly("RECUSADO");
        assertThat(contar()).isZero();
        assertThat(contarDe(outroAlunoId)).isZero();
        // Reabrir nunca pede série: nem o treino que nunca foi concluído, nem o já aceito.
        UUID aceito = UUID.randomUUID();
        Instant concluiu = Instant.now().minusSeconds(60);
        assertThat(situacoes(enviar(List.of(registro(aceito, hoje.minusDays(6), true, "COMPLETA", null, null, concluiu)))))
                .containsExactly("ACEITO");
        assertThat(situacoes(enviarSemMarcarSerie(List.of(
                registro(UUID.randomUUID(), hoje.minusDays(5), false, null, null, null, Instant.now()),
                registro(aceito, hoje.minusDays(6), false, null, null, null, concluiu.plusSeconds(30))))))
                .containsExactly("ACEITO", "ACEITO");
    }

    @Test
    void sessaoSoDeGuiaConcluiSemSerieMasSessaoComSerieDeTrabalhoContinuaExigindo() throws Exception {
        UUID outroAlunoId = api.criarAluno(treinador, "Aluno do Aquecimento Fictício");
        ApiDeTeste.TreinoDeTeste comTrabalho = ApiDeTeste.treino();
        UUID guiaUid = UUID.randomUUID();
        // Aquecimento (WARM_UP) e FS (FEEDER) são só guia por padrão: sem registro de série.
        ExercicioPlano soGuia = new ExercicioPlano(UUID.randomUUID(), UUID.randomUUID(), "Aquecimento geral", "MAQUINA", null,
                null, true, "kg", List.of(Serie.de(UUID.randomUUID(), "WARM_UP", 10, 15, Carga.percentual("PERCENTUAL_WS", 40, null)),
                Serie.de(UUID.randomUUID(), "FEEDER", 3, 3, Carga.percentual("PERCENTUAL_WS", 50, null))));
        List<Sessao> sessoes = new ArrayList<>(comTrabalho.conteudo().sessoes());
        sessoes.add(new Sessao(guiaUid, "Terça - Aquecimento", 2, "TREINO", null, null, null, List.of(soGuia)));
        api.publicarTreino(treinador, outroAlunoId, new ConteudoTreino("Objetivo fictício", null, sessoes));
        JsonNode outro = api.convidarEEntrar(treinador, outroAlunoId);
        String versao = versaoDoTreino(outro);

        Map<String, Object> deGuia = registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now());
        deGuia.put("planoVersaoId", versao);
        deGuia.put("sessaoUid", guiaUid.toString());
        Map<String, Object> deTrabalho = registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, Instant.now());
        deTrabalho.put("planoVersaoId", versao);
        deTrabalho.put("sessaoUid", comTrabalho.sessaoUid().toString());
        JsonNode resposta = api.post("/aluno/sessoes-concluidas", outro, Map.of("registros", List.of(deGuia, deTrabalho)), 200);
        assertThat(situacoes(resposta)).containsExactly("ACEITO", "RECUSADO");
        assertThat(resposta.get("resultados").get(1).get("codigo").asString()).isEqualTo("SEM_SERIES_MARCADAS");
        assertThat(contarDe(outroAlunoId)).isEqualTo(1);

        // A conclusão só-guia fica gravada com so_guia e o aluno a vê concluída, mas ela não conta como treino com carga.
        assertThat(jdbc.queryForObject("select so_guia from sessao_concluida where aluno_id = ?", Boolean.class, outroAlunoId)).isTrue();
        JsonNode doAluno = api.get("/aluno/sessoes-concluidas", outro, 200);
        assertThat(doAluno.get("sessoes")).hasSize(1);
        assertThat(doAluno.get("sessoes").get(0).get("concluida").asBoolean()).isTrue();
        assertThat(doAluno.get("sessoes").get(0).get("soGuia").asBoolean()).isTrue();
        assertThat(doAluno.get("totalConcluidos").asLong()).isZero();
        assertThat(contagensDoTreinador(outroAlunoId)).containsExactly(0L, 0L);

        // O treino normal (com série marcada) soma; anotar o aquecimento da sessão só-guia não a faz contar.
        api.marcarSerie(outro, versao, comTrabalho, hoje);
        deTrabalho.put("alteradoNoAparelhoEm", Instant.now().toString());
        assertThat(situacoes(api.post("/aluno/sessoes-concluidas", outro, Map.of("registros", List.of(deTrabalho)), 200)))
                .containsExactly("ACEITO");
        assertThat(contagensDoTreinador(outroAlunoId)).containsExactly(1L, 1L);
        api.marcarSerie(outro, versao, guiaUid.toString(), hoje);
        deGuia.put("alteradoNoAparelhoEm", Instant.now().plusSeconds(5).toString());
        assertThat(situacoes(api.post("/aluno/sessoes-concluidas", outro, Map.of("registros", List.of(deGuia)), 200)))
                .containsExactly("ACEITO");
        assertThat(jdbc.queryForObject("select so_guia from sessao_concluida where aluno_id = ? and sessao_uid = ?", Boolean.class,
                outroAlunoId, guiaUid)).isTrue();
        assertThat(contagensDoTreinador(outroAlunoId)).containsExactly(1L, 1L);

        // Registro antigo da sessão só-guia (contava, sem série): salvar de novo não o tira da contagem.
        LocalDate ontem = hoje.minusDays(1);
        jdbc.update("insert into sessao_concluida (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida, resultado, "
                + "alterado_no_aparelho_em) select ?, consultoria_id, id, ?::uuid, ?, ?, true, 'COMPLETA', now() - interval '1 minute' "
                + "from aluno where id = ?", UUID.randomUUID(), versao, guiaUid, ontem, outroAlunoId);
        deGuia.put("id", UUID.randomUUID().toString());
        deGuia.put("data", ontem.toString());
        assertThat(situacoes(api.post("/aluno/sessoes-concluidas", outro, Map.of("registros", List.of(deGuia)), 200)))
                .containsExactly("ACEITO");
        assertThat(jdbc.queryForObject("select so_guia from sessao_concluida where aluno_id = ? and data = ?", Boolean.class,
                outroAlunoId, ontem)).isFalse();
        assertThat(contagensDoTreinador(outroAlunoId)).containsExactly(2L, 2L);
    }

    @Test
    void reenviarAConclusaoAceitaDepoisDeDesmarcarASerieNaoViraRecusa() throws Exception {
        UUID serie = UUID.randomUUID();
        Instant marcou = Instant.now().minusSeconds(120);
        enviarSerie(serie, hoje, true, marcou);
        Map<String, Object> conclusao = registro(UUID.randomUUID(), hoje, true, "COMPLETA", null, null, marcou.plusSeconds(30));
        assertThat(situacoes(enviarSemMarcarSerie(List.of(conclusao)))).containsExactly("ACEITO");
        enviarSerie(serie, hoje, false, marcou.plusSeconds(60));
        assertThat(situacoes(enviarSemMarcarSerie(List.of(conclusao)))).containsExactly("IGNORADO_ANTIGO");
        // A conclusão já aceita continua editável: comentário e esforço novos entram, mesmo sem série que conte.
        conclusao.put("alteradoNoAparelhoEm", marcou.plusSeconds(90).toString());
        conclusao.put("comentario", "Comentário corrigido");
        conclusao.put("esforco", 7);
        assertThat(situacoes(enviarSemMarcarSerie(List.of(conclusao)))).containsExactly("ACEITO");
        assertThat(contar()).isEqualTo(1);
        JsonNode salva = api.get("/aluno/sessoes-concluidas", aluno, 200).get("sessoes").get(0);
        assertThat(salva.get("comentario").asString()).isEqualTo("Comentário corrigido");
        assertThat(salva.get("esforco").asInt()).isEqualTo(7);
        // Reaberta, volta a pedir série para concluir de novo.
        Map<String, Object> reabertura = registro(UUID.fromString(conclusao.get("id").toString()), hoje, false, null, null, null, marcou.plusSeconds(95));
        assertThat(situacoes(enviarSemMarcarSerie(List.of(reabertura)))).containsExactly("ACEITO");
        conclusao.put("alteradoNoAparelhoEm", marcou.plusSeconds(100).toString());
        assertThat(situacoes(enviarSemMarcarSerie(List.of(conclusao)))).containsExactly("RECUSADO");
    }

    @Test
    void registroAntigoSemSerieContinuaContando() throws Exception {
        // Registro de antes da V183 (so_guia = false pelo DEFAULT), sem série nenhuma: segue contando como sempre.
        UUID consultoria = jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        jdbc.update("insert into sessao_concluida (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, data, concluida, resultado, "
                + "alterado_no_aparelho_em) values (?, ?, ?, ?::uuid, ?, ?, true, 'COMPLETA', now())", UUID.randomUUID(), consultoria,
                alunoId, versaoId, treino.sessaoUid(), hoje.minusDays(1));
        assertThat(jdbc.queryForObject("select so_guia from sessao_concluida where aluno_id = ?", Boolean.class, alunoId)).isFalse();
        assertThat(contagensDoTreinador(alunoId)).containsExactly(1L, 1L);
        assertThat(api.get("/aluno/sessoes-concluidas", aluno, 200).get("totalConcluidos").asLong()).isEqualTo(1);
    }

    /** Total da lista "Concluídos" do Início e o número do cartão (sessoesConcluidas7Dias), só do aluno dado. */
    private List<Long> contagensDoTreinador(UUID aluno) throws Exception {
        JsonNode lista = api.get("/treinos-concluidos?alunoId=" + aluno, treinador, 200);
        JsonNode painel = api.get("/painel?meus=false", treinador, 200);
        return List.of(lista.path("total").asLong(), painel.path("sessoesConcluidas7Dias").asLong());
    }

    // ---- ajudantes ----

    private Map<String, Object> registro(UUID id, LocalDate data, boolean concluida, String resultado, Long duracaoSegundos,
                                         String comentario, Instant quando) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("data", data.toString());
        r.put("concluida", concluida);
        r.put("resultado", resultado);
        r.put("duracaoSegundos", duracaoSegundos);
        r.put("comentario", comentario);
        r.put("alteradoNoAparelhoEm", quando.toString());
        return r;
    }

    /**
     * Envia as conclusões como o app: antes, marca uma série em cada dia (uma vez só) das conclusões deste treino e deste aluno que
     * a API poderia aceitar (a API só conclui com série marcada). Para testar a falta de série, use {@link #enviarSemMarcarSerie}.
     */
    private JsonNode enviar(List<Map<String, Object>> registros) throws Exception {
        for (Map<String, Object> r : registros) {
            if (Boolean.TRUE.equals(r.get("concluida")) && versaoId.equals(r.get("planoVersaoId"))
                    && treino.sessaoUid().toString().equals(r.get("sessaoUid")) && r.get("data") != null) {
                LocalDate dia = LocalDate.parse(r.get("data").toString());
                if (!dia.isAfter(hoje) && !dia.isBefore(hoje.minusDays(60)) && comSerie.add(dia)) {
                    api.marcarSerie(aluno, versaoId, treino, dia);
                }
            }
        }
        return enviarSemMarcarSerie(registros);
    }

    private JsonNode enviarSemMarcarSerie(List<Map<String, Object>> registros) throws Exception {
        return api.post("/aluno/sessoes-concluidas", aluno, Map.of("registros", registros), 200);
    }

    /** Uma série da sessão do treino no dia, marcada ou desmarcada, como o app a envia. */
    private void enviarSerie(UUID id, LocalDate dia, boolean concluida, Instant quando) throws Exception {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("id", id.toString());
        s.put("planoVersaoId", versaoId);
        s.put("sessaoUid", treino.sessaoUid().toString());
        s.put("exercicioUid", treino.exercicioUid().toString());
        s.put("serieUid", treino.wsUid().toString());
        s.put("data", dia.toString());
        s.put("carga", "60");
        s.put("repeticoes", 10);
        s.put("concluida", concluida);
        s.put("alteradoNoAparelhoEm", quando.toString());
        assertThat(situacoes(api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(s)), 200))).containsExactly("ACEITO");
    }

    private static List<String> situacoes(JsonNode resposta) {
        return resposta.get("resultados").valueStream().map(r -> r.get("situacao").asString()).toList();
    }

    private int contar() {
        return contarDe(alunoId);
    }

    private int contarDe(UUID aluno) {
        Integer n = jdbc.queryForObject("select count(*) from sessao_concluida where aluno_id = ?", Integer.class, aluno);
        return n == null ? 0 : n;
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private void publicarDieta(UUID alunoDaDieta) throws Exception {
        Item arroz = new Item(UUID.randomUUID(), UUID.randomUUID(), "Arroz branco cozido", new BigDecimal("150"), "g",
                new BigDecimal("191.7"), BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, false);
        ConteudoDieta conteudo = new ConteudoDieta(null, null, null, List.of(new Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new Opcao(UUID.randomUUID(), "A", List.of(arroz))))), List.of(), null, List.of(), List.of());
        JsonNode criado = api.post("/alunos/" + alunoDaDieta + "/planos-dieta", treinador, Map.of("titulo", "Dieta de teste"), 200);
        String id = criado.get("plano").get("id").asString();
        JsonNode salvo = api.put("/planos-dieta/" + id + "/rascunho", treinador,
                ApiDeTeste.rascunho("Dieta de teste", conteudo, criado.get("plano").get("versao").asLong()), 200);
        api.post("/planos-dieta/" + id + "/publicar", treinador,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);
    }
}
