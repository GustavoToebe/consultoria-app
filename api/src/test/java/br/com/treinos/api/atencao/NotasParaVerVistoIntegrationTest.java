package br.com.treinos.api.atencao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Notas para ver" do painel do treinador (bloco 14): o "visto" do aviso da nota vale para a equipe toda e guarda quem deu
 * ({@code PUT/DELETE /notas-de-exercicio/avisos/{id}/visto} e {@code POST .../avisos/vistas}, {@code REGISTRO_REAGIR}); a lista
 * traz a nota inteira só com {@code ALUNO_SENSIVEL_LER}; consultoria B nunca enxerga nem marca aviso da A (404); a auditoria da
 * marcação em lote leva só a contagem. Dados fictícios.
 */
@AutoConfigureMockMvc
class NotasParaVerVistoIntegrationTest extends AbstractIntegrationTest {

    private static final String SEGREDO = "Segredo-da-nota-Nv1 meu ombro estava doendo";
    /** Sem palavra de dor: a que o "marcar todas" marca. */
    private static final String SEM_DOR = "Segredo-da-nota-Nv1 subi a carga";
    /** A palavra de dor só aparece depois dos 80 caracteres do trecho. */
    private static final String DOR_NO_FIM = "Treino bom hoje, subi a carga em todas as séries e descansei o tempo certo entre elas; no fim senti dor no ombro";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private NotaNoTreinoAtencao regraDaNota;
    @Autowired private PlatformTransactionManager transacoes;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;

