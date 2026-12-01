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
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Atalho "Inadimplentes" das cobranças (30/11): {@code GET /financeiro/cobrancas?situacao=VENCIDA} vem da mais atrasada para a
 * menos atrasada (vencimento crescente, em todas as páginas, sem parâmetro novo), e {@code totais.alunosInadimplentes} conta os
 * alunos DISTINTOS com cobrança aberta vencida sobre o filtro inteiro, com os mesmos filtros da lista e isolamento por
 * consultoria. Dados fictícios.
 */
@AutoConfigureMockMvc
class InadimplentesNaListaDeCobrancasIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    /** Aluno novo com uma avulsa de {@code parcelas} parcelas mensais a partir de {@code primeiro}; devolve os ids das cobranças. */
    private List<String> avulsa(JsonNode quem, String nomeDoAluno, long valor, LocalDate primeiro, int parcelas) throws Exception {
        UUID aluno = api.criarAluno(quem, nomeDoAluno);
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("pedidoId", UUID.randomUUID().toString());
        corpo.put("alunoIds", List.of(aluno.toString()));
        corpo.put("descricao", "Avulsa fictícia");
        corpo.put("valorCentavos", valor);
        corpo.put("primeiroVencimento", primeiro.toString());
        corpo.put("parcelas", parcelas);
        api.post("/financeiro/cobrancas-avulsas", quem, corpo, 201);
        List<String> ids = new ArrayList<>();
        api.get("/alunos/" + aluno + "/cobrancas", quem, 200).forEach(c -> ids.add(c.get("id").asString()));
        return ids;
    }

    @Test
    void vencidasDaMaisAtrasadaParaAMenosEAlunosDistintosNosTotais() throws Exception {
        String sufixo = UUID.randomUUID().toString().substring(0, 8);
        // Duas vencidas do mesmo aluno contam um aluno só.
        avulsa(admin, "Aluno Duas " + sufixo, 10_000, hoje.minusMonths(2), 2);
        avulsa(admin, "Aluno Uma " + sufixo, 5_000, hoje.minusDays(3), 1);
        avulsa(admin, "Aluno Futura " + sufixo, 7_000, hoje.plusDays(5), 1);
        String paga = avulsa(admin, "Aluno Paga " + sufixo, 9_000, hoje.minusDays(10), 1).get(0);
        String cancelada = avulsa(admin, "Aluno Cancelada " + sufixo, 8_000, hoje.minusDays(20), 1).get(0);
        jdbc.update("update cobranca_aluno set situacao = 'PAGA', forma = 'DINHEIRO', pago_em = ?::date where id = ?::uuid",
                hoje.minusDays(1).toString(), paga);
        jdbc.update("update cobranca_aluno set situacao = 'CANCELADA' where id = ?::uuid", cancelada);

        JsonNode vencidas = api.get("/financeiro/cobrancas?situacao=VENCIDA", admin, 200);
        assertThat(vencidas.get("total").asLong()).isEqualTo(3);
        List<Long> dias = new ArrayList<>();
        vencidas.get("itens").forEach(i -> dias.add(i.get("diasDeAtraso").asLong()));
        // Da mais atrasada para a menos atrasada.
        assertThat(dias).isSortedAccordingTo((a, b) -> Long.compare(b, a));
        assertThat(dias.get(dias.size() - 1)).isEqualTo(3L);
        JsonNode t = vencidas.get("totais");
        assertThat(t.get("alunosInadimplentes").asLong()).isEqualTo(2);
        assertThat(t.get("vencidoCentavos").asLong()).isEqualTo(25_000);

        // "A receber" (Em aberto + Vencida): os mesmos dois alunos, e a futura não conta.
        assertThat(api.get("/financeiro/cobrancas?situacao=ABERTA&situacao=VENCIDA", admin, 200).get("totais")
                .get("alunosInadimplentes").asLong()).isEqualTo(2);
        // Sem filtro de situação: a paga e a cancelada não viram inadimplente.
        assertThat(api.get("/financeiro/cobrancas", admin, 200).get("totais").get("alunosInadimplentes").asLong()).isEqualTo(2);
        // Os filtros da lista valem também aqui: busca e situação sem vencida.
        assertThat(api.get("/financeiro/cobrancas?situacao=VENCIDA&busca=Uma", admin, 200).get("totais")
                .get("alunosInadimplentes").asLong()).isEqualTo(1);
        assertThat(api.get("/financeiro/cobrancas?situacao=PAGA", admin, 200).get("totais")
                .get("alunosInadimplentes").asLong()).isZero();
    }

    @Test
    void contagemCobreTodasAsPaginasENaoVazaDeOutraConsultoria() throws Exception {
        // 60 vencidas de 60 alunos: a contagem é do filtro inteiro, não da página de 50.
        List<String> alunos = new ArrayList<>();
        for (int i = 0; i < 60; i++) {
            alunos.add(api.criarAluno(admin, "Aluno Página " + i + " " + UUID.randomUUID()).toString());
        }
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("pedidoId", UUID.randomUUID().toString());
        corpo.put("alunoIds", alunos);
        corpo.put("descricao", "Vencida");
        corpo.put("valorCentavos", 100);
        corpo.put("primeiroVencimento", hoje.minusDays(1).toString());
        corpo.put("parcelas", 1);
        api.post("/financeiro/cobrancas-avulsas", admin, corpo, 201);
        JsonNode outro = api.novoTreinador();
        avulsa(outro, "Aluno da Outra", 999_999, hoje.minusDays(10), 1);

        JsonNode primeira = api.get("/financeiro/cobrancas?situacao=VENCIDA", admin, 200);
        assertThat(primeira.get("itens")).hasSize(CobrancaService.TAMANHO_PAGINA);
        assertThat(primeira.get("totais").get("alunosInadimplentes").asLong()).isEqualTo(60);
        assertThat(api.get("/financeiro/cobrancas?situacao=VENCIDA&pagina=1", admin, 200).get("totais")
                .get("alunosInadimplentes").asLong()).isEqualTo(60);
        assertThat(api.get("/financeiro/cobrancas?situacao=VENCIDA", outro, 200).get("totais")
                .get("alunosInadimplentes").asLong()).isEqualTo(1);
        assertThat(api.get("/financeiro/cobrancas", api.novoTreinador(), 200).get("totais")
                .get("alunosInadimplentes").asLong()).isZero();
    }
}
