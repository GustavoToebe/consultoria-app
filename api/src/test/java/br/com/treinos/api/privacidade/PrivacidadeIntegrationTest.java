package br.com.treinos.api.privacidade;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.Documentos;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.dieta.ConteudoDieta.Opcao;
import br.com.treinos.api.dieta.ConteudoDieta.Refeicao;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import br.com.treinos.api.fotos.ArmazenamentoDeFotos;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;

/** Exportar e anonimizar os dados de um aluno (LGPD). Só dados fictícios. */
@AutoConfigureMockMvc
class PrivacidadeIntegrationTest extends AbstractIntegrationTest {

    private static final String NOME = "Maria Fictícia";
    private static final String OBJETIVO = "Meta pessoal fictícia XYZ";
    private static final String OBSERVACAO_SERIE = "Dor leve no ombro (texto fictício)";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;
    // O bucket fora do ar: a exclusão não trava e os objetos ficam na fila de nova tentativa.
    @MockitoSpyBean
    private ArmazenamentoDeFotos bucket;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID alunoId;
    private String emailDoAluno;
    private JsonNode loginDoAluno;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        emailDoAluno = ApiDeTeste.emailUnico("maria");
        alunoId = UUID.fromString(api.post("/alunos", admin, Map.of("nome", NOME, "email", emailDoAluno,
                "objetivo", OBJETIVO, "observacoes", "Observação fictícia do cadastro"), 200).get("id").asString());
        popular();
    }

    /** Pasta com treino e dieta publicados, registro com observação, peso, cuidado de saúde e uma atualização com feedback. */
    private void popular() throws Exception {
        String pasta = api.post("/alunos/" + alunoId + "/pastas", admin, Map.of("titulo", "Pasta de " + NOME,
                "inicio", hoje.minusDays(26), "fim", hoje.plusDays(1)), 200).get("id").asString();
        var treino = ApiDeTeste.treino();
        JsonNode criado = api.post("/alunos/" + alunoId + "/planos-treino", admin,
                Map.of("titulo", "Treino de " + NOME, "pastaId", pasta), 200);
        String treinoId = criado.get("plano").get("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + treinoId + "/rascunho", admin,
                ApiDeTeste.rascunho("Treino de " + NOME, treino.conteudo(), criado.get("plano").get("versao").asLong()), 200);
        api.post("/planos-treino/" + treinoId + "/publicar", admin,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);

        JsonNode dieta = api.post("/alunos/" + alunoId + "/planos-dieta", admin,
                Map.of("titulo", "Dieta de " + NOME, "pastaId", pasta), 200);
        String dietaId = dieta.get("plano").get("id").asString();
        ConteudoDieta conteudo = new ConteudoDieta(null, null, null, List.of(new Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new Opcao(UUID.randomUUID(), "A", List.of(new Item(UUID.randomUUID(), UUID.randomUUID(),
                        "Arroz branco cozido", new BigDecimal("150"), "g", new BigDecimal("191.7"), BigDecimal.ONE,
                        BigDecimal.TEN, BigDecimal.ZERO, false)))))), List.of(), null, List.of(),
                List.of(new ConteudoDieta.Ergogenico(UUID.randomUUID(), "Item ergogênico fictício", null, null, "1 dose",
                        null, null, null)));
        JsonNode dietaSalva = api.put("/planos-dieta/" + dietaId + "/rascunho", admin,
                ApiDeTeste.rascunho("Dieta de " + NOME, conteudo, dieta.get("plano").get("versao").asLong()), 200);
        api.post("/planos-dieta/" + dietaId + "/publicar", admin,
                Map.of("versao", dietaSalva.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);

        String codigo = api.post("/alunos/" + alunoId + "/convite", admin, null, 200).get("codigo").asString();
        loginDoAluno = api.post("/publico/convites/aceitar", null,
                Map.of("codigo", codigo, "email", emailDoAluno, "senha", ApiDeTeste.SENHA), 200);
        String versaoId = api.get("/aluno/painel", loginDoAluno, 200).get("treino").get("versaoId").asString();
        Map<String, Object> registro = new LinkedHashMap<>();
        registro.put("id", UUID.randomUUID().toString());
        registro.put("planoVersaoId", versaoId);
        registro.put("sessaoUid", treino.sessaoUid().toString());
        registro.put("exercicioUid", treino.exercicioUid().toString());
        registro.put("serieUid", treino.wsUid().toString());
        registro.put("data", hoje.toString());
        registro.put("carga", "32.5");
        registro.put("repeticoes", 5);
        registro.put("concluida", true);
        registro.put("observacao", OBSERVACAO_SERIE);
        registro.put("alteradoNoAparelhoEm", Instant.now().toString());
        api.post("/aluno/execucoes/lote", loginDoAluno, Map.of("registros", List.of(registro)), 200);

        api.post("/alunos/" + alunoId + "/pesos", admin,
                Map.of("data", hoje.minusDays(3), "pesoKg", "79.90", "observacao", "Obs de peso fictícia"), 200);
        api.post("/alunos/" + alunoId + "/cuidados", admin,
                Map.of("tipo", "LESAO", "regiao", "OMBRO", "lado", "DIREITO", "oQue", "Dor fictícia", "inicio", "2026-03-01",
                        "anotacaoInterna", "Nota interna fictícia"), 200);

        JsonNode atual = api.get("/aluno/atualizacao", loginDoAluno, 200);
        JsonNode enviada = api.post("/aluno/atualizacao/enviar", loginDoAluno, Map.of("pastaId", atual.get("pastaId").asString(),
                "questionarioVersaoId", atual.get("questionarioVersaoId").asString(),
                "respostas", Map.of("peso", 80.5, "sono", 7, "alim_desempenho", 8, "treino_desempenho", 6)), 200);
        api.put("/atualizacoes/" + enviada.get("id").asString() + "/feedback", admin,
                Map.of("texto", "Feedback fictício", "versao", enviada.get("versao").asLong()), 200);
    }

    /** Rascunho e versão publicada de treino e de mobilidade com texto livre; a anonimização limpa o texto e mantém o resto. */
    @Test
    void anonimizarLimpaOTextoLivreDentroDosPlanosEMantemIdsSeriesECargas() throws Exception {
        String id = alunoId.toString();
        String pasta = jdbc.queryForObject("select id::text from pasta_plano where aluno_id = ?::uuid", String.class, id);
        JsonNode criado = api.post("/alunos/" + alunoId + "/planos-mobilidade", admin,
                Map.of("titulo", "Mobilidade de " + NOME, "pastaId", pasta), 200);
        String mobilidadeId = criado.get("plano").get("id").asString();
        Map<String, Object> item = Map.of("uid", UUID.randomUUID(), "nome", "Alongamento fictício",
                "prescricao", "Prescrição fictícia QWERTY", "videoUrl", "https://www.youtube.com/watch?v=exemplo");
        Map<String, Object> conteudo = Map.of("orientacoes", "Orientação fictícia QWERTY",
                "secoes", List.of(Map.of("uid", UUID.randomUUID(), "titulo", "Quadril", "itens", List.of(item))));
        JsonNode salvo = api.put("/planos-mobilidade/" + mobilidadeId + "/rascunho", admin,
                ApiDeTeste.rascunho("Mobilidade de " + NOME, conteudo, criado.get("plano").get("versao").asLong()), 200);
        api.post("/planos-mobilidade/" + mobilidadeId + "/publicar", admin,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);
        // Rascunho novo depois de publicado: o texto também está no rascunho, além da versão.
        JsonNode atual = api.get("/planos-mobilidade/" + mobilidadeId, admin, 200);
        api.put("/planos-mobilidade/" + mobilidadeId + "/rascunho", admin,
                ApiDeTeste.rascunho("Mobilidade de " + NOME, conteudo, atual.get("plano").get("versao").asLong()), 200);

        UUID outro = api.criarAluno(admin, "Outro aluno fictício");
        JsonNode outroPlano = api.post("/alunos/" + outro + "/planos-treino", admin, Map.of("titulo", "Treino do outro"), 200);
        api.put("/planos-treino/" + outroPlano.get("plano").get("id").asString() + "/rascunho", admin,
                ApiDeTeste.rascunho("Treino do outro", ApiDeTeste.treino().conteudo(), outroPlano.get("plano").get("versao").asLong()), 200);

        String antes = jdbc.queryForObject("select string_agg(conteudo::text, ' ') from plano_treino_versao v join plano_treino p on p.id = v.plano_id"
                + " where p.aluno_id = ?::uuid", String.class, id);
        assertThat(antes).contains("Objetivo fictício");
        int cargas = jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?::uuid and carga is not null", Integer.class, id);

        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);

        String textos = jdbc.queryForObject("select coalesce(string_agg(t, ' '), '') from (" +
                "select rascunho::text t from plano_treino where aluno_id = ?::uuid " +
                "union all select conteudo::text from plano_treino_versao v join plano_treino p on p.id = v.plano_id where p.aluno_id = ?::uuid " +
                "union all select rascunho::text from plano_mobilidade where aluno_id = ?::uuid " +
                "union all select conteudo::text from plano_mobilidade_versao v join plano_mobilidade p on p.id = v.plano_id where p.aluno_id = ?::uuid" +
                ") x", String.class, id, id, id, id);
        assertThat(textos).doesNotContain("Objetivo fictício").doesNotContain("QWERTY");
        // Fica o que não é texto livre: nomes, ids, séries, repetições e vídeos.
        assertThat(textos).contains("Remada baixa na polia").contains("Alongamento fictício").contains("youtube.com")
                .contains("\"repsMax\": 6");
        assertThat(jdbc.queryForObject("select count(*) from plano_mobilidade_versao v join plano_mobilidade p on p.id = v.plano_id"
                + " where p.aluno_id = ?::uuid", Integer.class, id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?::uuid and carga is not null", Integer.class, id))
                .isEqualTo(cargas);
        // Só os planos DESTE aluno: o de outra pessoa da mesma consultoria segue com o texto.
        assertThat(jdbc.queryForObject("select rascunho::text from plano_treino where aluno_id = ?::uuid", String.class, outro.toString()))
                .contains("Objetivo fictício");
    }

    private JsonNode membro(String nome, Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + nome, "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", nome, "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** D5 (18/11): o nome de quem publicou o plano é de um membro da equipe e não sai na exportação do aluno. */
    @Test
    void exportarNaoLevaOAutorDaUltimaPublicacaoNemOCampoPorNome() throws Exception {
        JsonNode ficha = api.get("/alunos/" + alunoId, admin, 200);
        assertThat(ficha.get("ultimoPlanoPublicado").get("porNome").asString()).as("a ficha da equipe segue com o autor").isNotBlank();

        JsonNode dados = api.get("/alunos/" + alunoId + "/exportacao", admin, 200);

        assertThat(dados.get("cadastro").path("ultimoPlanoPublicado").isNull()).isTrue();
        assertThat(dados.toString()).doesNotContain("porNome").doesNotContain(ficha.get("ultimoPlanoPublicado").get("porNome").asString());
        assertThat(dados.get("treinos").get("itens")).as("as versões publicadas continuam na seção própria").hasSize(1);
    }

    @Test
    void exportarTrazOQueAConsultoriaGuardaComArquivoSemCacheEAuditoriaSemConteudo() throws Exception {
        var resposta = mvc.perform(MockMvcRequestBuilders.get("/alunos/" + alunoId + "/exportacao")
                .header("Authorization", ApiDeTeste.bearer(admin))).andReturn().getResponse();
        assertThat(resposta.getStatus()).isEqualTo(200);
        assertThat(resposta.getHeader("Content-Disposition")).contains("attachment").contains("dados-do-aluno.json");
        assertThat(resposta.getHeader("Cache-Control")).contains("no-store");
        JsonNode dados = json.readTree(resposta.getContentAsString(java.nio.charset.StandardCharsets.UTF_8));

        // A anotação interna da equipe nunca vai no arquivo entregue ao aluno.
        assertThat(dados.get("secoesOmitidas").valueStream().map(JsonNode::asString))
                .containsExactly("cuidadosDeSaude.anotacaoInterna");
        assertThat(dados.toString()).doesNotContain("Nota interna fictícia");
        assertThat(dados.get("cadastro").get("nome").asString()).isEqualTo(NOME);
        assertThat(dados.get("cadastro").get("objetivo").asString()).isEqualTo(OBJETIVO);
        assertThat(dados.get("pastas").get("itens")).hasSize(1);
        assertThat(dados.get("treinos").get("itens")).hasSize(1);
        assertThat(dados.get("dietas").get("itens").get(0).get("versoes").get(0).get("conteudo").get("ergogenicos"))
                .hasSize(1);
        assertThat(dados.get("registros").toString()).contains("Dor leve");
        assertThat(dados.get("pesos").get("itens").size()).isGreaterThanOrEqualTo(2);
        assertThat(dados.get("cuidadosDeSaude").get("itens")).hasSize(1);
        assertThat(dados.get("atualizacoes").get("itens").get(0).get("feedback").asString()).isEqualTo("Feedback fictício");
        assertThat(dados.get("pastas").get("truncado").asBoolean()).isFalse();

        List<Map<String, Object>> linhas = jdbc.queryForList(
                "select resumo, entidade, entidade_id from auditoria where acao = 'ALUNO_EXPORTADO' and entidade_id = ?::uuid",
                alunoId.toString());
        assertThat(linhas).hasSize(1);
        assertThat(linhas.get(0).get("resumo")).isEqualTo("Exportou os dados de um aluno.");
        assertThat(linhas.get(0).get("entidade_id").toString()).isEqualTo(alunoId.toString());
    }

    @Test
    void exportarLevaOsItensDeMobilidadeMarcadosEAAnonimizacaoOsMantem() throws Exception {
        var mobilidade = ApiDeTeste.mobilidade();
        api.publicarMobilidade(admin, alunoId, mobilidade.conteudo());
        String versao = api.get("/aluno/mobilidade", loginDoAluno, 200).get("mobilidade").get("id").asString();
        api.post("/aluno/mobilidade/registros", loginDoAluno, Map.of("registros", List.of(Map.of(
                "id", UUID.randomUUID().toString(), "planoVersaoId", versao, "secaoUid", mobilidade.secaoUid().toString(),
                "itemUid", mobilidade.itemUid().toString(), "data", hoje.toString(), "feito", true,
                "alteradoNoAparelhoEm", Instant.now().toString()))), 200);

        JsonNode dados = api.get("/alunos/" + alunoId + "/exportacao", admin, 200);
        assertThat(dados.get("mobilidadeRegistros").get("itens")).hasSize(1);
        assertThat(dados.get("mobilidadeRegistros").get("itens").get(0).get("itemUid").asString())
                .isEqualTo(mobilidade.itemUid().toString());
        assertThat(dados.get("mobilidadeRegistros").get("itens").get(0).get("feito").asBoolean()).isTrue();

        // Sem REGISTRO_LER a seção sai da exportação (e vem listada como omitida), como os registros do treino.
        JsonNode semRegistro = membro("Exportador sem registro",
                Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR"));
        JsonNode omitida = api.get("/alunos/" + alunoId + "/exportacao", semRegistro, 200);
        assertThat(omitida.has("mobilidadeRegistros")).isFalse();

        // A anonimização mantém os registros: não têm conteúdo pessoal, só feito ou não feito.
        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);
        assertThat(jdbc.queryForObject("select count(*) from mobilidade_registro where aluno_id = ?::uuid", Integer.class,
                alunoId.toString())).isEqualTo(1);
    }

    @Test
    void exportarLevaAsSessoesConcluidasComOComentarioEAAnonimizacaoApagaSoOComentario() throws Exception {
        String versao = api.get("/aluno/painel", loginDoAluno, 200).get("treino").get("versaoId").asString();
        String sessaoUid = api.get("/aluno/painel", loginDoAluno, 200).get("treino").get("conteudo").get("sessoes").get(0)
                .get("uid").asString();
        Map<String, Object> sessao = new LinkedHashMap<>();
        sessao.put("id", UUID.randomUUID().toString());
        sessao.put("planoVersaoId", versao);
        sessao.put("sessaoUid", sessaoUid);
        sessao.put("data", hoje.toString());
        sessao.put("concluida", true);
        sessao.put("resultado", "PARCIAL");
        sessao.put("duracaoSegundos", 2700);
        sessao.put("comentario", "Comentário fictício da sessão");
        sessao.put("alteradoNoAparelhoEm", Instant.now().toString());
        api.post("/aluno/sessoes-concluidas", loginDoAluno, Map.of("registros", List.of(sessao)), 200);

        // Com ALUNO_SENSIVEL_LER sai o comentário.
        JsonNode dados = api.get("/alunos/" + alunoId + "/exportacao", admin, 200);
        JsonNode item = dados.get("sessoesConcluidas").get("itens").get(0);
        assertThat(dados.get("sessoesConcluidas").get("itens")).hasSize(1);
        assertThat(item.get("resultado").asString()).isEqualTo("PARCIAL");
        assertThat(item.get("duracaoSegundos").asInt()).isEqualTo(2700);
        assertThat(item.get("comentario").asString()).isEqualTo("Comentário fictício da sessão");

        // ALUNO_EXPORTAR depende de ALUNO_SENSIVEL_LER (o perfil sem ela é recusado), então quem exporta sempre lê o comentário;
        // o serviço o deixa nulo sem a permissão por garantia (a rota do treinador, sim, tem o caso: SessaoConcluidaIntegrationTest).
        // Sem REGISTRO_LER a seção fica de fora, listada como omitida.
        JsonNode semRegistro = membro("Exportador sem registro de sessão", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR"));
        JsonNode omitida = api.get("/alunos/" + alunoId + "/exportacao", semRegistro, 200);
        assertThat(omitida.has("sessoesConcluidas")).isFalse();
        assertThat(omitida.get("secoesOmitidas").valueStream().map(JsonNode::asString)).contains("sessoesConcluidas");

        // A anonimização apaga o comentário e mantém a linha (resultado, duração e data).
        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);
        assertThat(jdbc.queryForObject("select count(*) from sessao_concluida where aluno_id = ?::uuid and resultado = 'PARCIAL' "
                + "and duracao_segundos = 2700", Integer.class, alunoId.toString())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from sessao_concluida where aluno_id = ?::uuid and comentario is not null",
                Integer.class, alunoId.toString())).isZero();
    }

    @Test
    void exportarLevaOsCamposNovosDaSessaoEAsNotasEAAnonimizacaoApagaNomeComentarioETextoDaNota() throws Exception {
        doThrow(new IllegalStateException("fora do ar")).when(bucket).apagar(anyString());
        JsonNode painel = api.get("/aluno/painel", loginDoAluno, 200).get("treino");
        String versao = painel.get("versaoId").asString();
        JsonNode sessaoDoPlano = painel.get("conteudo").get("sessoes").get(0);
        String sessaoUid = sessaoDoPlano.get("uid").asString();
        JsonNode exercicio = sessaoDoPlano.get("exercicios").get(0);
        Map<String, Object> sessao = new LinkedHashMap<>();
        sessao.put("id", UUID.randomUUID().toString());
        sessao.put("planoVersaoId", versao);
        sessao.put("sessaoUid", sessaoUid);
        sessao.put("data", hoje.toString());
        sessao.put("concluida", true);
        sessao.put("resultado", "COMPLETA");
        sessao.put("duracaoSegundos", 2700);
        sessao.put("nome", "Nome fictício do treino");
        sessao.put("inicioEm", Instant.now().minusSeconds(3000).toString());
        sessao.put("esforco", 6);
        sessao.put("comentario", "Comentário fictício da sessão");
        sessao.put("alteradoNoAparelhoEm", Instant.now().toString());
        api.post("/aluno/sessoes-concluidas", loginDoAluno, Map.of("registros", List.of(sessao)), 200);
        Map<String, Object> nota = new LinkedHashMap<>();
        nota.put("id", UUID.randomUUID().toString());
        nota.put("planoVersaoId", versao);
        nota.put("sessaoUid", sessaoUid);
        nota.put("exercicioUid", exercicio.get("uid").asString());
        nota.put("exercicioId", exercicio.get("exercicioId").asString());
        nota.put("data", hoje.toString());
        nota.put("texto", "Nota fictícia do exercício");
        nota.put("alteradoNoAparelhoEm", Instant.now().toString());
        assertThat(api.post("/aluno/notas-de-exercicio", loginDoAluno, Map.of("registros", List.of(nota)), 200)
                .get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");

        JsonNode dados = api.get("/alunos/" + alunoId + "/exportacao", admin, 200);
        JsonNode item = dados.get("sessoesConcluidas").get("itens").get(0);
        assertThat(item.get("nome").asString()).isEqualTo("Nome fictício do treino");
        assertThat(item.get("esforco").asInt()).isEqualTo(6);
        assertThat(item.get("inicioEm").isNull()).isFalse();
        assertThat(item.get("comNota").asBoolean()).isTrue();
        assertThat(dados.get("notasDeExercicio").get("itens")).hasSize(1);
        assertThat(dados.get("notasDeExercicio").get("itens").get(0).get("texto").asString()).isEqualTo("Nota fictícia do exercício");

        // Sem REGISTRO_LER a seção das notas fica de fora, listada como omitida.
        JsonNode semRegistro = membro("Exportador sem registro de nota", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR"));
        JsonNode omitida = api.get("/alunos/" + alunoId + "/exportacao", semRegistro, 200);
        assertThat(omitida.has("notasDeExercicio")).isFalse();
        assertThat(omitida.get("secoesOmitidas").valueStream().map(JsonNode::asString)).contains("notasDeExercicio");

        // Mídias do treino (foto e vídeo prontos e um vídeo pendente): saem do banco e os objetos entram na fila de remoção.
        List<UUID> midias = new java.util.ArrayList<>();
        for (String[] m : new String[][] {{"FOTO", "OK"}, {"VIDEO", "OK"}, {"VIDEO", "PENDENTE"}}) {
            UUID id = UUID.randomUUID();
            jdbc.update("insert into sessao_midia (id, consultoria_id, aluno_id, sessao_concluida_id, tipo, ordem, tamanho, content_type, "
                    + "situacao, objeto_chave) select ?, s.consultoria_id, s.aluno_id, s.id, ?, 1, 1000, 'image/jpeg', ?, ? "
                    + "from sessao_concluida s where s.aluno_id = ?::uuid", id, m[0], m[1], "chave-ficticia-" + id, alunoId.toString());
            midias.add(id);
        }
        // Outro aluno da mesma consultoria e uma mídia de outra consultoria não são tocados.
        UUID colega = api.criarAluno(admin, "Colega fictício");
        var treinoDoColega = ApiDeTeste.treino();
        api.publicarTreino(admin, colega, treinoDoColega.conteudo());
        JsonNode loginDoColega = api.convidarEEntrar(admin, colega);
        Map<String, Object> sessaoDoColega = new LinkedHashMap<>(sessao);
        sessaoDoColega.put("id", UUID.randomUUID().toString());
        sessaoDoColega.put("planoVersaoId", api.get("/aluno/painel", loginDoColega, 200).get("treino").get("versaoId").asString());
        sessaoDoColega.put("sessaoUid", treinoDoColega.sessaoUid().toString());
        api.marcarSerie(loginDoColega, sessaoDoColega.get("planoVersaoId").toString(), treinoDoColega, hoje);
        api.post("/aluno/sessoes-concluidas", loginDoColega, Map.of("registros", List.of(sessaoDoColega)), 200);
        UUID midiaDoColega = UUID.randomUUID();
        jdbc.update("insert into sessao_midia (id, consultoria_id, aluno_id, sessao_concluida_id, tipo, ordem, tamanho, content_type, "
                + "situacao, objeto_chave) select ?, s.consultoria_id, s.aluno_id, s.id, 'FOTO', 1, 1000, 'image/jpeg', 'OK', ? "
                + "from sessao_concluida s where s.aluno_id = ?", midiaDoColega, "chave-ficticia-" + midiaDoColega, colega);

        // A anonimização apaga o nome do treino, o comentário, o esforço (restrito desde 30/11) e o texto da nota; a linha (dia,
        // exercício) fica.
        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);
        assertThat(jdbc.queryForObject("select count(*) from sessao_concluida where aluno_id = ?::uuid and esforco is null "
                + "and nome is null and comentario is null", Integer.class, alunoId.toString())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from nota_de_exercicio where aluno_id = ?::uuid and texto is null",
                Integer.class, alunoId.toString())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from nota_de_exercicio where aluno_id = ?::uuid", Integer.class,
                alunoId.toString())).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from sessao_midia where aluno_id = ?::uuid", Integer.class,
                alunoId.toString())).isZero();
        for (UUID objeto : midias) {
            assertThat(jdbc.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, objeto))
                    .as(objeto.toString()).isEqualTo(1);
        }
        assertThat(jdbc.queryForObject("select count(*) from sessao_midia where id = ?", Integer.class, midiaDoColega)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from foto_remocao where objeto = ?", Integer.class, midiaDoColega)).isZero();
    }

    /**
     * Dois avisos de nota pendentes para o treinador (o do aluno e o de um colega), com o corpo que o push guarda (primeiro nome e
     * exercício, fictícios). Devolve {@code [doAluno, doColega]}.
     */
    private UUID[] pushesDeNotaPendentes() throws Exception {
        UUID colega = api.criarAluno(admin, "Colega Fictício da Nota");
        UUID doAluno = UUID.randomUUID();
        UUID doColega = UUID.randomUUID();
        String insere = "insert into push_envio (id, consultoria_id, usuario_id, tipo, corpo, referencia) "
                + "select ?, consultoria_id, ?::uuid, 'NOTA_NO_TREINO', ?, ? from aluno where id = ?";
        String treinador = admin.path("usuario").path("id").asString();
        jdbc.update(insere, doAluno, treinador, "Maria escreveu uma nota em Remada fictícia", alunoId, alunoId);
        jdbc.update(insere, doColega, treinador, "Colega escreveu uma nota em Remada fictícia", colega, alunoId);
        return new UUID[] {doAluno, doColega};
    }

    private String corpoDoPush(UUID id) {
        return jdbc.queryForObject("select corpo from push_envio where id = ?", String.class, id);
    }

    @Test
    void anonimizarApagaOCorpoDoPushPendenteDeNotaDoAlunoESoDele() throws Exception {
        UUID[] pushes = pushesDeNotaPendentes();
        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);
        // O aviso continua na fila (sai com o corpo genérico do tipo), sem o primeiro nome nem o exercício.
        assertThat(corpoDoPush(pushes[0])).isNull();
        assertThat(corpoDoPush(pushes[1])).isEqualTo("Colega escreveu uma nota em Remada fictícia");
    }

    @Test
    void anonimizarApagaOSinoDoUsuarioDoAlunoESoDele() throws Exception {
        UUID usuarioDoAluno = jdbc.queryForObject("select usuario_id from aluno where id = ?", UUID.class, alunoId);
        UUID comunicado = UUID.randomUUID();
        UUID outro = jdbc.queryForObject("select id from usuario where consultoria_id = (select consultoria_id from aluno where id = ?) and id <> ? limit 1",
                UUID.class, alunoId, usuarioDoAluno);
        String insere = "insert into notificacao (id, consultoria_id, usuario_id, tipo, titulo, texto, chave) "
                + "select gen_random_uuid(), consultoria_id, ?, 'TESTE', 'Aviso', 'Texto', 'chave-sino' from aluno where id = ?";
        jdbc.update(insere, usuarioDoAluno, alunoId);
        jdbc.update(insere, outro, alunoId);
        jdbc.update("insert into comunicado (id, titulo, resumo, corpo, publico, publicar_em) values (?, 't', 'r', 'c', 'TODOS', now())", comunicado);
        jdbc.update("insert into comunicado_leitura (usuario_id, comunicado_id, consultoria_id) select ?, ?, consultoria_id from aluno where id = ?",
                usuarioDoAluno, comunicado, alunoId);
        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);
        assertThat(jdbc.queryForObject("select count(*) from notificacao where usuario_id = ?", Integer.class, usuarioDoAluno)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from notificacao where usuario_id = ?", Integer.class, outro)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from comunicado_leitura where usuario_id = ?", Integer.class, usuarioDoAluno)).isZero();
        jdbc.update("delete from comunicado where id = ?", comunicado);
    }

    @Test
    void excluirAContaApagaOCorpoDoPushPendenteDeNotaDoAlunoESoDele() throws Exception {
        UUID[] pushes = pushesDeNotaPendentes();
        api.post("/aluno/conta/excluir", loginDoAluno, Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        assertThat(corpoDoPush(pushes[0])).isNull();
        assertThat(corpoDoPush(pushes[1])).isEqualTo("Colega escreveu uma nota em Remada fictícia");
    }

    @Test
    void excluirAContaLimpaOTextoDaNotaEMantemANotaOAvisoEAVersaoDoTreino() throws Exception {
        UUID nota = notaDoAluno();
        jdbc.update("insert into aviso_nota_no_treino (id, consultoria_id, aluno_id, nota_id) select gen_random_uuid(), consultoria_id, "
                + "aluno_id, id from nota_de_exercicio where id = ?", nota);
        api.post("/aluno/conta/excluir", loginDoAluno, Map.of("senha", ApiDeTeste.SENHA, "confirmacao", "EXCLUIR"), 204);
        // A exclusão é a anonimização: não apaga a versão do treino (o cascade da nota não roda), só limpa o texto da nota.
        assertThat(jdbc.queryForObject("select count(*) from nota_de_exercicio n join plano_treino_versao v on v.id = n.plano_versao_id "
                + "where n.id = ? and n.texto is null", Integer.class, nota)).isEqualTo(1);
        // O aviso só tem ids e datas: fica.
        assertThat(jdbc.queryForObject("select count(*) from aviso_nota_no_treino where nota_id = ?", Integer.class, nota)).isEqualTo(1);
    }

    /** Uma nota com texto do aluno no primeiro exercício do treino publicado; devolve o id. */
    private UUID notaDoAluno() throws Exception {
        JsonNode sessaoDoPlano = api.get("/aluno/painel", loginDoAluno, 200).get("treino");
        String versao = sessaoDoPlano.get("versaoId").asString();
        sessaoDoPlano = sessaoDoPlano.get("conteudo").get("sessoes").get(0);
        JsonNode exercicio = sessaoDoPlano.get("exercicios").get(0);
        UUID id = UUID.randomUUID();
        Map<String, Object> nota = new LinkedHashMap<>();
        nota.put("id", id.toString());
        nota.put("planoVersaoId", versao);
        nota.put("sessaoUid", sessaoDoPlano.get("uid").asString());
        nota.put("exercicioUid", exercicio.get("uid").asString());
        nota.put("exercicioId", exercicio.get("exercicioId").asString());
        nota.put("data", hoje.toString());
        nota.put("texto", "Nota fictícia do exercício");
        nota.put("alteradoNoAparelhoEm", Instant.now().toString());
        assertThat(api.post("/aluno/notas-de-exercicio", loginDoAluno, Map.of("registros", List.of(nota)), 200)
                .get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
        return id;
    }

    @Test
    void exportarLevaOsCardiosEAAnonimizacaoApagaSoOsDadosDeSaude() throws Exception {
        UUID feito = cardioAvulso(loginDoAluno);
        UUID removido = cardioAvulso(loginDoAluno);
        api.post("/aluno/cardios", loginDoAluno, Map.of("registros",
                List.of(cardio(removido, true, Instant.now().plusSeconds(60)))), 200);
        UUID colega = api.criarAluno(admin, "Colega Fictício do Cardio");
        UUID doColega = cardioAvulso(api.convidarEEntrar(admin, colega));
        // A API grava batimento e calorias nulos enquanto a trava de privacidade (D15) está ligada: preenchidos direto no banco.
        jdbc.update("update registro_cardio set batimento_medio = 141, calorias = 320, esforco = 7 where id in (?, ?, ?)",
                feito, removido, doColega);

        JsonNode itens = api.get("/alunos/" + alunoId + "/exportacao", admin, 200).get("cardios").get("itens");
        assertThat(itens).hasSize(2);
        assertThat(itens.valueStream().map(i -> i.get("removido").asBoolean())).containsExactlyInAnyOrder(false, true);
        for (JsonNode item : itens) {
            assertThat(item.get("duracaoSeg").asInt()).isEqualTo(1200);
            assertThat(item.get("batimentoMedio").asInt()).isEqualTo(141);
            assertThat(item.get("calorias").asInt()).isEqualTo(320);
            assertThat(item.get("esforco").asInt()).isEqualTo(7);
        }
        // Sem REGISTRO_LER a seção fica de fora, como os registros do treino.
        JsonNode semRegistro = membro("Exportador sem registro de cardio",
                Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR"));
        assertThat(api.get("/alunos/" + alunoId + "/exportacao", semRegistro, 200).has("cardios")).isFalse();

        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);

        assertThat(jdbc.queryForObject("select count(*) from registro_cardio where aluno_id = ? and duracao_seg = 1200"
                + " and distancia_m = 3000 and batimento_medio is null and calorias is null and esforco is null",
                Integer.class, alunoId)).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from registro_cardio where aluno_id = ? and batimento_medio = 141"
                + " and calorias = 320 and esforco = 7", Integer.class, colega)).isEqualTo(1);
    }

    private UUID cardioAvulso(JsonNode login) throws Exception {
        UUID id = UUID.randomUUID();
        assertThat(api.post("/aluno/cardios", login, Map.of("registros", List.of(cardio(id, false, Instant.now()))), 200)
                .get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");
        return id;
    }

    private Map<String, Object> cardio(UUID id, boolean removido, Instant alteradoEm) {
        return Map.of("id", id.toString(), "data", hoje.toString(), "tipo", "ESTEIRA", "duracaoSeg", 1200, "distanciaM", 3000,
                "removido", removido, "alteradoNoAparelhoEm", alteradoEm.toString());
    }

    @Test
    void exportarSoLeOQueAPermissaoDeCadaSecaoDeixa() throws Exception {
        // Só as três permissões que a dependência garante: nada de plano, registro, atualização, anamnese, inscrição nem agenda.
        JsonNode minimo = membro("Exportador mínimo", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR"));
        JsonNode dados = api.get("/alunos/" + alunoId + "/exportacao", minimo, 200);
        assertThat(dados.get("secoesOmitidas").valueStream().map(JsonNode::asString))
                .containsExactlyInAnyOrder("treinos", "dietas", "mobilidades", "registros", "mobilidadeRegistros", "sessoesConcluidas", "notasDeExercicio", "avisosDeNotaNoTreino",
                        "atualizacoes", "anamneses", "inscricao", "financeiro", "compromissos", "avisosDeCompromisso", "agua", "contratos",
                        "comunidade", "regrasDeAtencao", "placasDosExercicios", "aparelhos", "academia", "ultimoSinalDeTreino", "satisfacao", "marcacoesDaDieta", "preferenciaDeAgua", "fotosHistoricas", "exames", "mensagensDasAutomacoes", "gamificacao", "reservas", "cardios",
                        "avisosPeloWhatsApp.cobranca", "cuidadosDeSaude.anotacaoInterna",
                        "paginaDaConsultoria", "conversasDoWhatsApp", "ligacoesDeExercicio");
        assertThat(dados.has("treinos")).isFalse();
        assertThat(dados.has("anamneses")).isFalse();
        assertThat(dados.has("dietas")).isFalse();
        assertThat(dados.has("registros")).isFalse();
        assertThat(dados.has("atualizacoes")).isFalse();
        assertThat(dados.get("pesos").get("itens")).isNotEmpty();
        assertThat(dados.get("cuidadosDeSaude").get("itens")).hasSize(1);

        // Com a dieta mas sem ERGOGENICO_LER, a medicação não sai.
        JsonNode comDieta = membro("Exportador com dieta",
                Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR", "DIETA_LER"));
        JsonNode versao = api.get("/alunos/" + alunoId + "/exportacao", comDieta, 200)
                .get("dietas").get("itens").get(0).get("versoes").get(0).get("conteudo");
        assertThat(versao.get("refeicoes")).hasSize(1);
        assertThat(versao.path("ergogenicos").isMissingNode() || versao.path("ergogenicos").isNull()).isTrue();
    }

    @Test
    void exportarEAnonimizarExigemAPermissaoEOAlunoDaConsultoria() throws Exception {
        JsonNode semPermissao = membro("Sem privacidade", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_ALTERAR",
                "ALUNO_SENSIVEL_ALTERAR"));
        api.get("/alunos/" + alunoId + "/exportacao", semPermissao, 403);
        api.post("/alunos/" + alunoId + "/anonimizar", semPermissao, Map.of("nomeConfirmado", NOME), 403);
        api.get("/alunos/" + alunoId + "/exportacao", loginDoAluno, 403);

        JsonNode outraConsultoria = api.novoTreinador();
        api.get("/alunos/" + alunoId + "/exportacao", outraConsultoria, 404);
        api.post("/alunos/" + alunoId + "/anonimizar", outraConsultoria, Map.of("nomeConfirmado", NOME), 404);
        api.get("/alunos/" + alunoId + "/exportacao", null, 401);
    }

    @Test
    void exportarLevaCpfEnderecoETelefoneEAnonimizarApagaOsTres() throws Exception {
        String cpf = Documentos.cpf();
        JsonNode ficha = api.get("/alunos/" + alunoId, admin, 200);
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", NOME);
        corpo.put("email", emailDoAluno);
        corpo.put("objetivo", OBJETIVO);
        corpo.put("telefone", "(45) 99999-8888");
        corpo.put("cpf", cpf);
        corpo.put("endereco", Map.of("cep", "85800-000", "logradouro", "Rua Fictícia Quinze", "numero", "15", "cidade", "Cidade Exemplo", "uf", "PR"));
        corpo.put("versao", ficha.get("versao").asLong());
        api.put("/alunos/" + alunoId, admin, corpo, 200);

        // A exportação leva os três (cada um atrás da permissão da ficha: telefone com ALUNO_LER, CPF e endereço com SENSIVEL_LER).
        for (JsonNode quem : List.of(admin, membro("Exportador mínimo com cadastro", Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR")))) {
            JsonNode cadastro = api.get("/alunos/" + alunoId + "/exportacao", quem, 200).get("cadastro");
            assertThat(cadastro.get("cpf").asString()).isEqualTo(cpf);
            assertThat(cadastro.get("telefone").asString()).isEqualTo("(45) 99999-8888");
            assertThat(cadastro.get("endereco").get("logradouro").asString()).isEqualTo("Rua Fictícia Quinze");
            assertThat(cadastro.get("endereco").get("cep").asString()).isEqualTo("85800-000");
        }
        // Nenhum dos três foi parar na auditoria.
        assertThat(jdbc.queryForObject("select count(*) from auditoria where entidade_id = ?::uuid and (resumo like '%Quinze%' or resumo like '%' || ? || '%' or resumo like '%99999%')",
                Integer.class, alunoId.toString(), cpf)).isZero();

        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 200);

        String id = alunoId.toString();
        assertThat(jdbc.queryForObject("select count(*) from aluno where id = ?::uuid and cpf is null and cep is null and logradouro is null"
                + " and numero is null and complemento is null and bairro is null and cidade is null and uf is null", Integer.class, id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select telefone from usuario where id = (select usuario_id from aluno where id = ?::uuid)", String.class, id)).isNull();
        String exportado = api.get("/alunos/" + alunoId + "/exportacao", admin, 200).toString();
        for (String texto : List.of(cpf, Documentos.semPontuacao(cpf), "Quinze", "99999-8888", "85800-000", "Cidade Exemplo")) {
            assertThat(exportado).as("exportação sem o dado apagado").doesNotContain(texto);
        }
    }

    @Test
    void anonimizarExigeAlunoInativoENomeCerto() throws Exception {
        JsonNode ativo = api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 409);
        assertThat(ativo.get("codigo").asString()).isEqualTo("ALUNO_ATIVO");

        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        JsonNode errado = api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", "Outra Pessoa"), 422);
        assertThat(errado.get("codigo").asString()).isEqualTo("NOME_NAO_CONFERE");
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", " "), 400);
        assertThat(jdbc.queryForObject("select count(*) from registro_peso where aluno_id = ?::uuid", Integer.class,
                alunoId.toString())).isPositive();
    }

    @Test
    void anonimizarApagaOPessoalMantemAsContagensEFechaAsPortas() throws Exception {
        String id = alunoId.toString();
        String recorde = UUID.randomUUID().toString();
        jdbc.update("update aluno set perfil_recordes = ? where id = ?::uuid", recorde, id);
        assertThat(api.get("/alunos/" + alunoId + "/exportacao", admin, 200).get("comunidade").get("perfil").get("recordesEmDestaque")
                .get(0).asString()).isEqualTo(recorde);
        int series = jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?::uuid", Integer.class, id);
        int pastas = jdbc.queryForObject("select count(*) from pasta_plano where aluno_id = ?::uuid", Integer.class, id);
        int treinos = jdbc.queryForObject("select count(*) from plano_treino where aluno_id = ?::uuid", Integer.class, id);
        String usuarioId = jdbc.queryForObject("select usuario_id::text from aluno where id = ?::uuid", String.class, id);
        assertThat(series).isPositive();
        int versoesDeDieta = jdbc.queryForObject("select count(*) from plano_dieta_versao v join plano_dieta p on p.id = v.plano_id"
                + " where p.aluno_id = ?::uuid", Integer.class, id);
        assertThat(versoesDeDieta).isPositive();

        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        JsonNode anonimo = api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME.toLowerCase(java.util.Locale.ROOT)), 200);
        assertThat(anonimo.get("nome").asString()).isEqualTo("Aluno anonimizado");
        assertThat(anonimo.get("anonimizado").asBoolean()).isTrue();
        assertThat(anonimo.get("ativo").asBoolean()).isFalse();
        assertThat(anonimo.path("email").isNull() || anonimo.path("email").isMissingNode()).isTrue();
        assertThat(anonimo.has("objetivo")).isFalse();
        assertThat(anonimo.has("observacoes")).isFalse();

        // Apagado.
        assertThat(jdbc.queryForObject("select perfil_recordes is null from aluno where id = ?::uuid", Boolean.class, id)).isTrue();
        for (String tabela : List.of("registro_peso", "cuidado_saude", "plano_dieta")) {
            assertThat(jdbc.queryForObject("select count(*) from " + tabela + " where aluno_id = ?::uuid", Integer.class, id))
                    .as(tabela).isZero();
        }
        assertThat(jdbc.queryForObject("select count(*) from plano_dieta_versao v where not exists "
                + "(select 1 from plano_dieta p where p.id = v.plano_id)", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from atualizacao where aluno_id = ?::uuid and "
                + "(feedback is not null or respostas <> '{}'::jsonb or atraso_motivo is not null)", Integer.class, id)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?::uuid and observacao is not null",
                Integer.class, id)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from aluno where id = ?::uuid and objetivo is null and observacoes is null"
                + " and email is null and convite_hash is null and anonimizado_em is not null", Integer.class, id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from plataforma.refresh_token where sujeito = ?", Integer.class,
                usuarioId)).isZero();
        Map<String, Object> usuario = jdbc.queryForMap("select nome, email, telefone, ativo from usuario where id = ?::uuid", usuarioId);
        assertThat(usuario.get("nome")).isEqualTo("Aluno anonimizado");
        assertThat(usuario.get("email").toString()).startsWith("anonimizado+").endsWith("@anonimizado.invalid");
        assertThat(usuario.get("telefone")).isNull();
        assertThat(usuario.get("ativo")).isEqualTo(false);
        // O nome não sobrou nos títulos.
        assertThat(jdbc.queryForObject("select count(*) from plano_treino where aluno_id = ?::uuid and titulo like '%Maria%'",
                Integer.class, id)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from plano_treino_versao v join plano_treino p on p.id = v.plano_id"
                + " where p.aluno_id = ?::uuid and v.titulo like '%Maria%'", Integer.class, id)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from pasta_plano where aluno_id = ?::uuid and titulo like '%Maria%'",
                Integer.class, id)).isZero();

        // Mantido para as contagens.
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?::uuid", Integer.class, id)).isEqualTo(series);
        assertThat(jdbc.queryForObject("select count(*) from pasta_plano where aluno_id = ?::uuid", Integer.class, id)).isEqualTo(pastas);
        assertThat(jdbc.queryForObject("select count(*) from plano_treino where aluno_id = ?::uuid", Integer.class, id)).isEqualTo(treinos);
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?::uuid and carga is not null and repeticoes is not null",
                Integer.class, id)).isEqualTo(series);

        // Ninguém acha o nome antigo, o login antigo morreu e o cadastro não volta.
        assertThat(api.get("/alunos?busca=Maria&situacao=TODOS", admin, 200).get("itens")).isEmpty();
        api.post("/auth/login", null, Map.of("email", emailDoAluno, "senha", ApiDeTeste.SENHA), 401);
        api.get("/eu", loginDoAluno, 401);
        assertThat(api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", true), 409).get("codigo").asString())
                .isEqualTo("ALUNO_ANONIMIZADO");
        JsonNode detalhe = api.get("/alunos/" + alunoId, admin, 200);
        Map<String, Object> edicao = new LinkedHashMap<>();
        edicao.put("nome", "Maria Fictícia Voltou");
        edicao.put("versao", detalhe.get("versao").asLong());
        assertThat(api.put("/alunos/" + alunoId, admin, edicao, 409).get("codigo").asString()).isEqualTo("ALUNO_ANONIMIZADO");
        assertThat(api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", NOME), 409)
                .get("codigo").asString()).isEqualTo("ALUNO_ANONIMIZADO");
        api.post("/alunos/" + alunoId + "/convite", admin, null, 409);
        // Nada de dado de saúde novo num cadastro anonimizado (peso, cuidado de saúde, pasta, plano).
        for (var gravar : List.<Map.Entry<String, Map<String, Object>>>of(
                Map.entry("/pesos", Map.of("data", hoje.minusDays(1), "pesoKg", "70.00")),
                Map.entry("/cuidados", Map.of("tipo", "LESAO", "regiao", "JOELHO")),
                Map.entry("/pastas", Map.of("titulo", "Período fictício")),
                Map.entry("/planos-treino", Map.of("titulo", "Treino fictício")))) {
            assertThat(api.post("/alunos/" + alunoId + gravar.getKey(), admin, gravar.getValue(), 409).get("codigo").asString())
                    .as(gravar.getKey()).isEqualTo("ALUNO_ANONIMIZADO");
        }

        // A exportação do anonimizado não tem o que foi apagado.
        String exportado = api.get("/alunos/" + alunoId + "/exportacao", admin, 200).toString();
        for (String texto : List.of("Maria", emailDoAluno, OBJETIVO, "Observação fictícia", "Dor leve", "Obs de peso", "Feedback fictício",
                "OMBRO", "Dor fictícia")) {
            assertThat(exportado).as(texto).doesNotContain(texto);
        }

        // Auditoria: resumo fixo, sem nome.
        List<Map<String, Object>> linhas = jdbc.queryForList(
                "select resumo, entidade_id from auditoria where acao = 'ALUNO_ANONIMIZADO' and entidade_id = ?::uuid", id);
        assertThat(linhas).hasSize(1);
        assertThat(linhas.get(0).get("resumo")).isEqualTo("Anonimizou o cadastro de um aluno.");
        assertThat(linhas.get(0).get("entidade_id").toString()).isEqualTo(id);
        assertThat(jdbc.queryForObject("select count(*) from auditoria where entidade_id = ?::uuid and resumo like '%Maria%'",
                Integer.class, id)).isZero();
    }
}