    record Alvo(UUID alunoId, UUID avisoId) { }

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = consultoriaDe(admin);
        ligarARegra(admin);
    }

    /** A regra "Nota no treino" nasce desligada: sem ela não nasce aviso. */
    private void ligarARegra(JsonNode dono) throws Exception {
        long versao = api.get("/regras-de-atencao", dono, 200).path("versao").asLong();
        api.put("/regras-de-atencao", dono, Map.of("versao", versao, "regras",
                List.of(Map.of("tipo", "NOTA_NO_TREINO", "ativa", true))), 200);
    }

    private UUID consultoriaDe(JsonNode quem) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, idDe(quem));
    }

    private static UUID idDe(JsonNode quem) {
        return UUID.fromString(quem.path("usuario").path("id").asString());
    }

    /** Aluno do administrador, com treino publicado, uma nota com texto e o aviso dela. */
    private Alvo notaComAviso(JsonNode dono, UUID consultoriaDoDono, String nome) throws Exception {
        return notaComAviso(dono, consultoriaDoDono, nome, SEGREDO);
    }

    private Alvo notaComAviso(JsonNode dono, UUID consultoriaDoDono, String nome, String texto) throws Exception {
        UUID aluno = api.criarAluno(dono, nome);
        LocalDate fim = LocalDate.now(Fuso.BRASILIA);
        String pasta = api.post("/alunos/" + aluno + "/pastas", dono,
                Map.of("titulo", "Período fictício", "inicio", fim.minusDays(27), "fim", fim), 200).path("id").asString();
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        JsonNode criado = api.post("/alunos/" + aluno + "/planos-treino", dono, Map.of("titulo", "Treino fictício", "pastaId", pasta), 200);
        String plano = criado.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + plano + "/rascunho", dono,
                ApiDeTeste.rascunho("Treino fictício", treino.conteudo(), criado.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + plano + "/publicar", dono,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        UUID versao = jdbc.queryForObject("select id from plano_treino_versao where plano_id = ?::uuid order by numero desc limit 1",
                UUID.class, plano);
        UUID nota = UUID.randomUUID();
        jdbc.update("insert into nota_de_exercicio (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, exercicio_uid, data, "
                + "texto, alterado_no_aparelho_em) values (?, ?, ?, ?, ?, ?, ?, ?, now())", nota, consultoriaDoDono, aluno, versao,
                treino.sessaoUid(), treino.exercicioUid(), LocalDate.now(Fuso.BRASILIA), texto);
        Boolean registrou = TenantContext.executarComo(consultoriaDoDono, () -> new TransactionTemplate(transacoes).execute(
                s -> regraDaNota.registrar(consultoriaDoDono, aluno, nota)));
        assertThat(registrou).isTrue();
        UUID aviso = jdbc.queryForObject("select id from aviso_nota_no_treino where nota_id = ?", UUID.class, nota);
        return new Alvo(aluno, aviso);
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        return membro(permissoes, false);
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private JsonNode aviso(JsonNode quem, UUID id) throws Exception {
        for (JsonNode a : api.get("/notas-de-exercicio/avisos?meus=false", quem, 200).path("avisos")) {
            if (id.toString().equals(a.path("id").asString())) return a;
        }
        return null;
    }

    private long auditoria(String acao) {
        return jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = ?", Long.class, consultoria, acao);
    }

    @Test
    void textoNovoDoAlunoVoltaOVistoParaNaoVistoEReenvioNaoMexe() throws Exception {
        Alvo a = notaComAviso(admin, consultoria, "Nina Fictícia Nv1");
        api.put("/notas-de-exercicio/avisos/" + a.avisoId() + "/visto", admin, null, 204);
        JsonNode eu = api.convidarEEntrar(admin, a.alunoId());
        var nota = jdbc.queryForMap("select id, plano_versao_id, sessao_uid, exercicio_uid, data from nota_de_exercicio where aluno_id = ?",
                a.alunoId());

        enviarNota(eu, nota, SEGREDO);
        assertThat(aviso(admin, a.avisoId()).path("vistoEm").isNull()).as("o mesmo texto não reabre").isFalse();

        enviarNota(eu, nota, SEM_DOR);
        assertThat(aviso(admin, a.avisoId()).path("vistoEm").isNull()).isTrue();
        assertThat(aviso(admin, a.avisoId()).path("vistoPorNome").isNull()).isTrue();
    }

    private void enviarNota(JsonNode aluno, Map<String, Object> nota, String texto) throws Exception {
        Map<String, Object> registro = new java.util.LinkedHashMap<>();
        registro.put("id", nota.get("id").toString());
        registro.put("planoVersaoId", nota.get("plano_versao_id").toString());
        registro.put("sessaoUid", nota.get("sessao_uid").toString());
        registro.put("exercicioUid", nota.get("exercicio_uid").toString());
        registro.put("data", nota.get("data").toString());
        registro.put("texto", texto);
        registro.put("alteradoNoAparelhoEm", java.time.Instant.now().toString());
        assertThat(api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", List.of(registro)), 200)
                .path("resultados").get(0).path("situacao").asString()).isEqualTo("ACEITO");
    }

    @Test
    void vistoValeParaAEquipeGuardaQuemDeuOPrimeiroFicaEDesfazerLimpa() throws Exception {
        Alvo a = notaComAviso(admin, consultoria, "Marta Fictícia Nv1");
        JsonNode colega = membro(Set.of("REGISTRO_LER", "REGISTRO_REAGIR", "ALUNO_LER", "ALUNO_SENSIVEL_LER"));
        assertThat(aviso(admin, a.avisoId()).path("vistoEm").isNull()).isTrue();

        api.put("/notas-de-exercicio/avisos/" + a.avisoId() + "/visto", admin, null, 204);
        JsonNode doColega = aviso(colega, a.avisoId());
        assertThat(doColega.path("vistoEm").isNull()).isFalse();
        assertThat(doColega.path("vistoPorNome").asString()).isEqualTo(admin.path("usuario").path("nome").asString());

        // Idempotente: o segundo "visto" (do colega) não troca quem viu nem o instante.
        String instante = doColega.path("vistoEm").asString();
        api.put("/notas-de-exercicio/avisos/" + a.avisoId() + "/visto", colega, null, 204);
        JsonNode depois = aviso(admin, a.avisoId());
        assertThat(depois.path("vistoEm").asString()).isEqualTo(instante);
        assertThat(depois.path("vistoPorNome").asString()).isEqualTo(admin.path("usuario").path("nome").asString());

        api.delete("/notas-de-exercicio/avisos/" + a.avisoId() + "/visto", colega, 204);
        JsonNode desfeito = aviso(admin, a.avisoId());
        assertThat(desfeito.path("vistoEm").isNull()).isTrue();
        assertThat(desfeito.path("vistoPorNome").isNull()).isTrue();
        // Desfazer de novo, ou marcar o que não tem marca, não dá erro.
        api.delete("/notas-de-exercicio/avisos/" + a.avisoId() + "/visto", colega, 204);
        // A nota do aluno não ganha "Visto": só abrir o treino faz isso.
        assertThat(jdbc.queryForObject("select count(*) from nota_de_exercicio where aluno_id = ? and visto_em is not null",
                Integer.class, a.alunoId())).isZero();
    }

    @Test
    void marcarExigeRegistroReagirEAListaTrazSoOTrechoSoComAlunoSensivelLer() throws Exception {
        Alvo a = notaComAviso(admin, consultoria, "Nair Fictícia Nv1");
        JsonNode soLeitura = membro(Set.of("REGISTRO_LER", "ALUNO_LER"));
        api.put("/notas-de-exercicio/avisos/" + a.avisoId() + "/visto", soLeitura, null, 403);
        api.delete("/notas-de-exercicio/avisos/" + a.avisoId() + "/visto", soLeitura, 403);
        api.post("/notas-de-exercicio/avisos/vistas", soLeitura, Map.of("ids", List.of(a.avisoId())), 403);
        assertThat(aviso(admin, a.avisoId()).path("vistoEm").isNull()).isTrue();

        // D7 (mantido em 21/12): a lista traz só o trecho, nunca o texto inteiro; sem ALUNO_SENSIVEL_LER, nada da nota.
        JsonNode comTexto = aviso(admin, a.avisoId());
        assertThat(comTexto.path("trecho").asString()).isEqualTo(SEGREDO);
        assertThat(comTexto.has("texto")).isFalse();
        JsonNode semTexto = aviso(soLeitura, a.avisoId());
        assertThat(semTexto.has("texto")).isFalse();
        assertThat(semTexto.path("trecho").isNull()).isTrue();
        // Dizer que a nota fala em dor também é dado de saúde: só com a permissão.
        assertThat(comTexto.path("dor").asBoolean()).isTrue();
        assertThat(semTexto.path("dor").isNull()).isTrue();
    }

    @Test
    void marcarTodasNuncaMarcaNotaQueFalaEmDorNemDepoisDoTrechoESoOIndividualMarca() throws Exception {
        Alvo semDor = notaComAviso(admin, consultoria, "Ugo Fictício Nv1", SEM_DOR);
        Alvo dorNoFim = notaComAviso(admin, consultoria, "Vera Fictícia Nv1", DOR_NO_FIM);

        // A lista avisa a dor lida no texto inteiro, mas só leva o trecho, que não a mostra.
        JsonNode lido = aviso(admin, dorNoFim.avisoId());
        assertThat(lido.path("dor").asBoolean()).isTrue();
        assertThat(lido.path("trecho").asString()).doesNotContain("dor").endsWith("…");
        assertThat(aviso(admin, semDor.avisoId()).path("dor").asBoolean()).isFalse();

        JsonNode resposta = api.post("/notas-de-exercicio/avisos/vistas", admin,
                Map.of("ids", List.of(semDor.avisoId(), dorNoFim.avisoId())), 200);
        assertThat(resposta.path("marcadas").asInt()).isEqualTo(1);
        assertThat(resposta.path("mantidasPorDor")).hasSize(1);
        assertThat(resposta.path("mantidasPorDor").get(0).asString()).isEqualTo(dorNoFim.avisoId().toString());
        assertThat(resposta.toString()).doesNotContain("ombro");
        assertThat(aviso(admin, semDor.avisoId()).path("vistoEm").isNull()).isFalse();
        assertThat(aviso(admin, dorNoFim.avisoId()).path("vistoEm").isNull()).isTrue();

        // Só de dor: nada é marcado e nada vai à auditoria.
        long antes = auditoria("NOTAS_MARCADAS_VISTAS");
        assertThat(api.post("/notas-de-exercicio/avisos/vistas", admin, Map.of("ids", List.of(dorNoFim.avisoId())), 200)
                .path("marcadas").asInt()).isZero();
        assertThat(auditoria("NOTAS_MARCADAS_VISTAS")).isEqualTo(antes);

        api.put("/notas-de-exercicio/avisos/" + dorNoFim.avisoId() + "/visto", admin, null, 204);
        assertThat(aviso(admin, dorNoFim.avisoId()).path("vistoEm").isNull()).isFalse();
    }

    @Test
    void notaDeDorAntigaSobeAlemDoCorteETotalParaVerEExatoNaConsultoriaENoResponsavel() throws Exception {
        Alvo dor = notaComAviso(admin, consultoria, "Wanda Fictícia Nv1");
        jdbc.update("update aviso_nota_no_treino set criado_em = now() - interval '10 days' where id = ?", dor.avisoId());
        Alvo semDor = notaComAviso(admin, consultoria, "Xênia Fictícia Nv1", SEM_DOR);
        // Mais 54 avisos recentes sem dor no mesmo aluno: 56 para ver, e o de dor é o mais antigo de todos.
        for (int i = 0; i < 54; i++) {
            UUID nota = UUID.randomUUID();
            jdbc.update("insert into nota_de_exercicio (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, exercicio_uid, data, "
                    + "texto, alterado_no_aparelho_em) select ?, consultoria_id, aluno_id, plano_versao_id, sessao_uid, ?, data, texto, "
                    + "now() from nota_de_exercicio where aluno_id = ? order by criado_em limit 1", nota, UUID.randomUUID(), semDor.alunoId());
            jdbc.update("insert into aviso_nota_no_treino (id, consultoria_id, aluno_id, nota_id) values (?, ?, ?, ?)",
                    UUID.randomUUID(), consultoria, semDor.alunoId(), nota);
        }
        JsonNode b = api.novoTreinador();
        ligarARegra(b);
        notaComAviso(b, consultoriaDe(b), "Yara Fictícia Nv1");

        JsonNode lista = api.get("/notas-de-exercicio/avisos?meus=false", admin, 200);
        assertThat(lista.path("totalParaVer").asInt()).isEqualTo(56);
        assertThat(lista.path("avisos")).hasSize(50);
        assertThat(lista.path("avisos").get(0).path("id").asString()).isEqualTo(dor.avisoId().toString());
        assertThat(lista.path("avisos").get(1).path("dor").asBoolean()).isFalse();

        // Sem ALUNO_SENSIVEL_LER não há dor nem ordem por dor: o antigo fica fora dos 50; o total é o mesmo.
        JsonNode semSensivel = api.get("/notas-de-exercicio/avisos?meus=false", membro(Set.of("REGISTRO_LER", "ALUNO_LER")), 200);
        assertThat(semSensivel.path("totalParaVer").asInt()).isEqualTo(56);
        assertThat(semSensivel.path("avisos").toString()).doesNotContain(dor.avisoId().toString());

        // Só os do responsável contam.
        JsonNode travado = membro(Set.of("REGISTRO_LER", "ALUNO_LER", "ALUNO_SENSIVEL_LER"), true);
        jdbc.update("update aluno set responsavel_id = ? where id = ?", idDe(travado), dor.alunoId());
        JsonNode dele = api.get("/notas-de-exercicio/avisos?meus=false", travado, 200);
        assertThat(dele.path("totalParaVer").asInt()).isEqualTo(1);
        assertThat(dele.path("avisos")).hasSize(1);

        // Visto sai do total e perde a prioridade: volta à ordem por data, fora do corte.
        api.put("/notas-de-exercicio/avisos/" + dor.avisoId() + "/visto", admin, null, 204);
        JsonNode depois = api.get("/notas-de-exercicio/avisos?meus=false", admin, 200);
        assertThat(depois.path("totalParaVer").asInt()).isEqualTo(55);
        assertThat(depois.path("avisos").toString()).doesNotContain(dor.avisoId().toString());

        // Visto recente não toma o lugar de quem ainda está para ver.
        String recente = depois.path("avisos").get(0).path("id").asString();
        api.put("/notas-de-exercicio/avisos/" + recente + "/visto", admin, null, 204);
        assertThat(api.get("/notas-de-exercicio/avisos?meus=false", admin, 200).path("avisos").toString()).doesNotContain(recente);
    }

    @Test
    void oPeriodoEncurtaAListaEOTotalERecusaForaDeUmACatorze() throws Exception {
        Alvo antigo = notaComAviso(admin, consultoria, "Sofia Fictícia Nv1", SEM_DOR);
        jdbc.update("update aviso_nota_no_treino set criado_em = now() - interval '10 days' where id = ?", antigo.avisoId());
        Alvo recente = notaComAviso(admin, consultoria, "Tânia Fictícia Nv1", SEM_DOR);

        JsonNode semana = api.get("/notas-de-exercicio/avisos?dias=7", admin, 200);
        assertThat(semana.path("totalParaVer").asInt()).isEqualTo(1);
        assertThat(semana.path("avisos").toString()).contains(recente.avisoId().toString()).doesNotContain(antigo.avisoId().toString());
        // Sem o parâmetro vale a janela inteira, de 14 dias.
        assertThat(api.get("/notas-de-exercicio/avisos", admin, 200).path("totalParaVer").asInt()).isEqualTo(2);
        api.get("/notas-de-exercicio/avisos?dias=0", admin, 400);
        api.get("/notas-de-exercicio/avisos?dias=15", admin, 400);
    }

    @Test
    void outraConsultoriaNaoEnxergaNemMarcaNemDesfazAvisoDaPrimeira() throws Exception {
        Alvo a = notaComAviso(admin, consultoria, "Olga Fictícia Nv1");
        api.put("/notas-de-exercicio/avisos/" + a.avisoId() + "/visto", admin, null, 204);
        JsonNode b = api.novoTreinador();
        String id = a.avisoId().toString();
        assertThat(api.get("/notas-de-exercicio/avisos?meus=false", b, 200).path("avisos")).isEmpty();
        api.put("/notas-de-exercicio/avisos/" + id + "/visto", b, null, 404);
        api.delete("/notas-de-exercicio/avisos/" + id + "/visto", b, 404);
        api.post("/notas-de-exercicio/avisos/vistas", b, Map.of("ids", List.of(a.avisoId())), 404);
        // Nada mudou no aviso da A: continua visto, por quem viu.
        JsonNode intacto = aviso(admin, a.avisoId());
        assertThat(intacto.path("vistoEm").isNull()).isFalse();
        assertThat(intacto.path("vistoPorNome").asString()).isEqualTo(admin.path("usuario").path("nome").asString());
    }

    @Test
    void marcarTodasMarcaOsDaListaConfereAConsultoriaAuditaSoAContagemERecusaListaVazia() throws Exception {
        Alvo um = notaComAviso(admin, consultoria, "Paula Fictícia Nv1", SEM_DOR);
        Alvo dois = notaComAviso(admin, consultoria, "Quênia Fictícia Nv1", SEM_DOR);
        JsonNode b = api.novoTreinador();
        ligarARegra(b);
        UUID consultoriaB = consultoriaDe(b);
        Alvo alheio = notaComAviso(b, consultoriaB, "Rita Fictícia Nv1");

        // Um id de outra consultoria derruba o pedido todo: nada é marcado.
        api.post("/notas-de-exercicio/avisos/vistas", admin, Map.of("ids", List.of(um.avisoId(), alheio.avisoId())), 404);
        assertThat(aviso(admin, um.avisoId()).path("vistoEm").isNull()).isTrue();
        assertThat(auditoria("NOTAS_MARCADAS_VISTAS")).isZero();

        JsonNode resposta = api.post("/notas-de-exercicio/avisos/vistas", admin,
                Map.of("ids", List.of(um.avisoId(), dois.avisoId(), um.avisoId())), 200);
        assertThat(resposta.path("marcadas").asInt()).isEqualTo(2);
        assertThat(aviso(admin, dois.avisoId()).path("vistoPorNome").asString()).isEqualTo(admin.path("usuario").path("nome").asString());
        assertThat(api.post("/notas-de-exercicio/avisos/vistas", admin, Map.of("ids", List.of(um.avisoId())), 200).path("marcadas").asInt()).isZero();
        // A auditoria leva só a contagem: nada do texto da nota, do aluno nem de ids.
        assertThat(auditoria("NOTAS_MARCADAS_VISTAS")).isEqualTo(1);
        String resumo = jdbc.queryForObject("select resumo from auditoria where consultoria_id = ? and acao = 'NOTAS_MARCADAS_VISTAS'",
                String.class, consultoria);
        assertThat(resumo).doesNotContain("Segredo").doesNotContain("Paula").doesNotContain(um.avisoId().toString());
        // O aviso da B continua sem marca.
        assertThat(aviso(b, alheio.avisoId()).path("vistoEm").isNull()).isTrue();

        api.post("/notas-de-exercicio/avisos/vistas", admin, Map.of("ids", List.of()), 400);
    }

    @Test
    void marcarTodasExigeAlunoSensivelLerPorqueARespostaDizQuaisFalamEmDor() throws Exception {
        Alvo a = notaComAviso(admin, consultoria, "Vera Fictícia Nv1");
        JsonNode semSensivel = membro(Set.of("REGISTRO_LER", "REGISTRO_REAGIR", "ALUNO_LER"));
        api.post("/notas-de-exercicio/avisos/vistas", semSensivel, Map.of("ids", List.of(a.avisoId())), 403);
        assertThat(aviso(admin, a.avisoId()).path("vistoEm").isNull()).isTrue();
    }

    @Test
    void perfilTravadoNosAlunosPropriosNaoMarcaNemDesfazAvisoDeAlunoDeOutroResponsavel() throws Exception {
        Alvo meu = notaComAviso(admin, consultoria, "Sara Fictícia Nv1", SEM_DOR);
        Alvo alheio = notaComAviso(admin, consultoria, "Tânia Fictícia Nv1");
        JsonNode travado = membro(Set.of("REGISTRO_LER", "REGISTRO_REAGIR", "ALUNO_LER", "ALUNO_SENSIVEL_LER"), true);
        jdbc.update("update aluno set responsavel_id = ? where id = ?", idDe(travado), meu.alunoId());
        jdbc.update("update aluno set responsavel_id = ? where id = ?", idDe(admin), alheio.alunoId());

        // Aviso de aluno de outro responsável: o mesmo 404 do inexistente, em toda rota, e nada muda.
        api.put("/notas-de-exercicio/avisos/" + alheio.avisoId() + "/visto", travado, null, 404);
        api.delete("/notas-de-exercicio/avisos/" + alheio.avisoId() + "/visto", travado, 404);
        api.put("/notas-de-exercicio/avisos/" + UUID.randomUUID() + "/visto", travado, null, 404);
        api.post("/notas-de-exercicio/avisos/vistas", travado, Map.of("ids", List.of(meu.avisoId(), alheio.avisoId())), 404);
        assertThat(aviso(admin, meu.avisoId()).path("vistoEm").isNull()).isTrue();
        assertThat(aviso(admin, alheio.avisoId()).path("vistoEm").isNull()).isTrue();

        // O do próprio aluno segue valendo, no individual e no lote.
        api.put("/notas-de-exercicio/avisos/" + meu.avisoId() + "/visto", travado, null, 204);
        assertThat(aviso(admin, meu.avisoId()).path("vistoEm").isNull()).isFalse();
        api.delete("/notas-de-exercicio/avisos/" + meu.avisoId() + "/visto", travado, 204);
        assertThat(api.post("/notas-de-exercicio/avisos/vistas", travado, Map.of("ids", List.of(meu.avisoId())), 200)
                .path("marcadas").asInt()).isEqualTo(1);
        assertThat(aviso(admin, alheio.avisoId()).path("vistoEm").isNull()).isTrue();
    }
}
