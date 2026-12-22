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
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Topo das Cobranças (21/12): {@code contagens} de {@code GET /financeiro/cobrancas} (A receber, Inadimplentes, Pagas e Todas, com os
 * filtros do pedido menos a situação) e {@code GET /financeiro/exportacao/cobrancas}, o CSV do mesmo filtro. Duas consultorias.
 * Dados fictícios.
 */
@AutoConfigureMockMvc
class ContagensEExportacaoDaListaIntegrationTest extends AbstractIntegrationTest {

    private static final String LISTA = "/financeiro/cobrancas";
    private static final String CSV = "/financeiro/exportacao/cobrancas";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;
    private JsonNode outro;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        outro = api.novoTreinador();
        avulsa(admin, "Aluno Futura", hoje.plusDays(5), null);
        avulsa(admin, "Aluno Hoje", hoje, null);
        avulsa(admin, "Aluno Vencida", hoje.minusDays(3), null);
        avulsa(admin, "Aluno Antiga", hoje.minusDays(90), null);
        avulsa(admin, "Aluno Paga", hoje.minusDays(2), "PAGA");
        avulsa(admin, "Aluno Cancelada", hoje.minusDays(1), "CANCELADA");
        avulsa(outro, "Aluno Secreto", hoje.minusDays(3), null);
    }

    private void avulsa(JsonNode quem, String nome, LocalDate vencimento, String situacao) throws Exception {
        UUID aluno = api.criarAluno(quem, nome);
        api.post("/financeiro/cobrancas-avulsas", quem, Map.of("pedidoId", UUID.randomUUID().toString(), "alunoIds", List.of(aluno.toString()),
                "descricao", "Avulsa fictícia", "valorCentavos", 10_000, "primeiroVencimento", vencimento.toString(), "parcelas", 1), 201);
        if ("PAGA".equals(situacao)) {
            jdbc.update("update cobranca_aluno set situacao = 'PAGA', forma = 'DINHEIRO', pago_em = ?::date where aluno_id = ?", hoje.toString(), aluno);
        } else if (situacao != null) {
            jdbc.update("update cobranca_aluno set situacao = ? where aluno_id = ?", situacao, aluno);
        }
    }

    private List<Long> contagens(JsonNode quem, String consulta) throws Exception {
        JsonNode c = api.get(LISTA + consulta, quem, 200).get("contagens");
        return List.of(c.get("aReceber").asLong(), c.get("inadimplentes").asLong(), c.get("pagas").asLong(), c.get("todas").asLong());
    }

    private String csv(JsonNode quem, String consulta) throws Exception {
        var r = mvc.perform(MockMvcRequestBuilders.get(CSV + consulta).header("X-Treinos-Cliente", "nativo")
                .header("Authorization", ApiDeTeste.bearer(quem))).andReturn().getResponse();
        assertThat(r.getStatus()).isEqualTo(200);
        assertThat(r.getHeader("Cache-Control")).contains("no-store");
        assertThat(r.getHeader("Content-Disposition")).contains("attachment").contains("cobrancas-");
        return r.getContentAsString(StandardCharsets.UTF_8);
    }

    @Test
    void contagensBatemComAListaDeCadaSegmentoEIgnoramSoASituacao() throws Exception {
        // A que vence hoje é "a vencer": entra em A receber, não em Inadimplentes.
        assertThat(contagens(admin, "")).containsExactly(4L, 2L, 1L, 6L);
        for (String filtro : List.of("", "&de=" + hoje.minusDays(5) + "&ate=" + hoje.plusDays(10), "&busca=vencida")) {
            var c = contagens(admin, "?situacao=CANCELADA" + filtro);
            assertThat(List.of(total("?situacao=A_VENCER&situacao=VENCIDA" + filtro), total("?situacao=VENCIDA" + filtro),
                    total("?situacao=PAGA" + filtro), total("?pagina=0" + filtro))).isEqualTo(c);
        }
        // Fora do período a vencida antiga sai das contagens.
        assertThat(contagens(admin, "?de=" + hoje.minusDays(5) + "&ate=" + hoje.plusDays(10))).containsExactly(3L, 1L, 1L, 5L);
        assertThat(contagens(admin, "?busca=Ninguém")).containsExactly(0L, 0L, 0L, 0L);
    }

    private long total(String consulta) throws Exception {
        return api.get(LISTA + consulta, admin, 200).get("total").asLong();
    }

    @Test
    void contagensECsvNaoVazamEntreConsultorias() throws Exception {
        assertThat(contagens(outro, "")).containsExactly(1L, 1L, 0L, 1L);
        assertThat(csv(admin, "")).doesNotContain("Aluno Secreto");
        assertThat(csv(outro, "")).contains("Aluno Secreto").doesNotContain("Aluno Futura");
        // Aluno de outra consultoria no filtro: 404, como na lista.
        String alheio = api.get(LISTA, outro, 200).get("itens").get(0).get("alunoId").asString();
        api.get(CSV + "?alunoId=" + alheio, admin, 404);
    }

    @Test
    void csvTrazSoOFiltradoEPedePermissao() throws Exception {
        String arquivo = csv(admin, "?situacao=VENCIDA&de=" + hoje.minusDays(5) + "&ate=" + hoje);
        assertThat(arquivo.split("\r\n")).hasSize(2);
        assertThat(arquivo).contains("Aluno Vencida").doesNotContain("Aluno Antiga").doesNotContain("Aluno Paga").doesNotContain("Aluno Hoje");
        assertThat(csv(admin, "?situacao=PAGA").split("\r\n")).hasSize(2);
        assertThat(csv(admin, "").split("\r\n")).hasSize(7);
        api.get(CSV + "?situacao=QUALQUER", admin, 400);
        api.get(CSV, null, 401);
    }
}
