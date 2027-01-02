package br.com.treinos.api.notas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.notas.NotaDeExercicioDtos.NotaDoAluno;
import br.com.treinos.api.notas.NotaDeExercicioDtos.NotaParaTreinador;
import br.com.treinos.api.notas.NotaDeExercicioDtos.RegistroNota;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

/**
 * Nota do aluno num exercício (V122): lote idempotente, apagar, "última nota", janela de datas, tamanho em code points, isolamento
 * entre alunos e consultorias e o que o treinador lê. Só dados fictícios; o texto nunca aparece em resposta de recusa.
 */
@AutoConfigureMockMvc
class NotaDeExercicioIntegrationTest extends AbstractIntegrationTest {

    private static final String TEXTO = "Nota fictícia TEXTO-SECRETO-42";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @MockitoSpyBean private br.com.treinos.api.atencao.NotaNoTreinoAtencao notaNoTreino;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;
    private ApiDeTeste.TreinoDeTeste treino;
    private String versaoId;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, "Aluno Fictício");
        treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, alunoId, treino.conteudo());
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
    }

    @Test
    void enviarEReenviarNaoDuplicaEOGetDevolveANotaDoProprioAluno() throws Exception {
        UUID id = UUID.randomUUID();
        var lote = List.of(nota(id, hoje, TEXTO, Instant.now()));
        assertThat(situacoes(enviar(lote))).containsExactly("ACEITO");
        // O aparelho repete até confirmar: não duplica nem muda.
        assertThat(situacoes(enviar(lote))).containsExactly("IGNORADO_ANTIGO");
        assertThat(contar(alunoId)).isEqualTo(1);

        JsonNode lido = api.get("/aluno/notas-de-exercicio", aluno, 200).get("notas");
        assertThat(lido).hasSize(1);
        JsonNode n = lido.get(0);
        assertThat(n.get("id").asString()).isEqualTo(id.toString());
        assertThat(n.get("planoVersaoId").asString()).isEqualTo(versaoId);
        assertThat(n.get("sessaoUid").asString()).isEqualTo(treino.sessaoUid().toString());
        assertThat(n.get("exercicioUid").asString()).isEqualTo(treino.exercicioUid().toString());
        assertThat(n.get("exercicioId").asString()).isEqualTo(treino.exercicioId().toString());
        assertThat(n.get("data").asString()).isEqualTo(hoje.toString());
        assertThat(n.get("texto").asString()).isEqualTo(TEXTO);
        assertThat(n.has("alteradoNoAparelhoEm")).isTrue();
        assertThat(n.has("situacao")).isFalse();
    }

    @Test
    void oMaisNovoVenceInclusiveApagarEOMaisAntigoQueChegaDepoisEIgnorado() throws Exception {
        UUID id = UUID.randomUUID();
        Instant t0 = Instant.now().minusSeconds(120);
        enviar(List.of(nota(id, hoje, TEXTO, t0)));

        // Outro id com a mesma chave natural (outro aparelho): atualiza a mesma linha; vale o horário mais novo.
        assertThat(situacoes(enviar(List.of(nota(UUID.randomUUID(), hoje, "Texto novo", t0.plusSeconds(10))))))
                .containsExactly("ACEITO");
        assertThat(contar(alunoId)).isEqualTo(1);
        assertThat(api.get("/aluno/notas-de-exercicio", aluno, 200).get("notas").get(0).get("texto").asString()).isEqualTo("Texto novo");

        // Apagar = o mesmo registro com texto nulo (ou em branco): a linha fica, com texto nulo, para outro aparelho saber.
        assertThat(situacoes(enviar(List.of(nota(id, hoje, null, t0.plusSeconds(20)))))).containsExactly("ACEITO");
        JsonNode apagada = api.get("/aluno/notas-de-exercicio", aluno, 200).get("notas");
        assertThat(apagada).hasSize(1);
        assertThat(apagada.get(0).get("texto").isNull()).isTrue();

        // A edição mais antiga que chega depois não desfaz o apagar.
        assertThat(situacoes(enviar(List.of(nota(id, hoje, "Velha", t0.plusSeconds(5)))))).containsExactly("IGNORADO_ANTIGO");
        assertThat(api.get("/aluno/notas-de-exercicio", aluno, 200).get("notas").get(0).get("texto").isNull()).isTrue();

        // Em branco também apaga (e o strip vale).
        enviar(List.of(nota(id, hoje, "De novo", t0.plusSeconds(30))));
        assertThat(situacoes(enviar(List.of(nota(id, hoje, "  \n ", t0.plusSeconds(40)))))).containsExactly("ACEITO");
        assertThat(jdbc.queryForObject("select texto from nota_de_exercicio where id = ?", String.class, id)).isNull();
        assertThat(contar(alunoId)).isEqualTo(1);
    }

    @Test
    void ultimaNotaVemPorExercicioDaBibliotecaComTextoESaiDaListaQuandoApagada() throws Exception {
        Instant t = Instant.now().minusSeconds(60);
        UUID antiga = UUID.randomUUID();
        UUID recente = UUID.randomUUID();
        enviar(List.of(nota(antiga, hoje.minusDays(5), "Nota de 5 dias atrás", t), nota(recente, hoje.minusDays(1), "Nota de ontem", t)));

        JsonNode ultimas = api.get("/aluno/notas-de-exercicio/ultimas", aluno, 200).get("ultimas");
        assertThat(ultimas).hasSize(1);
        assertThat(ultimas.get(0).get("exercicioId").asString()).isEqualTo(treino.exercicioId().toString());
        assertThat(ultimas.get(0).get("data").asString()).isEqualTo(hoje.minusDays(1).toString());
        assertThat(ultimas.get(0).get("texto").asString()).isEqualTo("Nota de ontem");

        // Apagou a de ontem: a "última" passa a ser a de 5 dias atrás.
        enviar(List.of(nota(recente, hoje.minusDays(1), null, t.plusSeconds(10))));
        JsonNode depois = api.get("/aluno/notas-de-exercicio/ultimas", aluno, 200).get("ultimas");
        assertThat(depois).hasSize(1);
        assertThat(depois.get(0).get("texto").asString()).isEqualTo("Nota de 5 dias atrás");

        // Exercício livre (sem id da biblioteca) não entra na "última vez".
        Map<String, Object> livre = nota(UUID.randomUUID(), hoje, "Sem biblioteca", t);
        livre.put("exercicioId", null);
        enviar(List.of(livre));
        assertThat(api.get("/aluno/notas-de-exercicio/ultimas", aluno, 200).get("ultimas")).hasSize(1);
        // O aluno novo, sem notas, não vê nada.
        UUID outroId = api.criarAluno(treinador, "Outro Aluno Fictício");
        JsonNode outro = api.convidarEEntrar(treinador, outroId);
        assertThat(api.get("/aluno/notas-de-exercicio/ultimas", outro, 200).get("ultimas")).isEmpty();
        assertThat(api.get("/aluno/notas-de-exercicio", outro, 200).get("notas")).isEmpty();
    }

    @Test
    void janelaDe60DiasParaTrasSemFuturoEPeriodoDaLeituraAte366Dias() throws Exception {
        JsonNode resposta = enviar(List.of(
                nota(UUID.randomUUID(), hoje.minusDays(61), "a", Instant.now()),
                nota(UUID.randomUUID(), hoje.plusDays(61), "b", Instant.now()),
                nota(UUID.randomUUID(), hoje.minusDays(60), "c", Instant.now()),
                nota(UUID.randomUUID(), hoje.plusDays(60), "d", Instant.now())));
        // Futuro não vale (18/12): nem 1 dia, nem o antigo limite de 60.
        assertThat(situacoes(resposta)).containsExactly("RECUSADO", "RECUSADO", "ACEITO", "RECUSADO");
        assertThat(resposta.get("resultados").get(3).get("motivo").asString()).contains("futuro");
        assertThat(contar(alunoId)).isEqualTo(1);

        api.get("/aluno/notas-de-exercicio?de=" + hoje.minusDays(400) + "&ate=" + hoje, aluno, 400);
        api.get("/aluno/notas-de-exercicio?de=" + hoje + "&ate=" + hoje.minusDays(1), aluno, 400);
        // Padrão: 13 dias para trás; a de 60 dias só aparece pedindo o período.
        assertThat(api.get("/aluno/notas-de-exercicio", aluno, 200).get("notas")).isEmpty();
        assertThat(api.get("/aluno/notas-de-exercicio?de=" + hoje.minusDays(60) + "&ate=" + hoje.minusDays(60), aluno, 200).get("notas"))
                .hasSize(1);
        api.get("/aluno/notas-de-exercicio?de=" + hoje.minusDays(366) + "&ate=" + hoje, aluno, 200);
    }

    @Test
    void textoDe300PontosDeCodigoVale301ERecusadoENuloOuCaractereNuloRecusadoSemRepetirOTexto() throws Exception {
        String emoji300 = "😀".repeat(300); // 300 code points, 600 chars UTF-16
        String segredo = "SEGREDO-DA-RECUSA-901";
        JsonNode resposta = enviar(List.of(
                nota(UUID.randomUUID(), hoje.minusDays(1), emoji300, Instant.now()),
                nota(UUID.randomUUID(), hoje.minusDays(2), segredo + "e".repeat(301), Instant.now()),
                nota(UUID.randomUUID(), hoje.minusDays(3), "😀".repeat(301), Instant.now()),
                nota(UUID.randomUUID(), hoje.minusDays(4), "a\u0000b " + segredo, Instant.now()),
                // O limite é depois do strip.
                nota(UUID.randomUUID(), hoje.minusDays(5), "  " + "b".repeat(300) + "  ", Instant.now())));
        assertThat(situacoes(resposta)).containsExactly("ACEITO", "RECUSADO", "RECUSADO", "RECUSADO", "ACEITO");
        assertThat(resposta.toString()).doesNotContain(segredo);
        assertThat(resposta.get("resultados").get(1).get("motivo").asString()).contains("300");
        assertThat(contar(alunoId)).isEqualTo(2);
    }

    @Test
    void registroIncompletoVersaoExercicioOuSessaoQueNaoConferemSaoRecusados() throws Exception {
        List<Map<String, Object>> lote = new ArrayList<>();
        for (String campo : List.of("id", "planoVersaoId", "sessaoUid", "exercicioUid", "data", "alteradoNoAparelhoEm")) {
            Map<String, Object> r = nota(UUID.randomUUID(), hoje, TEXTO, Instant.now());
            r.remove(campo);
            lote.add(r);
        }
        Map<String, Object> versaoInexistente = nota(UUID.randomUUID(), hoje, TEXTO, Instant.now());
        versaoInexistente.put("planoVersaoId", UUID.randomUUID().toString());
        Map<String, Object> exercicioInexistente = nota(UUID.randomUUID(), hoje, TEXTO, Instant.now());
        exercicioInexistente.put("exercicioUid", UUID.randomUUID().toString());
        Map<String, Object> sessaoErrada = nota(UUID.randomUUID(), hoje, TEXTO, Instant.now());
        sessaoErrada.put("sessaoUid", UUID.randomUUID().toString());
        Map<String, Object> bibliotecaErrada = nota(UUID.randomUUID(), hoje, TEXTO, Instant.now());
        bibliotecaErrada.put("exercicioId", UUID.randomUUID().toString());
        Map<String, Object> horarioAbsurdo = nota(UUID.randomUUID(), hoje, TEXTO, Instant.now().plusSeconds(3 * 86400L));
        lote.addAll(List.of(versaoInexistente, exercicioInexistente, sessaoErrada, bibliotecaErrada, horarioAbsurdo));

        JsonNode resposta = enviar(lote);
        assertThat(situacoes(resposta)).hasSize(11).containsOnly("RECUSADO");
        assertThat(resposta.get("resultados").get(1).get("motivo").asString()).isEqualTo("Registro incompleto.");
        assertThat(resposta.get("resultados").get(6).get("motivo").asString()).contains("não encontrado");
        assertThat(resposta.toString()).doesNotContain("TEXTO-SECRETO-42");
        assertThat(contar(alunoId)).isZero();
    }

    @Test
    void notaDoExercicioDaTrocaLivreValeComAOpcaoLigadaJuntoComASerieEmPlacasERecusadaDesligadaOuDeOutraConsultoria()
            throws Exception {
        UUID trocado = api.criarExercicio(treinador, "Trocado fictício " + UUID.randomUUID());
        UUID deOutra = api.criarExercicio(api.novoTreinador(), "De outra consultoria fictício");
        Map<String, Object> serie = new LinkedHashMap<>();
        serie.put("id", UUID.randomUUID().toString());
        serie.put("planoVersaoId", versaoId);
        serie.put("sessaoUid", treino.sessaoUid().toString());
        serie.put("exercicioUid", treino.exercicioUid().toString());
        serie.put("serieUid", treino.wsUid().toString());
        serie.put("exercicioId", trocado.toString());
        serie.put("data", hoje.toString());
        serie.put("carga", "30");
        serie.put("placas", 6);
        serie.put("pesoDaPlacaKg", "5");
        serie.put("repeticoes", 8);
        serie.put("concluida", true);
        serie.put("alteradoNoAparelhoEm", Instant.now().toString());
        assertThat(situacoes(api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(serie)), 200)))
                .containsExactly("ACEITO");

        Map<String, Object> comTroca = nota(UUID.randomUUID(), hoje, TEXTO, Instant.now());
        comTroca.put("exercicioId", trocado.toString());
        Map<String, Object> outraConsultoria = nota(UUID.randomUUID(), hoje.minusDays(1), TEXTO, Instant.now());
        outraConsultoria.put("exercicioId", deOutra.toString());
        JsonNode resposta = enviar(List.of(comTroca, outraConsultoria));
        assertThat(situacoes(resposta)).containsExactly("ACEITO", "RECUSADO");
        assertThat(resposta.get("resultados").get(1).get("motivo").asString())
                .isEqualTo("Exercício da biblioteca não confere com o do treino.");
        assertThat(jdbc.queryForObject("select exercicio_id from nota_de_exercicio where aluno_id = ?", UUID.class, alunoId))
                .isEqualTo(trocado);

        jdbc.update("update consultoria set aluno_troca_livre = false where id = ?", consultoriaDoTreinador());
        Map<String, Object> desligada = nota(UUID.randomUUID(), hoje.minusDays(2), TEXTO, Instant.now());
        desligada.put("exercicioId", trocado.toString());
        assertThat(situacoes(enviar(List.of(desligada)))).containsExactly("RECUSADO");
        assertThat(contar(alunoId)).isEqualTo(1);
    }

    @Test
    void outroAlunoNaoGravaNaVersaoAlheiaNemUsaOIdDeOutroENaoLeANotaDeOutro() throws Exception {
        UUID outroId = api.criarAluno(treinador, "Outro Aluno Fictício");
        var treinoDoOutro = ApiDeTeste.treino();
        api.publicarTreino(treinador, outroId, treinoDoOutro.conteudo());
        JsonNode outro = api.convidarEEntrar(treinador, outroId);
        String versaoDoOutro = api.get("/aluno/painel", outro, 200).get("treino").get("versaoId").asString();

        // O outro aluno tenta gravar na versão deste aluno.
        JsonNode alheia = api.post("/aluno/notas-de-exercicio", outro, Map.of("registros", List.of(nota(UUID.randomUUID(), hoje, TEXTO, Instant.now()))), 200);
        assertThat(situacoes(alheia)).containsExactly("RECUSADO");
        assertThat(alheia.get("resultados").get(0).get("motivo").asString()).isEqualTo("Treino não encontrado para este aluno.");
        assertThat(contar(outroId)).isZero();

        // Id já usado por outro aluno é recusado e a nota original não muda.
        UUID id = UUID.randomUUID();
        enviar(List.of(nota(id, hoje, TEXTO, Instant.now().minusSeconds(30))));
        Map<String, Object> colisao = new LinkedHashMap<>();
        colisao.put("id", id.toString());
        colisao.put("planoVersaoId", versaoDoOutro);
        colisao.put("sessaoUid", treinoDoOutro.sessaoUid().toString());
        colisao.put("exercicioUid", treinoDoOutro.exercicioUid().toString());
        colisao.put("exercicioId", treinoDoOutro.exercicioId().toString());
        colisao.put("data", hoje.toString());
        colisao.put("texto", "Texto do outro");
        colisao.put("alteradoNoAparelhoEm", Instant.now().toString());
        JsonNode r = api.post("/aluno/notas-de-exercicio", outro, Map.of("registros", List.of(colisao)), 200);
        assertThat(situacoes(r)).containsExactly("RECUSADO");
        assertThat(r.get("resultados").get(0).get("motivo").asString()).contains("já usado");
        assertThat(jdbc.queryForObject("select texto from nota_de_exercicio where id = ?", String.class, id)).isEqualTo(TEXTO);

        // Cada um lê só as próprias.
        assertThat(api.get("/aluno/notas-de-exercicio", outro, 200).get("notas")).isEmpty();
        assertThat(api.get("/aluno/notas-de-exercicio", aluno, 200).get("notas")).hasSize(1);
    }

    @Test
    void treinadorDaConsultoriaLeComNomeDoExercicioSemAlunoSensivelLerOTextoVemNuloOutraConsultoria404() throws Exception {
        enviar(List.of(nota(UUID.randomUUID(), hoje, TEXTO, Instant.now())));
        UUID apagada = UUID.randomUUID();
        Map<String, Object> outraData = nota(apagada, hoje.minusDays(1), "Vai apagar", Instant.now().minusSeconds(30));
        enviar(List.of(outraData));
        enviar(List.of(nota(apagada, hoje.minusDays(1), null, Instant.now())));
        String url = "/alunos/" + alunoId + "/notas-de-exercicio";

        JsonNode completo = api.get(url, treinador, 200).get("notas");
        assertThat(completo).hasSize(1); // a apagada não aparece
        JsonNode n = completo.get(0);
        assertThat(n.get("texto").asString()).isEqualTo(TEXTO);
        assertThat(n.get("exercicioNome").asString()).isEqualTo("Remada baixa na polia");
        assertThat(n.get("exercicioUid").asString()).isEqualTo(treino.exercicioUid().toString());
        assertThat(n.get("exercicioId").asString()).isEqualTo(treino.exercicioId().toString());
        assertThat(n.get("sessaoUid").asString()).isEqualTo(treino.sessaoUid().toString());
        assertThat(n.get("data").asString()).isEqualTo(hoje.toString());

        JsonNode semSensivel = api.get(url, membro(Set.of("REGISTRO_LER", "ALUNO_LER")), 200);
        assertThat(semSensivel.toString()).doesNotContain("TEXTO-SECRETO-42");
        assertThat(semSensivel.get("notas")).hasSize(1);
        assertThat(semSensivel.get("notas").get(0).get("texto").isNull()).isTrue();
        assertThat(semSensivel.get("notas").get(0).get("exercicioNome").asString()).isEqualTo("Remada baixa na polia");
        assertThat(api.get(url, membro(Set.of("REGISTRO_LER", "ALUNO_LER", "ALUNO_SENSIVEL_LER")), 200).get("notas").get(0).get("texto")
                .asString()).isEqualTo(TEXTO);
        // Sem REGISTRO_LER nem isso.
        api.get(url, membro(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER")), 403);

        api.get(url, api.novoTreinador(), 404);
        api.get(url, null, 401);
        api.get(url + "?de=" + hoje + "&ate=" + hoje.minusDays(1), treinador, 400);
    }

    // ---- aviso "Nota no treino" (D7): um por nota nova com texto, dentro da transação; o push só depois do commit ----

    private UUID consultoriaDoTreinador() {
        return jdbc.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
    }

    private void ligarARegra() {
        jdbc.update("insert into regra_de_atencao (id, consultoria_id, tipo, ativa) values (gen_random_uuid(), ?, 'NOTA_NO_TREINO', true)",
                consultoriaDoTreinador());
    }

    private int avisos(UUID aluno) {
        return jdbc.queryForObject("select count(*) from aviso_nota_no_treino where aluno_id = ?", Integer.class, aluno);
    }

    @Test
    void notaNovaComTextoCriaUmAvisoEUmPushPorNotaEditarApagarEReenviarNaoCriam() throws Exception {
        ligarARegra();
        UUID consultoria = consultoriaDoTreinador();
        UUID id = UUID.randomUUID();
        Instant t0 = Instant.now().minusSeconds(60);
        enviar(List.of(nota(id, hoje, TEXTO, t0)));
        assertThat(avisos(alunoId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from aviso_nota_no_treino where nota_id = ?", Integer.class, id)).isEqualTo(1);
        verify(notaNoTreino, times(1)).enviarPush(eq(consultoria), eq(alunoId), eq("Remada baixa na polia"));

        // Reenvio idêntico, edição, apagar e escrever de novo na mesma linha: nada novo.
        enviar(List.of(nota(id, hoje, TEXTO, t0)));
        enviar(List.of(nota(id, hoje, "Editada", t0.plusSeconds(5))));
        enviar(List.of(nota(id, hoje, null, t0.plusSeconds(10))));
        enviar(List.of(nota(id, hoje, "De novo", t0.plusSeconds(15))));
        assertThat(avisos(alunoId)).isEqualTo(1);
        verify(notaNoTreino, times(1)).enviarPush(any(), any(), any());

        // Nota nova já apagada (sem texto) não avisa; outra nota nova com texto, outro dia, avisa de novo (um aviso por nota).
        enviar(List.of(nota(UUID.randomUUID(), hoje.minusDays(1), null, t0)));
        assertThat(avisos(alunoId)).isEqualTo(1);
        enviar(List.of(nota(UUID.randomUUID(), hoje.minusDays(2), "Outra", t0)));
        assertThat(avisos(alunoId)).isEqualTo(2);
        verify(notaNoTreino, times(2)).enviarPush(any(), any(), any());

        // O texto da nota nunca vai ao push nem ao aviso.
        assertThat(jdbc.queryForObject("select count(*) from push_envio where consultoria_id = ? and corpo like '%TEXTO-SECRETO%'",
                Integer.class, consultoria)).isZero();

        // O treinador vê o marcador, mesmo sem ALUNO_SENSIVEL_LER; o aviso sai com a nota apagada do banco (cascade).
        JsonNode semSensivel = api.get("/alunos/" + alunoId + "/notas-de-exercicio?de=" + hoje.minusDays(5) + "&ate=" + hoje,
                membro(Set.of("REGISTRO_LER", "ALUNO_LER")), 200).get("notas");
        assertThat(semSensivel).hasSize(2);
        assertThat(semSensivel.valueStream().map(n -> n.get("atencao").asBoolean())).containsOnly(true);
        assertThat(semSensivel.valueStream().map(n -> n.get("texto").isNull())).containsOnly(true);
    }

    @Test
    void duasNotasNovasDeDoisAlunosEmSegundosDaoDoisAvisosEDuasChamadasDePush() throws Exception {
        ligarARegra();
        UUID consultoria = consultoriaDoTreinador();
        UUID outroId = api.criarAluno(treinador, "Outro Aluno Fictício");
        var treinoDoOutro = ApiDeTeste.treino();
        api.publicarTreino(treinador, outroId, treinoDoOutro.conteudo());
        JsonNode outro = api.convidarEEntrar(treinador, outroId);

        enviar(List.of(nota(UUID.randomUUID(), hoje, TEXTO, Instant.now())));
        Map<String, Object> doOutro = new LinkedHashMap<>();
        doOutro.put("id", UUID.randomUUID().toString());
        doOutro.put("planoVersaoId", api.get("/aluno/painel", outro, 200).get("treino").get("versaoId").asString());
        doOutro.put("sessaoUid", treinoDoOutro.sessaoUid().toString());
        doOutro.put("exercicioUid", treinoDoOutro.exercicioUid().toString());
        doOutro.put("exercicioId", treinoDoOutro.exercicioId().toString());
        doOutro.put("data", hoje.toString());
        doOutro.put("texto", "Nota do outro");
        doOutro.put("alteradoNoAparelhoEm", Instant.now().toString());
        api.post("/aluno/notas-de-exercicio", outro, Map.of("registros", List.of(doOutro)), 200);

        assertThat(avisos(alunoId)).isEqualTo(1);
        assertThat(avisos(outroId)).isEqualTo(1);
        verify(notaNoTreino, times(1)).enviarPush(eq(consultoria), eq(alunoId), eq("Remada baixa na polia"));
        verify(notaNoTreino, times(1)).enviarPush(eq(consultoria), eq(outroId), eq("Remada baixa na polia"));
    }

    @Test
    void regraDesligadaNaoCriaAvisoNemPush() throws Exception {
        enviar(List.of(nota(UUID.randomUUID(), hoje, TEXTO, Instant.now())));
        assertThat(avisos(alunoId)).isZero();
        verify(notaNoTreino, never()).enviarPush(any(), any(), any());
        // Sem aviso o marcador do treinador fica falso.
        assertThat(api.get("/alunos/" + alunoId + "/notas-de-exercicio", treinador, 200).get("notas").get(0).get("atencao").asBoolean())
                .isFalse();
    }

    @Test
    void indicadorDaRegraVemComALeituraDasNotasSemExigirAtualizacaoLerERespeitaAExcecaoDoAluno() throws Exception {
        enviar(List.of(nota(UUID.randomUUID(), hoje, TEXTO, Instant.now())));
        String url = "/alunos/" + alunoId + "/notas-de-exercicio";
        // Quem lê as notas só com REGISTRO_LER (sem ATUALIZACAO_LER nem ALUNO_SENSIVEL_LER) já recebe o indicador.
        JsonNode soRegistro = membro(Set.of("REGISTRO_LER", "ALUNO_LER"));
        assertThat(api.get(url, soRegistro, 200).get("regraNotaNoTreino").asBoolean()).isFalse(); // nasce desligada
        ligarARegra();
        assertThat(api.get(url, soRegistro, 200).get("regraNotaNoTreino").asBoolean()).isTrue();
        // Exceção do aluno que desliga a regra: para ele, desligada.
        UUID regra = jdbc.queryForObject("select id from regra_de_atencao where consultoria_id = ? and tipo = 'NOTA_NO_TREINO'",
                UUID.class, consultoriaDoTreinador());
        jdbc.update("insert into regra_de_atencao_aluno (id, consultoria_id, regra_id, aluno_id, ativa) values (gen_random_uuid(), ?, ?, ?, false)",
                consultoriaDoTreinador(), regra, alunoId);
        assertThat(api.get(url, soRegistro, 200).get("regraNotaNoTreino").asBoolean()).isFalse();
    }

    @Test
    void papeisCruzadosEMaisDe300RegistrosSaoRecusados() throws Exception {
        api.get("/alunos/" + alunoId + "/notas-de-exercicio", aluno, 403);
        api.post("/aluno/notas-de-exercicio", treinador, Map.of("registros", List.of()), 403);
        api.get("/aluno/notas-de-exercicio", treinador, 403);
        api.get("/aluno/notas-de-exercicio/ultimas", treinador, 403);
        api.post("/aluno/notas-de-exercicio", null, Map.of("registros", List.of()), 401);
        List<Map<String, Object>> grande = new ArrayList<>();
        for (int i = 0; i < 301; i++) {
            grande.add(nota(UUID.randomUUID(), hoje, "x", Instant.now()));
        }
        api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", grande), 400);
        assertThat(contar(alunoId)).isZero();
    }

    @Test
    void toStringDosDtosENaEntidadeNaoRepeteOTexto() {
        UUID id = UUID.randomUUID();
        Instant agora = Instant.now();
        var registro = new RegistroNota(id, id, id, id, id, hoje, TEXTO, agora);
        var doAluno = new NotaDoAluno(id, id, id, id, id, hoje, TEXTO, agora, agora);
        var doTreinador = new NotaParaTreinador(id, id, id, id, "Remada", hoje, TEXTO, true, true);
        var lote = new NotaDeExercicioDtos.LoteNotasRequest(List.of(registro));
        var ultimas = new NotaDeExercicioDtos.UltimasNotasResponse(List.of(new NotaDeExercicioDtos.UltimaNota(id, hoje, TEXTO)));
        for (Object o : List.of(registro, doAluno, doTreinador, lote, ultimas.ultimas().get(0))) {
            assertThat(o.toString()).doesNotContain("TEXTO-SECRETO-42");
        }
        assertThat(new NotaDeExercicioUpsert.Linha(id, id, id, id, id, id, id, hoje, TEXTO, agora, null).toString())
                .doesNotContain("TEXTO-SECRETO-42");
    }

    // ---- ajudantes ----

    private Map<String, Object> nota(UUID id, LocalDate data, String texto, Instant quando) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", treino.sessaoUid().toString());
        r.put("exercicioUid", treino.exercicioUid().toString());
        r.put("exercicioId", treino.exercicioId().toString());
        r.put("data", data.toString());
        r.put("texto", texto);
        r.put("alteradoNoAparelhoEm", quando.toString());
        return r;
    }

    private JsonNode enviar(List<Map<String, Object>> registros) throws Exception {
        return api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", registros), 200);
    }

    private static List<String> situacoes(JsonNode resposta) {
        return resposta.get("resultados").valueStream().map(r -> r.get("situacao").asString()).toList();
    }

    private int contar(UUID quem) {
        Integer n = jdbc.queryForObject("select count(*) from nota_de_exercicio where aluno_id = ?", Integer.class, quem);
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
}
