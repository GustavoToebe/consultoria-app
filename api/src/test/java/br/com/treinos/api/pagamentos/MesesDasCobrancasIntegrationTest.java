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

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code GET /financeiro/cobrancas/meses}, o seletor de mês das Cobranças: a contagem de cada mês de vencimento bate com a lista
 * filtrada naquele mês. Duas consultorias. Dados fictícios.
 */
@AutoConfigureMockMvc
class MesesDasCobrancasIntegrationTest extends AbstractIntegrationTest {

    private static final String LISTA = "/financeiro/cobrancas";
    private static final String MESES = "/financeiro/cobrancas/meses";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private final YearMonth atual = YearMonth.from(hoje);
    private ApiDeTeste api;
    private JsonNode admin;
    private JsonNode outro;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        outro = api.novoTreinador();
        avulsa(admin, api.criarAluno(admin, "Aluno Antiga"), atual.minusMonths(13).atDay(10), null);
        avulsa(admin, api.criarAluno(admin, "Aluno Paga"), atual.minusMonths(13).atDay(20), "PAGA");
        avulsa(admin, api.criarAluno(admin, "Aluno Cancelada"), atual.minusMonths(2).atDay(5), "CANCELADA");
        avulsa(admin, api.criarAluno(admin, "Aluno Hoje"), hoje, null);
        avulsa(admin, api.criarAluno(admin, "Aluno Futura"), atual.plusMonths(2).atDay(15), null);
        avulsa(outro, api.criarAluno(outro, "Aluno Secreto"), atual.minusMonths(5).atDay(1), null);
    }

    private void avulsa(JsonNode quem, UUID aluno, LocalDate vencimento, String situacao) throws Exception {
        api.post("/financeiro/cobrancas-avulsas", quem, Map.of("pedidoId", UUID.randomUUID().toString(), "alunoIds", List.of(aluno.toString()),
                "descricao", "Avulsa fictícia", "valorCentavos", 10_000, "primeiroVencimento", vencimento.toString(), "parcelas", 1), 201);
        if ("PAGA".equals(situacao)) {
            jdbc.update("update cobranca_aluno set situacao = 'PAGA', forma = 'DINHEIRO', pago_em = ?::date where aluno_id = ?", hoje.toString(), aluno);
        } else if (situacao != null) {
            jdbc.update("update cobranca_aluno set situacao = ? where aluno_id = ?", situacao, aluno);
        }
    }

    private List<String> meses(JsonNode quem, String consulta) throws Exception {
        List<String> lidos = new ArrayList<>();
        api.get(MESES + consulta, quem, 200).forEach(m -> lidos.add(m.get("mes").asString() + "=" + m.get("quantidade").asLong()));
        return lidos;
    }

    private String mes(int deslocamento, int quantidade) {
        return atual.plusMonths(deslocamento) + "=" + quantidade;
    }

    @Test
    void cadaMesBateComAListaFiltradaNeleComOsMesmosFiltros() throws Exception {
        assertThat(meses(admin, "")).containsExactly(mes(-13, 2), mes(-2, 1), mes(0, 1), mes(2, 1));
        assertThat(meses(admin, "?situacao=VENCIDA")).containsExactly(mes(-13, 1));
        assertThat(meses(admin, "?situacao=A_VENCER")).containsExactly(mes(0, 1), mes(2, 1));
        assertThat(meses(admin, "?situacao=PAGA")).containsExactly(mes(-13, 1));
        assertThat(meses(admin, "?busca=futura")).containsExactly(mes(2, 1));
        assertThat(meses(admin, "?busca=Ninguém")).isEmpty();
        for (String filtro : List.of("", "situacao=VENCIDA", "situacao=A_VENCER&situacao=VENCIDA", "situacao=CANCELADA&situacao=PAGA",
                "busca=aluno", "forma=MANUAL", "pagoDe=" + hoje, "emissaoDe=" + hoje + "&emissaoAte=" + hoje)) {
            for (JsonNode m : api.get(MESES + "?" + filtro, admin, 200)) {
                YearMonth mes = YearMonth.parse(m.get("mes").asString());
                assertThat(api.get(LISTA + "?de=" + mes.atDay(1) + "&ate=" + mes.atEndOfMonth() + "&" + filtro, admin, 200).get("total").asLong())
                        .as("%s em %s", filtro, mes).isEqualTo(m.get("quantidade").asLong());
            }
        }
        api.get(MESES + "?situacao=QUALQUER", admin, 400);
    }

    @Test
    void naoVazaEntreConsultorias() throws Exception {
        assertThat(meses(outro, "")).containsExactly(mes(-5, 1));
        // Aluno de outra consultoria no filtro: 404, como na lista.
        String alheio = api.get(LISTA, outro, 200).get("itens").get(0).get("alunoId").asString();
        api.get(MESES + "?alunoId=" + alheio, admin, 404);
    }

    @Test
    void respeitaOResponsavelEPedePermissao() throws Exception {
        var membro = membro(Set.of("ALUNO_LER", "FINANCEIRO_LER"), false);
        var travado = membro(Set.of("ALUNO_LER", "FINANCEIRO_LER"), true);
        for (var responsavel : List.of(membro, travado)) {
            UUID aluno = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno do membro",
                    "responsavelId", responsavel.path("usuario").path("id").asString()), 200).path("id").asString());
            avulsa(admin, aluno, atual.plusMonths(3).atDay(1), null);
        }
        assertThat(meses(membro, "?meus=true")).containsExactly(mes(3, 1));
        assertThat(meses(membro, "")).contains(mes(-13, 2), mes(3, 2));
        // Com a trava "só os próprios alunos" o recorte vale mesmo sem meus=true.
        assertThat(meses(travado, "")).containsExactly(mes(3, 1));
        api.get(MESES, membro(Set.of("ALUNO_LER"), false), 403);
        api.get(MESES, null, 401);
    }

    private JsonNode membro(Set<String> permissoes, boolean trava) throws Exception {
        var perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", trava), 200);
        var convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"),
                "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
