package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET /financeiro/visao-geral?meus=}: renovações próximas e projeção anual só dos alunos do responsável autenticado.
 * Uma consultoria por teste (o filtro de tenant isola as contas); dados fictícios.
 */
@AutoConfigureMockMvc
class VisaoGeralComMeusIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;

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

    private static String idDe(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    /** Um aluno do responsável com uma contratação ativa que começa em {@code inicio}. */
    private void contratar(JsonNode quemCria, JsonNode responsavel, String periodicidade, long valor, LocalDate inicio)
            throws Exception {
        UUID aluno = UUID.fromString(api.post("/alunos", quemCria, Map.of("nome", "Aluno Fictício " + UUID.randomUUID(),
                "responsavelId", idDe(responsavel)), 200).get("id").asString());
        Map<String, Object> plano = new LinkedHashMap<>();
        plano.put("nome", "Plano " + UUID.randomUUID());
        plano.put("valorCentavos", valor);
        plano.put("periodicidade", periodicidade);
        JsonNode p = api.post("/financeiro/planos", quemCria, plano, 200);
        Map<String, Object> contratacao = new LinkedHashMap<>();
        contratacao.put("planoComercialId", p.get("id").asString());
        contratacao.put("inicio", inicio.toString());
        contratacao.put("diaVencimento", hoje.getDayOfMonth());
        api.post("/alunos/" + aluno + "/contratacoes", quemCria, contratacao, 200);
    }

    private void confere(JsonNode quem, String consulta, int renovacoes, long renovacoesCentavos, long projecao)
            throws Exception {
        JsonNode r = api.get("/financeiro/visao-geral" + consulta, quem, 200);
        assertThat(r.get("renovacoesProximasCount").asInt()).as("renovações" + consulta).isEqualTo(renovacoes);
        assertThat(r.get("renovacoesProximasCentavos").asLong()).as("valor das renovações" + consulta)
                .isEqualTo(renovacoesCentavos);
        assertThat(r.get("projecaoAnualCentavos").asLong()).as("projeção anual" + consulta).isEqualTo(projecao);
    }

    @Test
    void meusSoContaOsAlunosDoResponsavelEOutraConsultoriaNuncaEntra() throws Exception {
        // Trimestral que começou há 2 meses fecha o ciclo em ~1 mês (menos de 40 dias): renovação próxima. Mensal nunca
        // alerta, e anual recém-contratado fecha só daqui a um ano.
        contratar(admin, admin, "TRIMESTRAL", 10_000, hoje.minusMonths(2));
        contratar(admin, leitor, "TRIMESTRAL", 5_000, hoje.minusMonths(2));
        contratar(admin, leitor, "ANUAL", 20_000, hoje);
        contratar(admin, leitor, "MENSAL", 7_000, hoje);

        // Outra consultoria: não conta em nenhuma das contas daqui.
        JsonNode outro = api.novoTreinador();
        contratar(outro, outro, "TRIMESTRAL", 99_000, hoje.minusMonths(2));

        long projecao = 4 * 10_000 + 4 * 5_000 + 20_000 + 12 * 7_000;
        confere(admin, "", 2, 15_000, projecao);
        confere(admin, "?meus=false", 2, 15_000, projecao);
        confere(admin, "?meus=true", 1, 10_000, 4 * 10_000);
        confere(leitor, "?meus=true", 1, 5_000, 4 * 5_000 + 20_000 + 12 * 7_000);
        // Sem `meus`, quem não é administrador vê a consultoria inteira, como o administrador.
        confere(leitor, "", 2, 15_000, projecao);
        confere(outro, "?meus=true", 1, 99_000, 4 * 99_000);
    }

    /** O número do resumo da Agenda no Início ({@code GET /financeiro/painel}): término neste mês, sem o mensal. */
    @Test
    void contratosQueTerminamNoMesSeguemOEscopoEOMensalNaoConta() throws Exception {
        // Anuais que acabam amanhã (neste mês, menos no último dia dele) e no dia 1 do mês que vem.
        LocalDate amanha = hoje.plusDays(1);
        int noMes = amanha.getMonth() == hoje.getMonth() ? 1 : 0;
        contratar(admin, admin, "ANUAL", 10_000, amanha.minusYears(1));
        contratar(admin, leitor, "ANUAL", 5_000, amanha.minusYears(1));
        contratar(admin, leitor, "ANUAL", 5_000, hoje.withDayOfMonth(1).plusMonths(1).minusYears(1));
        contratar(admin, leitor, "MENSAL", 7_000, amanha.minusMonths(1));
        JsonNode outro = api.novoTreinador();
        contratar(outro, outro, "ANUAL", 99_000, amanha.minusYears(1));

        assertThat(terminamNoMes(admin, "")).isEqualTo(2 * noMes);
        assertThat(terminamNoMes(admin, "?meus=true")).isEqualTo(noMes);
        assertThat(terminamNoMes(leitor, "?meus=true")).isEqualTo(noMes);
    }

    private int terminamNoMes(JsonNode quem, String consulta) throws Exception {
        return api.get("/financeiro/painel" + consulta, quem, 200).get("contratosTerminamNoMes").asInt();
    }

    @Test
    void encerraramSemRenovarSegueOEscopoDoMeusEOutraConsultoriaNuncaEntra() throws Exception {
        contratar(admin, admin, "PARCELA_UNICA", 10_000, hoje.minusDays(40));
        contratar(admin, leitor, "PARCELA_UNICA", 5_000, hoje.minusDays(40));
        JsonNode outro = api.novoTreinador();
        contratar(outro, outro, "PARCELA_UNICA", 99_000, hoje.minusDays(40));

        assertThat(api.get("/financeiro/visao-geral", admin, 200).get("encerraramSemRenovarCount").asInt()).isEqualTo(2);
        JsonNode meus = api.get("/financeiro/visao-geral?meus=true", leitor, 200);
        assertThat(meus.get("encerraramSemRenovarCount").asInt()).isEqualTo(1);
        assertThat(meus.get("encerraramSemRenovar").get(0).get("valorCentavos").asLong()).isEqualTo(5_000);
        assertThat(api.get("/financeiro/visao-geral?meus=true", admin, 200).get("encerraramSemRenovarCount").asInt()).isEqualTo(1);
    }

    @Test
    void meusSemAlunoNemContratacaoDaZeroEmVezDeNulo() throws Exception {
        contratar(admin, admin, "TRIMESTRAL", 10_000, hoje.minusMonths(2));

        JsonNode r = api.get("/financeiro/visao-geral?meus=true", leitor, 200);
        assertThat(r.get("renovacoesProximasCount").isNumber()).isTrue();
        assertThat(r.get("renovacoesProximasCentavos").isNumber()).isTrue();
        assertThat(r.get("projecaoAnualCentavos").isNumber()).isTrue();
        confere(leitor, "?meus=true", 0, 0, 0);
    }
}
