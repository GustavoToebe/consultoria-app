package br.com.treinos.api.pagamentos;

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

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Um número só de vencidas (ABERTA com vencimento antes de hoje, Brasília, sem recorte de período): o
 * {@code cartoes.vencidas} do painel, as {@code cobrancas}/{@code valorTotalCentavos} de {@code GET /financeiro/inadimplentes/por-aluno}
 * e os totais de {@code GET /financeiro/cobrancas?situacao=VENCIDA} (sem de/ate) batem, com e sem {@code meus}; o
 * {@code cartoes.venceuNoPeriodo} recorta o período. Também o agrupamento por aluno, a ordem DIAS e VALOR, o isolamento entre
 * consultorias e o {@code ultimoLembreteEm}. Dados fictícios; cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class VencidasNumeroUnicoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;
    private JsonNode leitor;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil financeiro " + UUID.randomUUID(),
                "permissoes", Set.of("FINANCEIRO_LER", "ALUNO_LER")), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Leitor fictício",
                "email", ApiDeTeste.emailUnico("leitor"), "perfilId", perfil), 200);
        leitor = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    // ---- preparo ----

    private UUID aluno(JsonNode quem, JsonNode responsavel, String nome) throws Exception {
        return UUID.fromString(api.post("/alunos", quem, Map.of("nome", nome + " " + UUID.randomUUID(),
                "responsavelId", responsavel.path("usuario").path("id").asString()), 200).get("id").asString());
    }

    /** Uma avulsa de {@code vencimentos.size()} parcelas de {@code valor}; cada parcela vai para o vencimento da lista. */
    private List<UUID> cobrancas(JsonNode quem, UUID aluno, long valor, LocalDate... vencimentos) throws Exception {
        api.post("/financeiro/cobrancas-avulsas", quem, Map.of("pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(aluno.toString()), "descricao", "Cobrança fictícia", "valorCentavos", valor,
                "primeiroVencimento", hoje.plusDays(1).toString(), "parcelas", vencimentos.length), 201);
        List<UUID> ids = jdbc.queryForList("select id from cobranca_aluno where aluno_id = ? order by parcela", UUID.class, aluno);
        for (int i = 0; i < vencimentos.length; i++) {
            jdbc.update("update cobranca_aluno set vencimento = ?::date where id = ?", vencimentos[i].toString(), ids.get(i));
        }
        return ids;
    }

    private void lembrete(UUID cobranca, String tipo, String situacao, Instant enviadoEm) {
        jdbc.update("insert into lembrete_cobranca (id, consultoria_id, cobranca_id, tipo, data_prevista, situacao, enviado_em) "
                        + "select ?, consultoria_id, id, ?, vencimento, ?, ? from cobranca_aluno where id = ?",
                UUID.randomUUID(), tipo, situacao, Timestamp.from(enviadoEm), cobranca);
    }

    private record Numero(long cobrancas, long valor) { }

    private Numero doPainel(JsonNode quem, String consulta, String cartao) throws Exception {
        JsonNode c = api.get("/financeiro/painel" + consulta, quem, 200).path("cartoes").path(cartao);
        return new Numero(c.get("cobrancas").asLong(), c.get("valorCentavos").asLong());
    }

    private Numero dosInadimplentes(JsonNode quem, boolean meus) throws Exception {
        JsonNode p = api.get("/financeiro/inadimplentes/por-aluno?meus=" + meus, quem, 200);
        return new Numero(p.get("cobrancas").asLong(), p.get("valorTotalCentavos").asLong());
    }

    private Numero daListaDeVencidas(JsonNode quem, boolean meus) throws Exception {
        JsonNode p = api.get("/financeiro/cobrancas?situacao=VENCIDA&meus=" + meus, quem, 200);
        return new Numero(p.get("total").asLong(), p.get("totais").get("vencidoCentavos").asLong());
    }

    private void confereNumeroUnico(JsonNode quem, boolean meus, Numero esperado) throws Exception {
        assertThat(doPainel(quem, "?meus=" + meus, "vencidas")).as("painel (meus=%s)", meus).isEqualTo(esperado);
        assertThat(dosInadimplentes(quem, meus)).as("inadimplentes (meus=%s)", meus).isEqualTo(esperado);
        assertThat(daListaDeVencidas(quem, meus)).as("lista VENCIDA (meus=%s)", meus).isEqualTo(esperado);
    }

    private static List<String> alunosNaOrdem(JsonNode pagina) {
        List<String> ids = new ArrayList<>();
        pagina.get("itens").forEach(i -> ids.add(i.get("alunoId").asString()));
        return ids;
    }

    // ---- testes ----

    @Test
    void vencidasSaoUmNumeroSoEVenceuNoPeriodoRespeitaOPeriodo() throws Exception {
        // Admin: três vencidas (uma bem fora do período padrão do painel) e uma a vencer; outra vencida há mais de um ano.
        UUID a = aluno(admin, admin, "Aluno Fictício A");
        cobrancas(admin, a, 1_000, hoje.minusDays(200), hoje.minusDays(40), hoje.minusDays(5), hoje.plusDays(5));
        UUID c = aluno(admin, admin, "Aluno Fictício C");
        cobrancas(admin, c, 4_000, hoje.minusDays(400));
        // Leitor: uma vencida e uma que vence hoje (ainda não vencida).
        UUID b = aluno(admin, leitor, "Aluno Fictício B");
        cobrancas(admin, b, 5_000, hoje.minusDays(10), hoje);
        // Outra consultoria: nunca entra aqui.
        JsonNode outro = api.novoTreinador();
        UUID doOutro = aluno(outro, outro, "Aluno Fictício Outro");
        cobrancas(outro, doOutro, 99_000, hoje.minusDays(3));

        Numero todas = new Numero(5, 3 * 1_000 + 4_000 + 5_000);
        confereNumeroUnico(admin, false, todas);
        confereNumeroUnico(leitor, false, todas);
        confereNumeroUnico(admin, true, new Numero(4, 3 * 1_000 + 4_000));
        confereNumeroUnico(leitor, true, new Numero(1, 5_000));
        confereNumeroUnico(outro, false, new Numero(1, 99_000));
        assertThat(api.get("/financeiro/inadimplentes/por-aluno", admin, 200).toString()).doesNotContain(doOutro.toString());

        // Período padrão (6 meses com o corrente): as de -200 e -400 dias ficam fora do venceuNoPeriodo, não das vencidas.
        assertThat(doPainel(admin, "", "venceuNoPeriodo")).isEqualTo(new Numero(3, 1_000 + 1_000 + 5_000));
        assertThat(doPainel(admin, "?meus=true", "venceuNoPeriodo")).isEqualTo(new Numero(2, 2_000));

        // Um mês só (o de -40 dias): o venceuNoPeriodo é só dele; as vencidas não mudam.
        YearMonth mes = YearMonth.from(hoje.minusDays(40));
        long noMes = 0;
        long valorNoMes = 0;
        for (var v : List.of(Map.entry(hoje.minusDays(40), 1_000L), Map.entry(hoje.minusDays(5), 1_000L),
                Map.entry(hoje.minusDays(10), 5_000L))) {
            if (YearMonth.from(v.getKey()).equals(mes)) {
                noMes++;
                valorNoMes += v.getValue();
            }
        }
        String periodo = "?de=" + mes.atDay(1) + "&ate=" + mes.atEndOfMonth();
        assertThat(doPainel(admin, periodo, "venceuNoPeriodo")).isEqualTo(new Numero(noMes, valorNoMes));
        assertThat(doPainel(admin, periodo, "vencidas")).isEqualTo(todas);

        // Período inteiro no futuro: nada pode ter vencido nele (valor nulo), mas as vencidas continuam.
        String futuro = "?de=" + hoje.plusMonths(2).withDayOfMonth(1) + "&ate=" + hoje.plusMonths(3).withDayOfMonth(1);
        JsonNode cartoes = api.get("/financeiro/painel" + futuro, admin, 200).get("cartoes");
        assertThat(cartoes.get("venceuNoPeriodo").get("valorCentavos").isNull()).isTrue();
        assertThat(cartoes.get("venceuNoPeriodo").get("cobrancas").asLong()).isZero();
        assertThat(doPainel(admin, futuro, "vencidas")).isEqualTo(todas);
        // O nome antigo (app já instalado) traz o mesmo número do período.
        assertThat(cartoes.get("emAtraso")).isEqualTo(cartoes.get("venceuNoPeriodo"));
    }

    @Test
    void semVencidaNenhumaOsTresLadosDaoZeroNumerico() throws Exception {
        confereNumeroUnico(admin, false, new Numero(0, 0));
        assertThat(api.get("/financeiro/painel", admin, 200).path("cartoes").path("vencidas").get("valorCentavos").isNumber())
                .isTrue();
        JsonNode p = api.get("/financeiro/inadimplentes/por-aluno", admin, 200);
        assertThat(p.get("total").asLong()).isZero();
        assertThat(p.get("itens")).isEmpty();
        assertThat(p.get("valorTotalCentavos").isNumber()).isTrue();
    }

    @Test
    void agrupaPorAlunoComTotalContagemMaiorAtrasoEMaisAntiga() throws Exception {
        UUID a = aluno(admin, admin, "Aluno Fictício Três");
        List<UUID> ids = cobrancas(admin, a, 1_500, hoje.minusDays(20), hoje.minusDays(60), hoje.minusDays(3), hoje.plusDays(9));
        UUID b = aluno(admin, admin, "Aluno Fictício Um");
        cobrancas(admin, b, 2_000, hoje.minusDays(1));

        JsonNode p = api.get("/financeiro/inadimplentes/por-aluno", admin, 200);
        assertThat(p.get("total").asLong()).as("alunos").isEqualTo(2);
        assertThat(p.get("cobrancas").asLong()).isEqualTo(4);
        assertThat(p.get("valorTotalCentavos").asLong()).isEqualTo(3 * 1_500 + 2_000);
        assertThat(p.get("pagina").asInt()).isZero();
        assertThat(alunosNaOrdem(p)).containsExactly(a.toString(), b.toString());

        JsonNode item = p.get("itens").get(0);
        assertThat(item.get("alunoNome").asString()).startsWith("Aluno Fictício Três");
        assertThat(item.get("totalCentavos").asLong()).as("só as vencidas").isEqualTo(3 * 1_500);
        assertThat(item.get("cobrancasEmAberto").asLong()).isEqualTo(3);
        assertThat(item.get("maiorAtrasoDias").asLong()).isEqualTo(60);
        assertThat(item.get("cobrancaMaisAntigaId").asString()).isEqualTo(ids.get(1).toString());
        assertThat(item.get("ultimoLembreteEm").isNull()).isTrue();

        // Paga a mais antiga: a seguinte vira a mais antiga e o atraso cai.
        Long versao = jdbc.queryForObject("select versao from cobranca_aluno where id = ?", Long.class, ids.get(1));
        api.post("/cobrancas/" + ids.get(1) + "/baixa-manual", admin, Map.of("data", hoje.toString(), "forma", "PIX_DIRETO",
                "versao", versao), 200);
        JsonNode depois = api.get("/financeiro/inadimplentes/por-aluno", admin, 200).get("itens").get(0);
        assertThat(depois.get("cobrancasEmAberto").asLong()).isEqualTo(2);
        assertThat(depois.get("maiorAtrasoDias").asLong()).isEqualTo(20);
        assertThat(depois.get("cobrancaMaisAntigaId").asString()).isEqualTo(ids.get(0).toString());
    }

    @Test
    void ordemDiasEValorComDesempates() throws Exception {
        UUID x = aluno(admin, admin, "Aluno Alfa");
        cobrancas(admin, x, 1_000, hoje.minusDays(30));
        UUID y = aluno(admin, admin, "Aluno Bravo");
        cobrancas(admin, y, 9_000, hoje.minusDays(10));
        UUID z = aluno(admin, admin, "Aluno Charlie");
        cobrancas(admin, z, 4_500, hoje.minusDays(10), hoje.minusDays(10));
        UUID w = aluno(admin, admin, "Aluno Delta");
        cobrancas(admin, w, 1_000, hoje.minusDays(10));

        // DIAS: maior atraso primeiro; empate de dias, maior valor; empate de valor, nome.
        List<String> porDias = List.of(x.toString(), y.toString(), z.toString(), w.toString());
        assertThat(alunosNaOrdem(api.get("/financeiro/inadimplentes/por-aluno", admin, 200))).containsExactlyElementsOf(porDias);
        assertThat(alunosNaOrdem(api.get("/financeiro/inadimplentes/por-aluno?ordem=DIAS", admin, 200))).containsExactlyElementsOf(porDias);
        // VALOR: maior total primeiro; empate de valor, maior atraso; depois nome.
        assertThat(alunosNaOrdem(api.get("/financeiro/inadimplentes/por-aluno?ordem=VALOR", admin, 200)))
                .containsExactly(y.toString(), z.toString(), x.toString(), w.toString());

        JsonNode erro = api.get("/financeiro/inadimplentes/por-aluno?ordem=NOME", admin, 400);
        assertThat(erro.path("codigo").asString()).isEqualTo("FILTRO_INVALIDO");
        assertThat(api.get("/financeiro/inadimplentes/por-aluno?ordem=dias", admin, 400).path("codigo").asString())
                .isEqualTo("FILTRO_INVALIDO");
    }

    @Test
    void meusFiltraPeloResponsavelEOutraConsultoriaNuncaAparece() throws Exception {
        UUID doAdmin = aluno(admin, admin, "Aluno Fictício do Admin");
        cobrancas(admin, doAdmin, 1_000, hoje.minusDays(2));
        UUID doLeitor = aluno(admin, leitor, "Aluno Fictício do Leitor");
        cobrancas(admin, doLeitor, 2_000, hoje.minusDays(4));
        JsonNode outro = api.novoTreinador();
        UUID doOutro = aluno(outro, outro, "Aluno Fictício de Fora");
        cobrancas(outro, doOutro, 3_000, hoje.minusDays(8));

        assertThat(alunosNaOrdem(api.get("/financeiro/inadimplentes/por-aluno?meus=true", admin, 200))).containsExactly(doAdmin.toString());
        assertThat(alunosNaOrdem(api.get("/financeiro/inadimplentes/por-aluno?meus=true", leitor, 200))).containsExactly(doLeitor.toString());
        assertThat(alunosNaOrdem(api.get("/financeiro/inadimplentes/por-aluno", leitor, 200)))
                .containsExactly(doLeitor.toString(), doAdmin.toString());
        assertThat(alunosNaOrdem(api.get("/financeiro/inadimplentes/por-aluno", outro, 200))).containsExactly(doOutro.toString());
        assertThat(api.get("/financeiro/inadimplentes/por-aluno?ordem=VALOR", admin, 200).toString()).doesNotContain(doOutro.toString());
    }

    @Test
    void ultimoLembreteEOMaiorEnviadoDaCobrancaMaisAntiga() throws Exception {
        UUID a = aluno(admin, admin, "Aluno Fictício Lembrado");
        List<UUID> ids = cobrancas(admin, a, 1_000, hoje.minusDays(20), hoje.minusDays(5));
        UUID semLembrete = aluno(admin, admin, "Aluno Fictício Sem Lembrete");
        cobrancas(admin, semLembrete, 1_000, hoje.minusDays(1));

        Instant base = Instant.now().truncatedTo(ChronoUnit.SECONDS).minus(10, ChronoUnit.DAYS);
        UUID maisAntiga = ids.get(0);
        lembrete(maisAntiga, "ANTES", "ENVIADO", base);
        lembrete(maisAntiga, "NO_DIA", "ENVIADO", base.plus(1, ChronoUnit.DAYS));
        lembrete(maisAntiga, "DEPOIS", "FALHOU", base.plus(3, ChronoUnit.DAYS));   // não foi enviado: ignorado
        lembrete(ids.get(1), "ANTES", "ENVIADO", base.plus(5, ChronoUnit.DAYS));   // de outra cobrança: ignorado

        JsonNode p = api.get("/financeiro/inadimplentes/por-aluno", admin, 200);
        assertThat(alunosNaOrdem(p)).containsExactly(a.toString(), semLembrete.toString());
        JsonNode lembrado = p.get("itens").get(0);
        assertThat(lembrado.get("cobrancaMaisAntigaId").asString()).isEqualTo(maisAntiga.toString());
        assertThat(Instant.parse(lembrado.get("ultimoLembreteEm").asString())).isEqualTo(base.plus(1, ChronoUnit.DAYS));
        assertThat(p.get("itens").get(1).get("ultimoLembreteEm").isNull()).isTrue();
    }
}
