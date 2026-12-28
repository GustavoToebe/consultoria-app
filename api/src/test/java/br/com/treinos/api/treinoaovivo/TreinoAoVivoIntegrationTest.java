package br.com.treinos.api.treinoaovivo;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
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

/** "Treinando agora" (E2 2A). Só dados fictícios. */
@AutoConfigureMockMvc
class TreinoAoVivoIntegrationTest extends AbstractIntegrationTest {

    private static final String GRUPO = "/painel/treinando-agora";
    private static final String ESCOLHA = "/aluno/treino-ao-vivo/preferencia";

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;
    @Autowired
    private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode treinador;
    private Praticante ana;
    private long sequencia = 1;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    private record Praticante(UUID id, JsonNode login, ApiDeTeste.TreinoDeTeste treino, String versaoId) {
    }

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        ana = praticante("Ana Fictícia Ao Vivo");
    }

    @Test
    void doisAlunosAoMesmoTempoComProgressoVolumeESemObservacao() throws Exception {
        Praticante bia = praticante("Bia Fictícia Ao Vivo");
        sinal(ana, true);
        sinal(bia, true);
        // Fora de ordem no envio (back off antes da WS): a leitura segue a ordem do plano. O aquecimento (feeder) aparece na sequência, mas não conta nem soma.
        enviar(ana, serie(ana, ana.treino().backOffUid(), hoje, "50", 8, "Observação fictícia que não pode sair"),
                serie(ana, ana.treino().wsUid(), hoje, "60", 10, null),
                serie(ana, ana.treino().fsUid(), hoje, "30", 3, null));

        JsonNode itens = api.get(GRUPO, treinador, 200).get("itens");
        assertThat(itens.valueStream().map(i -> i.get("nome").asString()))
                .containsExactly("Ana Fictícia Ao Vivo", "Bia Fictícia Ao Vivo");
        JsonNode linha = itens.get(0);
        assertThat(linha.get("sessao").asString()).isEqualTo("Segunda - Costas");
        assertThat(linha.get("exercicio").asString()).isEqualTo("Remada baixa na polia");
        assertThat(linha.get("seriesFeitas").asInt()).isEqualTo(2);
        assertThat(linha.get("seriesTotal").asInt()).isEqualTo(2);
        assertThat(linha.get("atrasado").asBoolean()).isFalse();
        assertThat(itens.get(1).get("seriesFeitas").asInt()).isZero();

        JsonNode detalhe = api.get(doAluno(ana), treinador, 200).get("treino");
        assertThat(detalhe.get("volumeKg").decimalValue()).isEqualByComparingTo("1000");
        assertThat(detalhe.get("exercicios").get(0).get("series").valueStream().map(s -> s.get("repeticoes").asInt()))
                .containsExactly(3, 10, 8);
        assertThat(detalhe.toString()).doesNotContain("Observação fictícia");
    }

    @Test
    void loteSemSinalETreinoAntigoNaoAbremPresenca() throws Exception {
        enviar(ana, serie(ana, ana.treino().wsUid(), hoje.minusDays(1), "60", 10, null),
                serie(ana, ana.treino().backOffUid(), hoje, "50", 8, null));
        assertThat(total()).isZero();

        api.post("/aluno/treino-ao-vivo", ana.login(), corpo(ana, hoje.minusDays(2), true, sequencia++), 204);
        assertThat(total()).isZero();
        assertThat(api.get(doAluno(ana), treinador, 200).get("treino").isNull()).isTrue();
    }

    @Test
    void atrasaDepoisDe90sSaiDepoisDe5minEAFichaGuardaOUltimoSinal() throws Exception {
        sinal(ana, true);
        envelhecer(100);
        assertThat(api.get(GRUPO, treinador, 200).get("itens").get(0).get("atrasado").asBoolean()).isTrue();
        // Retomada: o sinal novo tira o atraso.
        sinal(ana, true);
        assertThat(api.get(GRUPO, treinador, 200).get("itens").get(0).get("atrasado").asBoolean()).isFalse();

        envelhecer(301);
        assertThat(total()).isZero();
        assertThat(api.get(doAluno(ana), treinador, 200).get("treino").isNull()).isTrue();
        JsonNode ficha = api.get("/alunos/" + ana.id() + "/sessoes-concluidas", treinador, 200);
        assertThat(Instant.parse(ficha.get("ultimoSinalAoVivoEm").asString())).isBefore(Instant.now().minusSeconds(300));
    }

    @Test
    void conclusaoEDescarteTiramDoGrupoESinalVelhoNaoVolta() throws Exception {
        long antigo = sequencia++;
        sinal(ana, true);
        sinal(ana, false);
        assertThat(total()).isZero();
        // Sinal que saiu antes do fim e chegou depois: ignorado.
        api.post("/aluno/treino-ao-vivo", ana.login(), corpo(ana, hoje, true, antigo), 204);
        assertThat(total()).isZero();

        // A conclusão que chega sem o sinal de fim também tira.
        sinal(ana, true);
        assertThat(total()).isEqualTo(1);
        api.marcarSerie(ana.login(), ana.versaoId(), ana.treino(), hoje);
        Map<String, Object> conclusao = new LinkedHashMap<>();
        conclusao.put("id", UUID.randomUUID().toString());
        conclusao.put("planoVersaoId", ana.versaoId());
        conclusao.put("sessaoUid", ana.treino().sessaoUid().toString());
        conclusao.put("data", hoje.toString());
        conclusao.put("concluida", true);
        conclusao.put("resultado", "PARCIAL");
        conclusao.put("alteradoNoAparelhoEm", Instant.now().toString());
        api.post("/aluno/sessoes-concluidas", ana.login(), Map.of("registros", List.of(conclusao)), 200);
        assertThat(total()).isZero();
    }

    @Test
    void sequenciaMenorSoEIgnoradaEnquantoOSinalGravadoForRecente() throws Exception {
        // Aparelho com o relógio adiantado grava uma sequência enorme.
        api.post("/aluno/treino-ao-vivo", ana.login(), corpo(ana, hoje, true, 1_000_000), 204);
        // Recente: o fim e o sinal de sequência menor não mudam nada.
        api.post("/aluno/treino-ao-vivo", ana.login(), corpo(ana, hoje, false, 2), 204);
        assertThat(total()).isEqualTo(1);
        envelhecer(100);
        api.post("/aluno/treino-ao-vivo", ana.login(), corpo(ana, hoje, true, 3), 204);
        assertThat(api.get(GRUPO, treinador, 200).get("itens").get(0).get("atrasado").asBoolean()).isTrue();
        // Parado há mais de 5 min: a sequência menor volta a valer, no sinal e no fim.
        envelhecer(301);
        api.post("/aluno/treino-ao-vivo", ana.login(), corpo(ana, hoje, true, 4), 204);
        assertThat(total()).isEqualTo(1);
        envelhecer(301);
        api.post("/aluno/treino-ao-vivo", ana.login(), corpo(ana, hoje, false, 1), 204);
        assertThat(jdbc.queryForObject("select encerrado from treino_ao_vivo where aluno_id = ?", Boolean.class, ana.id())).isTrue();
    }

    @Test
    void alunoInativoSemTreinoNoDetalheEOUltimoSinalSaiNaExportacao() throws Exception {
        sinal(ana, true);
        JsonNode exportado = api.get("/alunos/" + ana.id() + "/exportacao", treinador, 200).get("ultimoSinalDeTreino").get("itens");
        assertThat(exportado.size()).isEqualTo(1);
        assertThat(exportado.get(0).get("data").asString()).isEqualTo(hoje.toString());
        assertThat(exportado.get(0).get("encerrado").asBoolean()).isFalse();

        jdbc.update("update aluno set ativo = false where id = ?", ana.id());
        assertThat(api.get(doAluno(ana), treinador, 200).get("treino").isNull()).isTrue();
        assertThat(total()).isZero();
    }

    @Test
    void equipeAcessoEConsultoriaValemACadaLeitura() throws Exception {
        sinal(ana, true);
        Set<String> leitura = Set.of("PAINEL_VER", "REGISTRO_LER", "ALUNO_LER");
        String perfil = perfil(leitura, false);
        JsonNode membro = membro(perfil);
        assertThat(api.get(GRUPO, membro, 200).get("itens").size()).isEqualTo(1);
        api.get(doAluno(ana), membro, 200);
        assertThat(api.get(GRUPO + "?meus=true", membro, 200).get("itens").size()).isZero();

        // Só os próprios alunos: o de outro responsável some da lista e da ficha.
        JsonNode travado = membro(perfil(leitura, true));
        assertThat(api.get(GRUPO, travado, 200).get("itens").size()).isZero();
        api.get(doAluno(ana), travado, 404);

        // Outra consultoria: nada na lista, 404 no aluno.
        JsonNode outra = api.novoTreinador();
        assertThat(api.get(GRUPO, outra, 200).get("itens").size()).isZero();
        api.get(doAluno(ana), outra, 404);

        // Aluno não sinaliza na versão de outro.
        Praticante bia = praticante("Bia Fictícia Ao Vivo");
        api.post("/aluno/treino-ao-vivo", bia.login(), corpo(ana, hoje, true, sequencia++), 404);
        api.get(GRUPO, ana.login(), 403);

        // Tirar a permissão vale no próximo pedido: a mudança do perfil derruba a sessão do membro.
        long versao = api.get("/perfis", treinador, 200).valueStream().filter(p -> p.get("id").asString().equals(perfil))
                .findFirst().orElseThrow().get("versao").asLong();
        api.put("/perfis/" + perfil, treinador, Map.of("nome", "Sem registro " + UUID.randomUUID(),
                "permissoes", Set.of("PAINEL_VER", "ALUNO_LER"), "versao", versao), 200);
        api.get(GRUPO, membro, 401);
        api.get(doAluno(ana), membro, 401);
    }

    @Test
    void oAlunoDesligaOSinalSomeDaEquipeENaoVoltaAteReligar() throws Exception {
        Praticante bia = praticante("Bia Fictícia Ao Vivo");
        assertThat(api.get(ESCOLHA, ana.login(), 200).get("ligado").asBoolean()).isTrue();
        sinal(ana, true);
        sinal(bia, true);

        api.put(ESCOLHA, ana.login(), Map.of("ligado", false), 200);
        api.put(ESCOLHA, ana.login(), Map.of("ligado", false), 200);
        // Some na hora de toda leitura da equipe, e só o dela.
        assertThat(total()).isEqualTo(1);
        assertThat(api.get(doAluno(ana), treinador, 200).get("treino").isNull()).isTrue();
        assertThat(api.get("/alunos/" + ana.id() + "/sessoes-concluidas", treinador, 200).has("ultimoSinalAoVivoEm")).isFalse();
        // App antigo ou envio atrasado: aceito e descartado, no começo e no fim.
        sinal(ana, true);
        sinal(ana, false);
        assertThat(sinaisGuardados(ana)).isZero();
        assertThat(total()).isEqualTo(1);
        JsonNode exportado = api.get("/alunos/" + ana.id() + "/exportacao", treinador, 200);
        assertThat(exportado.get("treinandoAgoraDesligadoEm").isNull()).isFalse();
        assertThat(exportado.get("ultimoSinalDeTreino").get("itens").size()).isZero();

        api.put(ESCOLHA, ana.login(), Map.of("ligado", true), 200);
        assertThat(api.get(ESCOLHA, ana.login(), 200).get("ligado").asBoolean()).isTrue();
        sinal(ana, true);
        assertThat(total()).isEqualTo(2);
        assertThat(jdbc.queryForList("select acao from auditoria where entidade_id = ? and acao like 'TREINO_AO_VIVO%' order by acao",
                String.class, ana.id())).containsExactly("TREINO_AO_VIVO_DESLIGADO", "TREINO_AO_VIVO_LIGADO");
    }

    @Test
    void aEscolhaESoDoProprioAlunoEAAnonimizacaoAZera() throws Exception {
        sinal(ana, true);
        api.get(ESCOLHA, treinador, 403);
        api.put(ESCOLHA, treinador, Map.of("ligado", false), 403);

        // Outro aluno da consultoria e aluno de outra: desligar não muda nada na Ana, nem com o id dela no corpo.
        Praticante bia = praticante("Bia Fictícia Ao Vivo");
        api.put(ESCOLHA, bia.login(), Map.of("ligado", false, "alunoId", ana.id()), 200);
        JsonNode outra = api.novoTreinador();
        Praticante caio = praticante(outra, "Caio Fictício Ao Vivo");
        api.put(ESCOLHA, caio.login(), Map.of("ligado", false), 200);
        assertThat(api.get(ESCOLHA, ana.login(), 200).get("ligado").asBoolean()).isTrue();
        assertThat(total()).isEqualTo(1);

        jdbc.update("update aluno set ativo = false where id = ?", bia.id());
        api.post("/alunos/" + bia.id() + "/anonimizar", treinador, Map.of("nomeConfirmado", "Bia Fictícia Ao Vivo"), 200);
        assertThat(jdbc.queryForObject("select treino_ao_vivo_desligado_em is null from aluno where id = ?", Boolean.class, bia.id()))
                .isTrue();
    }

    private int sinaisGuardados(Praticante p) {
        return jdbc.queryForObject("select count(*) from treino_ao_vivo where aluno_id = ?", Integer.class, p.id());
    }

    private Praticante praticante(String nome) throws Exception {
        return praticante(treinador, nome);
    }

    private Praticante praticante(JsonNode treinador, String nome) throws Exception {
        UUID id = api.criarAluno(treinador, nome);
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        api.publicarTreino(treinador, id, treino.conteudo());
        JsonNode login = api.convidarEEntrar(treinador, id);
        String versao = api.get("/aluno/painel", login, 200).get("treino").get("versaoId").asString();
        return new Praticante(id, login, treino, versao);
    }

    private static String doAluno(Praticante p) {
        return "/alunos/" + p.id() + "/treino-ao-vivo";
    }

    private int total() throws Exception {
        return api.get(GRUPO, treinador, 200).get("itens").size();
    }

    private void sinal(Praticante p, boolean ativo) throws Exception {
        api.post("/aluno/treino-ao-vivo", p.login(), corpo(p, hoje, ativo, sequencia++), 204);
    }

    private static Map<String, Object> corpo(Praticante p, LocalDate data, boolean ativo, long sequencia) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("planoVersaoId", p.versaoId());
        c.put("sessaoUid", p.treino().sessaoUid().toString());
        c.put("data", data.toString());
        c.put("exercicioUid", p.treino().exercicioUid().toString());
        c.put("iniciadoEm", Instant.now().minusSeconds(60).toString());
        c.put("ativo", ativo);
        c.put("sequencia", sequencia);
        return c;
    }

    /** Faz o último sinal ter chegado há {@code segundos}. */
    private void envelhecer(int segundos) {
        jdbc.update("update treino_ao_vivo set recebido_em = now() - make_interval(secs => ?) where aluno_id = ?", segundos, ana.id());
    }

    private static Map<String, Object> serie(Praticante p, UUID serieUid, LocalDate data, String carga, int reps, String observacao) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", p.versaoId());
        r.put("sessaoUid", p.treino().sessaoUid().toString());
        r.put("exercicioUid", p.treino().exercicioUid().toString());
        r.put("serieUid", serieUid.toString());
        r.put("data", data.toString());
        r.put("carga", carga);
        r.put("repeticoes", reps);
        r.put("concluida", true);
        r.put("observacao", observacao);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        return r;
    }

    @SafeVarargs
    private void enviar(Praticante p, Map<String, Object>... registros) throws Exception {
        JsonNode resposta = api.post("/aluno/execucoes/lote", p.login(), Map.of("registros", List.of(registros)), 200);
        assertThat(resposta.get("resultados").valueStream().map(x -> x.get("situacao").asString())).containsOnly("ACEITO");
    }

    private String perfil(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        return api.post("/perfis", treinador, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
    }

    private JsonNode membro(String perfil) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", treinador,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
