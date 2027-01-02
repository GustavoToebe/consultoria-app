package br.com.treinos.api.ligacoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Alternativa;
import br.com.treinos.api.treino.ConteudoTreino.Cardio;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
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
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Ligar à biblioteca o nome digitado no treino (item 52): sem versão nova, sem recorde falso, sem perder série do aparelho
 * sem internet, desfazendo só o que a ligação marcou. Dados fictícios.
 */
@AutoConfigureMockMvc
class LigacaoDeExercicioIntegrationTest extends AbstractIntegrationTest {

    private static final String DIGITADO = "Remo fictício digitado";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;
    private JsonNode aluno;
    private UUID alvo;
    private UUID alternativa;
    private UUID jaLigado;
    private final UUID sessaoUid = UUID.randomUUID();
    private final UUID digitadoUid = UUID.randomUUID();
    private final UUID digitadoSerie = UUID.randomUUID();
    private final UUID outroUid = UUID.randomUUID();
    private final UUID outroSerie = UUID.randomUUID();
    private String planoId;
    private String versaoId;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alvo = api.criarExercicio(treinador, "Remada fictícia da biblioteca");
        alternativa = api.criarExercicio(treinador, "Alternativa fictícia");
        jaLigado = api.criarExercicio(treinador, "Outro exercício fictício");
        alunoId = api.criarAluno(treinador, "Aluno Fictício");
        planoId = api.publicarTreino(treinador, alunoId, conteudo()).get("plano").get("id").asString();
        aluno = api.convidarEEntrar(treinador, alunoId);
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
    }

    @Test
    void ligarNaoMudaAVersaoNaoCriaRecordeNemPontosEOPainelPassaATerOExercicio() throws Exception {
        enviar(registro(UUID.randomUUID(), digitadoUid, digitadoSerie, "40", hoje.minusDays(3), null));
        enviar(registro(UUID.randomUUID(), digitadoUid, digitadoSerie, "50", hoje, null));
        long xp = api.get("/aluno/gamificacao", aluno, 200).get("xp").asLong();
        List<String> medalhas = medalhas();
        String antes = versaoGravada();

        JsonNode pendentes = api.get("/ligacoes-de-exercicio/pendentes", treinador, 200);
        assertThat(pendentes.get("trocaLivreLigada").isBoolean()).isTrue();
        // Os modelos de fábrica também têm nomes digitados: os dos alunos vêm primeiro na lista.
        assertThat(pendentes.get("nomes").get(0).get("nome").asString()).isEqualTo(DIGITADO);
        assertThat(pendentes.get("nomes").get(0).get("alunos").asInt()).isEqualTo(1);

        JsonNode r = ligar(DIGITADO, alvo);
        assertThat(r.get("ligado").asBoolean()).isTrue();
        assertThat(r.get("alunos").asInt()).isEqualTo(1);
        assertThat(r.get("series").asInt()).isEqualTo(2);
        assertThat(versaoGravada()).isEqualTo(antes);
        assertThat(api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString()).isEqualTo(versaoId);
        assertThat(idNoPainel(0)).isEqualTo(alvo.toString());

        // Carga maior enviada depois de ligar, datada até o dia da ligação: dispara o recálculo e não vira recorde nem ponto.
        enviar(registro(UUID.randomUUID(), digitadoUid, digitadoSerie, "60", hoje.minusDays(1), null));
        assertThat(api.get("/recordes/semana", treinador, 200).get("total").asInt()).isZero();
        assertThat(api.get("/aluno/gamificacao", aluno, 200).get("xp").asLong()).isEqualTo(xp);
        assertThat(medalhas()).isEqualTo(medalhas);

        // De novo o mesmo nome: nada a fazer, sem linha duplicada.
        assertThat(ligar(DIGITADO, alvo).get("motivo").asString()).isEqualTo("NADA_A_LIGAR");
        assertThat(pendente(treinador)).isNull();
        JsonNode ligados = api.get("/ligacoes-de-exercicio", treinador, 200).get("ligados");
        assertThat(ligados).hasSize(1);
        assertThat(ligados.get(0).get("exercicioNome").asString()).isEqualTo("Remada fictícia da biblioteca");

        // Controle: com a ligação dois dias mais antiga, a série de hoje é recorde e pontua (a regra não está só calando tudo).
        jdbc.update("update ligacao_de_exercicio set criada_em = criada_em - interval '2 days' where aluno_id = ?", alunoId);
        enviar(registro(UUID.randomUUID(), digitadoUid, digitadoSerie, "70", hoje, null));
        assertThat(api.get("/recordes/semana", treinador, 200).get("total").asInt()).isPositive();
        assertThat(api.get("/aluno/gamificacao", aluno, 200).get("xp").asLong()).isGreaterThan(xp);
    }

    @Test
    void cardioNotaEPlanoCopiadoSeguemALigacaoEODesfazer() throws Exception {
        String esteiraDigitada = "Esteira fictícia digitada";
        UUID esteira = UUID.fromString(api.post("/exercicios", treinador,
                Map.of("nome", "Esteira fictícia da biblioteca", "modalidade", "CARDIO"), 200).get("id").asString());
        UUID corredor = api.criarAluno(treinador, "Outro Aluno Fictício");
        UUID serieDoCardio = UUID.randomUUID();
        ExercicioPlano cardio = new ExercicioPlano(digitadoUid, null, esteiraDigitada, "CARDIO", null, null, null, "nenhuma",
                List.of(Serie.de(serieDoCardio, null, null, null, null).comCardio(new Cardio(10, null, null, 2, null))));
        api.publicarTreino(treinador, corredor, new ConteudoTreino("Objetivo fictício", null,
                List.of(new Sessao(sessaoUid, "Cardio", 1, "TREINO", null, null, null, List.of(cardio)))));
        JsonNode loginDoCorredor = api.convidarEEntrar(treinador, corredor);

        UUID nota = UUID.randomUUID();
        Map<String, Object> corpoDaNota = new LinkedHashMap<>(registro(nota, digitadoUid, digitadoSerie, "1", hoje, null));
        corpoDaNota.keySet().removeAll(List.of("serieUid", "carga", "repeticoes", "concluida"));
        corpoDaNota.put("texto", "Nota fictícia");
        api.post("/aluno/notas-de-exercicio", aluno, Map.of("registros", List.of(corpoDaNota)), 200);

        Map<String, Object> corrida = new LinkedHashMap<>(registro(UUID.randomUUID(), digitadoUid, serieDoCardio, "1", hoje, null));
        corrida.keySet().removeAll(List.of("carga", "repeticoes", "concluida"));
        corrida.put("planoVersaoId", api.get("/aluno/painel", loginDoCorredor, 200).get("treino").get("versaoId").asString());
        corrida.put("tipo", "ESTEIRA");
        corrida.put("duracaoSeg", 600);
        corrida.put("removido", false);
        assertThat(api.post("/aluno/cardios", loginDoCorredor, Map.of("registros", List.of(corrida)), 200)
                .get("resultados").get(0).get("situacao").asString()).isEqualTo("ACEITO");

        ligar(DIGITADO, alvo);
        api.post("/ligacoes-de-exercicio", treinador, Map.of("itens",
                List.of(Map.of("nome", esteiraDigitada, "cardio", true, "exercicioId", esteira.toString()))), 200);
        String daNota = "select exercicio_id from nota_de_exercicio where aluno_id = ?";
        String doCardio = "select exercicio_id from registro_cardio where aluno_id = ?";
        assertThat(jdbc.queryForObject(daNota, UUID.class, alunoId)).isEqualTo(alvo);
        assertThat(jdbc.queryForObject(doCardio, UUID.class, corredor)).isEqualTo(esteira);

        UUID copia = api.criarAluno(treinador, "Aluno Fictício da Cópia");
        api.post("/planos-treino/" + planoId + "/copiar-para-aluno", treinador,
                Map.of("alunoId", copia.toString(), "titulo", "Plano copiado"), 200);
        String ativasDaCopia = "select count(*) from ligacao_de_exercicio where aluno_id = ? and desfeita_em is null";
        assertThat(jdbc.queryForObject(ativasDaCopia, Integer.class, copia)).isEqualTo(1);

        desfazer(DIGITADO, alvo);
        api.post("/ligacoes-de-exercicio/desfazer", treinador, Map.of("itens",
                List.of(Map.of("nome", esteiraDigitada, "cardio", true, "exercicioId", esteira.toString()))), 200);

        assertThat(jdbc.queryForObject(daNota, UUID.class, alunoId)).isNull();
        assertThat(jdbc.queryForObject(doCardio, UUID.class, corredor)).isNull();
        assertThat(jdbc.queryForObject(ativasDaCopia, Integer.class, copia)).isZero();
    }

    @Test
    void aparelhoSemInternetNaoPerdeSerieDepoisDeLigarNemDepoisDeDesfazer() throws Exception {
        ligar(DIGITADO, alvo);

        // Pacote antigo: manda sem exercício e a série já nasce etiquetada.
        UUID antiga = UUID.randomUUID();
        enviar(registro(antiga, digitadoUid, digitadoSerie, "40", hoje, null));
        assertThat(exercicioDa(antiga)).isEqualTo(alvo);
        // Trocar só hoje depois de ligar: fica a alternativa, sem a marca da ligação.
        UUID trocada = UUID.randomUUID();
        enviar(registro(trocada, digitadoUid, digitadoSerie, "30", hoje.minusDays(1), alternativa));
        assertThat(exercicioDa(trocada)).isEqualTo(alternativa);
        assertThat(ligacaoDa(trocada)).isNull();

        assertThat(desfazer(DIGITADO, alvo).get("series").asInt()).isEqualTo(1);
        assertThat(exercicioDa(antiga)).isNull();
        assertThat(ligacaoDa(antiga)).isNull();
        assertThat(exercicioDa(trocada)).isEqualTo(alternativa);
        assertThat(idNoPainel(0)).isNull();

        // Pacote com a ligação, enviado depois do desfazer (inclusive em placas): a série entra, sem o exercício desfeito.
        UUID comIdDesfeito = UUID.randomUUID();
        Map<String, Object> placas = registro(comIdDesfeito, digitadoUid, digitadoSerie, "30", hoje.minusDays(2), alvo);
        placas.put("placas", 6);
        placas.put("pesoDaPlacaKg", "5");
        enviar(placas);
        assertThat(exercicioDa(comIdDesfeito)).isNull();
        assertThat(jdbc.queryForObject("select placas from execucao_serie where id = ?", Integer.class, comIdDesfeito)).isEqualTo(6);
        assertThat(jdbc.queryForObject("select count(*) from execucao_serie where aluno_id = ?", Integer.class, alunoId)).isEqualTo(3);
    }

    @Test
    void desfazerDevolveSoOQueALigacaoMarcouInclusiveDepoisDeRepublicar() throws Exception {
        UUID doOutro = UUID.randomUUID();
        enviar(registro(doOutro, outroUid, outroSerie, "20", hoje, null));
        ligar(DIGITADO, alvo);

        // O editor abre o rascunho já com o exercício e publica: o id da ligação não entra na versão nova.
        JsonNode plano = api.get("/planos-treino/" + planoId, treinador, 200);
        JsonNode rascunho = plano.get("rascunho");
        assertThat(rascunho.get("sessoes").get(0).get("exercicios").get(0).get("exercicioId").asString()).isEqualTo(alvo.toString());
        JsonNode salvo = api.put("/planos-treino/" + planoId + "/rascunho", treinador,
                ApiDeTeste.rascunho("Plano de teste", rascunho, plano.get("plano").get("versao").asLong()), 200);
        api.post("/planos-treino/" + planoId + "/publicar", treinador,
                Map.of("versao", salvo.get("plano").get("versao").asLong(), "confirmarAvisos", true), 200);
        assertThat(versaoGravada()).doesNotContain(alvo.toString());
        versaoId = api.get("/aluno/painel", aluno, 200).get("treino").get("versaoId").asString();
        assertThat(idNoPainel(0)).isEqualTo(alvo.toString());
        UUID naNova = UUID.randomUUID();
        enviar(registro(naNova, digitadoUid, digitadoSerie, "45", hoje.minusDays(1), alvo));
        assertThat(ligacaoDa(naNova)).isNotNull();

        desfazer(DIGITADO, alvo);

        assertThat(exercicioDa(naNova)).isNull();
        assertThat(exercicioDa(doOutro)).isEqualTo(jaLigado);
    }

    @Test
    void editorAbertoAntesDeDesfazerLevaConflitoENaoRegravaOExercicio() throws Exception {
        ligar(DIGITADO, alvo);
        String caminho = "/planos-treino/" + planoId;
        JsonNode aberto = api.get(caminho, treinador, 200);
        Object antigo = ApiDeTeste.rascunho("Plano de teste", aberto.get("rascunho"), aberto.get("plano").get("versao").asLong());

        desfazer(DIGITADO, alvo);

        // O primeiro e o segundo salvar do editor antigo: nenhum passa.
        assertThat(api.put(caminho + "/rascunho", treinador, antigo, 409).get("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(api.put(caminho + "/rascunho", treinador, antigo, 409).get("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        JsonNode recarregado = api.get(caminho, treinador, 200);
        assertThat(recarregado.get("rascunho").get("sessoes").get(0).get("exercicios").get(0).path("exercicioId").asString(null))
                .isNull();
        // Escolher o mesmo exercício à mão depois de recarregar vale e fica gravado.
        api.put(caminho + "/rascunho", treinador, ApiDeTeste.rascunho("Plano de teste", aberto.get("rascunho"),
                recarregado.get("plano").get("versao").asLong()), 200);
        assertThat(jdbc.queryForObject("select rascunho::text from plano_treino where id = ?::uuid", String.class, planoId))
                .contains(alvo.toString());
    }

    @Test
    void desfazerNoModeloPreservaOQueJaEstavaEscolhido() throws Exception {
        UUID escolhidoUid = UUID.randomUUID();
        UUID digitadoNoB = UUID.randomUUID();
        String modeloId = api.post("/receitas", treinador, Map.of("tipo", "PLANO_TREINO", "nome", "Modelo de dois treinos",
                "conteudo", new ConteudoTreino("Objetivo fictício", null, List.of(
                        sessao("Treino A", item(escolhidoUid, alvo)), sessao("Treino B", item(digitadoNoB, null))))), 200)
                .get("id").asString();
        String noA = "select conteudo->'sessoes'->0->'exercicios'->0->>'exercicioId' from receita where nome = "
                + "'Modelo de dois treinos' and consultoria_id = (select consultoria_id from aluno where id = ?)";
        String noB = noA.replace("'sessoes'->0", "'sessoes'->1");

        ligar(DIGITADO, alvo);
        assertThat(jdbc.queryForObject(noB, String.class, alunoId)).isEqualTo(alvo.toString());
        // Mais um item digitado com o mesmo nome no modelo já ligado: ligar de novo soma na mesma linha.
        String noC = noA.replace("'sessoes'->0", "'sessoes'->2");
        api.put("/receitas/" + modeloId + "/conteudo", treinador, Map.of("nome", "Modelo de dois treinos", "versao",
                api.get("/receitas/" + modeloId, treinador, 200).get("versao").asLong(), "conteudo",
                new ConteudoTreino("Objetivo fictício", null, List.of(sessao("Treino A", item(escolhidoUid, alvo)),
                        sessao("Treino B", item(digitadoNoB, alvo)), sessao("Treino C", item(UUID.randomUUID(), null))))), 200);
        ligar(DIGITADO, alvo);
        assertThat(jdbc.queryForObject("select cardinality(itens) from ligacao_de_exercicio where receita_id = ?::uuid "
                + "and desfeita_em is null", Integer.class, modeloId)).isEqualTo(2);
        desfazer(DIGITADO, alvo);

        assertThat(jdbc.queryForObject(noA, String.class, alunoId)).isEqualTo(alvo.toString());
        assertThat(jdbc.queryForObject(noB, String.class, alunoId)).isNull();
        assertThat(jdbc.queryForObject(noC, String.class, alunoId)).isNull();
    }

    @Test
    void catalogoEntraNaBibliotecaUmaVezSoEOModeloGanhaOExercicio() throws Exception {
        JsonNode doCatalogo = null;
        for (JsonNode c : api.get("/ligacoes-de-exercicio/catalogo", treinador, 200)) {
            if (!c.get("cardio").asBoolean()) {
                doCatalogo = c;
                break;
            }
        }
        assertThat(doCatalogo).isNotNull();
        String catalogoId = doCatalogo.get("id").asString();
        api.post("/receitas", treinador, Map.of("tipo", "PLANO_TREINO", "nome", "Modelo fictício", "conteudo", conteudo()), 200);
        assertThat(pendente(treinador).get("modelos").asInt()).isEqualTo(1);

        JsonNode r = api.post("/ligacoes-de-exercicio", treinador,
                Map.of("itens", List.of(Map.of("nome", DIGITADO, "cardio", false, "catalogoId", catalogoId))), 200)
                .get("resultados").get(0);

        assertThat(r.get("ligado").asBoolean()).isTrue();
        assertThat(r.get("alunos").asInt()).isEqualTo(1);
        assertThat(r.get("modelos").asInt()).isEqualTo(1);
        UUID criado = UUID.fromString(r.get("exercicioId").asString());
        assertThat(jdbc.queryForObject("select count(*) from exercicio where consultoria_id = "
                + "(select consultoria_id from aluno where id = ?) and nome = ?", Integer.class, alunoId,
                doCatalogo.get("nome").asString())).isEqualTo(1);
        String modelo = "select conteudo::text from receita where nome = 'Modelo fictício' and consultoria_id = "
                + "(select consultoria_id from aluno where id = ?)";
        assertThat(jdbc.queryForObject(modelo, String.class, alunoId)).contains(criado.toString());

        JsonNode desfeito = desfazer(DIGITADO, criado);
        assertThat(desfeito.get("modelos").asInt()).isEqualTo(1);
        assertThat(jdbc.queryForObject(modelo, String.class, alunoId)).doesNotContain(criado.toString());
    }

    @Test
    void outraConsultoriaOutroResponsavelESemPermissaoNaoAlcancam() throws Exception {
        JsonNode vizinho = api.novoTreinador();
        assertThat(pendente(vizinho)).isNull();
        assertThat(ligar(vizinho, DIGITADO, alvo).get("motivo").asString()).isEqualTo("NADA_A_LIGAR");

        JsonNode soProprios = membro(true, "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR", "TREINO_PUBLICAR");
        assertThat(pendente(soProprios)).isNull();
        assertThat(ligar(soProprios, DIGITADO, alvo).get("ligado").asBoolean()).isFalse();
        // Sem a permissão da biblioteca, criar a partir do catálogo não passa.
        api.post("/ligacoes-de-exercicio", soProprios,
                Map.of("itens", List.of(Map.of("nome", DIGITADO, "cardio", false, "catalogoId", UUID.randomUUID()))), 403);

        api.get("/ligacoes-de-exercicio/pendentes", membro(false, "ALUNO_LER", "TREINO_LER"), 403);
        api.get("/ligacoes-de-exercicio/pendentes", aluno, 403);

        // Exercício de outra consultoria não serve.
        UUID deFora = api.criarExercicio(vizinho, "Exercício fictício de fora");
        assertThat(ligar(DIGITADO, deFora).get("motivo").asString()).isEqualTo("EXERCICIO_NAO_ENCONTRADO");
        assertThat(jdbc.queryForObject("select count(*) from ligacao_de_exercicio where aluno_id = ?", Integer.class, alunoId)).isZero();
    }

    @Test
    void exportacaoTrazALigacaoEAAnonimizacaoAApaga() throws Exception {
        UUID serie = UUID.randomUUID();
        enviar(registro(serie, digitadoUid, digitadoSerie, "40", hoje, null));
        ligar(DIGITADO, alvo);

        JsonNode exportada = api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).get("ligacoesDeExercicio");
        assertThat(exportada.get("itens").get(0).get("nome").asString()).isEqualTo(DIGITADO);

        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", "Aluno Fictício"), 200);

        assertThat(jdbc.queryForObject("select count(*) from ligacao_de_exercicio where aluno_id = ?", Integer.class, alunoId)).isZero();
        assertThat(ligacaoDa(serie)).isNull();
        assertThat(exercicioDa(serie)).isEqualTo(alvo);
    }

    // ---- ajudantes ----

    /** Os emblemas já conquistados pelo aluno. */
    private List<String> medalhas() throws Exception {
        return api.get("/alunos/" + alunoId + "/gamificacao", treinador, 200).get("emblemas").valueStream()
                .filter(e -> e.path("conquistadoEm").asString(null) != null).map(e -> e.get("tipo").asString()).toList();
    }

    /** O nome digitado deste teste na lista de quem pede; nulo se não está. */
    private JsonNode pendente(JsonNode quem) throws Exception {
        return api.get("/ligacoes-de-exercicio/pendentes", quem, 200).get("nomes").valueStream()
                .filter(n -> DIGITADO.equals(n.get("nome").asString())).findFirst().orElse(null);
    }

    private ConteudoTreino conteudo() {
        List<Serie> series = List.of(Serie.de(digitadoSerie, "WORKING", 3, 8, Carga.de("CARGA_TRABALHO")));
        ExercicioPlano digitado = new ExercicioPlano(digitadoUid, null, DIGITADO, "MAQUINA", null, null, true, "kg", series,
                null, null, null, null, List.of(new Alternativa(alternativa, "Alternativa fictícia", null)));
        ExercicioPlano outro = new ExercicioPlano(outroUid, jaLigado, "Outro exercício fictício", "MAQUINA", null, null, true,
                "kg", List.of(Serie.de(outroSerie, "WORKING", 3, 8, Carga.de("CARGA_TRABALHO"))));
        return new ConteudoTreino("Objetivo fictício", null,
                List.of(new Sessao(sessaoUid, "Treino A", 1, "TREINO", null, null, null, List.of(digitado, outro))));
    }

    private static Sessao sessao(String nome, ExercicioPlano exercicio) {
        return new Sessao(UUID.randomUUID(), nome, null, "TREINO", null, null, null, List.of(exercicio));
    }

    private static ExercicioPlano item(UUID uid, UUID exercicioId) {
        return new ExercicioPlano(uid, exercicioId, DIGITADO, "MAQUINA", null, null, true, "kg",
                List.of(Serie.de(UUID.randomUUID(), "WORKING", 3, 8, Carga.de("CARGA_TRABALHO"))));
    }

    private Map<String, Object> registro(UUID id, UUID exercicioUid, UUID serieUid, String carga, LocalDate data,
                                         UUID exercicioId) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", id.toString());
        r.put("planoVersaoId", versaoId);
        r.put("sessaoUid", sessaoUid.toString());
        r.put("exercicioUid", exercicioUid.toString());
        r.put("serieUid", serieUid.toString());
        r.put("data", data.toString());
        r.put("carga", carga);
        r.put("repeticoes", 8);
        r.put("concluida", true);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        if (exercicioId != null) {
            r.put("exercicioId", exercicioId.toString());
        }
        return r;
    }

    private void enviar(Map<String, Object> registro) throws Exception {
        JsonNode r = api.post("/aluno/execucoes/lote", aluno, Map.of("registros", List.of(registro)), 200);
        assertThat(r.get("resultados").get(0).get("situacao").asString()).as(r.toString()).isEqualTo("ACEITO");
    }

    private JsonNode ligar(String nome, UUID exercicioId) throws Exception {
        return ligar(treinador, nome, exercicioId);
    }

    private JsonNode ligar(JsonNode quem, String nome, UUID exercicioId) throws Exception {
        return api.post("/ligacoes-de-exercicio", quem,
                Map.of("itens", List.of(Map.of("nome", nome, "cardio", false, "exercicioId", exercicioId.toString()))), 200)
                .get("resultados").get(0);
    }

    private JsonNode desfazer(String nome, UUID exercicioId) throws Exception {
        return api.post("/ligacoes-de-exercicio/desfazer", treinador,
                Map.of("itens", List.of(Map.of("nome", nome, "cardio", false, "exercicioId", exercicioId.toString()))), 200)
                .get("resultados").get(0);
    }

    private UUID exercicioDa(UUID serie) {
        return jdbc.queryForObject("select exercicio_id from execucao_serie where id = ?", UUID.class, serie);
    }

    private UUID ligacaoDa(UUID serie) {
        return jdbc.queryForObject("select ligacao_id from execucao_serie where id = ?", UUID.class, serie);
    }

    private String idNoPainel(int posicao) throws Exception {
        return api.get("/aluno/painel", aluno, 200).get("treino").get("conteudo").get("sessoes").get(0).get("exercicios")
                .get(posicao).path("exercicioId").asString(null);
    }

    private String versaoGravada() {
        return jdbc.queryForObject("select conteudo::text from plano_treino_versao where plano_id = ?::uuid and numero = 1",
                String.class, planoId);
    }

    private JsonNode membro(boolean soProprios, String... permissoes) throws Exception {
        String perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes",
                List.of(permissoes), "soAlunosProprios", soProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
