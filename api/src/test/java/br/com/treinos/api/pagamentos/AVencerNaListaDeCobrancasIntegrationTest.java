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
 * Chip "A vencer" das cobranças (30/11): {@code GET /financeiro/cobrancas?situacao=A_VENCER} traz só a ABERTA com vencimento de
 * hoje em diante (Brasília); a de ontem é VENCIDA. A_VENCER + VENCIDA e A_VENCER + ABERTA dão o mesmo que ABERTA (que continua
 * incluindo as vencidas), em vencimento crescente; paga e cancelada nunca entram; os totais seguem o filtro; outra consultoria
 * não vê nada; valor desconhecido é 400 {@code FILTRO_INVALIDO}. Dados fictícios.
 */
@AutoConfigureMockMvc
class AVencerNaListaDeCobrancasIntegrationTest extends AbstractIntegrationTest {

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

    /** Aluno novo com uma avulsa de parcela única vencendo em {@code vencimento}; devolve o id da cobrança. */
    private String avulsa(JsonNode quem, String nomeDoAluno, long valor, LocalDate vencimento) throws Exception {
        UUID aluno = api.criarAluno(quem, nomeDoAluno);
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("pedidoId", UUID.randomUUID().toString());
        corpo.put("alunoIds", List.of(aluno.toString()));
        corpo.put("descricao", "Avulsa fictícia");
        corpo.put("valorCentavos", valor);
        corpo.put("primeiroVencimento", vencimento.toString());
        corpo.put("parcelas", 1);
        api.post("/financeiro/cobrancas-avulsas", quem, corpo, 201);
        return api.get("/alunos/" + aluno + "/cobrancas", quem, 200).get(0).get("id").asString();
    }

    private List<String> ids(JsonNode quem, String consulta) throws Exception {
        List<String> ids = new ArrayList<>();
        api.get("/financeiro/cobrancas?" + consulta, quem, 200).get("itens").forEach(i -> ids.add(i.get("id").asString()));
        return ids;
    }

    @Test
    void aVencerComecaHojeEVencidaTerminaOntem() throws Exception {
        String sufixo = UUID.randomUUID().toString().substring(0, 8);
        String venceHoje = avulsa(admin, "Aluno Hoje " + sufixo, 1_000, hoje);
        String venceuOntem = avulsa(admin, "Aluno Ontem " + sufixo, 2_000, hoje.minusDays(1));
        String venceAmanha = avulsa(admin, "Aluno Amanhã " + sufixo, 4_000, hoje.plusDays(1));
        String paga = avulsa(admin, "Aluno Paga " + sufixo, 8_000, hoje.plusDays(2));
        String cancelada = avulsa(admin, "Aluno Cancelada " + sufixo, 16_000, hoje.plusDays(3));
        jdbc.update("update cobranca_aluno set situacao = 'PAGA', forma = 'DINHEIRO', pago_em = ?::date where id = ?::uuid",
                hoje.toString(), paga);
        jdbc.update("update cobranca_aluno set situacao = 'CANCELADA' where id = ?::uuid", cancelada);

        // A vencer: hoje e amanhã, do vencimento mais antigo para o mais novo.
        assertThat(ids(admin, "situacao=A_VENCER")).containsExactly(venceHoje, venceAmanha);
        assertThat(ids(admin, "situacao=a_vencer")).containsExactly(venceHoje, venceAmanha);
        assertThat(ids(admin, "situacao=VENCIDA")).containsExactly(venceuOntem);

        // A vencer + vencidas = em aberto (que continua incluindo as vencidas), na mesma ordem crescente.
        List<String> abertas = ids(admin, "situacao=ABERTA");
        assertThat(abertas).containsExactly(venceuOntem, venceHoje, venceAmanha);
        assertThat(ids(admin, "situacao=A_VENCER&situacao=VENCIDA")).isEqualTo(abertas);
        assertThat(ids(admin, "situacao=VENCIDA,A_VENCER")).isEqualTo(abertas);
        assertThat(ids(admin, "situacao=A_VENCER&situacao=ABERTA")).isEqualTo(abertas);

        // Combinada com uma gravada, a lista vem das mais recentes (como VENCIDA + PAGA) e a cancelada segue fora.
        assertThat(ids(admin, "situacao=A_VENCER&situacao=PAGA")).containsExactly(paga, venceAmanha, venceHoje);

        // Totais do filtro: só as a vencer, nada vencido nem inadimplente.
        JsonNode t = api.get("/financeiro/cobrancas?situacao=A_VENCER", admin, 200).get("totais");
        assertThat(t.get("totalCentavos").asLong()).isEqualTo(5_000);
        assertThat(t.get("emAbertoCentavos").asLong()).isEqualTo(5_000);
        assertThat(t.get("pagoCentavos").asLong()).isZero();
        assertThat(t.get("vencidoCentavos").asLong()).isZero();
        assertThat(t.get("alunosInadimplentes").asLong()).isZero();
        JsonNode par = api.get("/financeiro/cobrancas?situacao=A_VENCER&situacao=VENCIDA", admin, 200).get("totais");
        assertThat(par).isEqualTo(api.get("/financeiro/cobrancas?situacao=ABERTA", admin, 200).get("totais"));
        assertThat(par.get("vencidoCentavos").asLong()).isEqualTo(2_000);
    }

    /**
     * O cartão "Vencendo em 7 dias" do Início ({@code proximosRecebimentos.em7Dias} do painel) e o link dele
     * ({@code situacao=A_VENCER&de=hoje&ate=hoje+7}) contam as mesmas cobranças e o mesmo valor, com e sem {@code meus}.
     * Valores em potências de 2: qualquer cobrança a mais ou a menos muda a soma.
     */
    @Test
    void cartaoVencendoEmSeteDiasContaOQueOLinkAbre() throws Exception {
        String sufixo = UUID.randomUUID().toString().substring(0, 8);
        avulsa(admin, "Aluno Ontem " + sufixo, 1_000, hoje.minusDays(1));
        String venceHoje = avulsa(admin, "Aluno Hoje " + sufixo, 2_000, hoje);
        String venceNoSetimo = avulsa(admin, "Aluno Sétimo " + sufixo, 4_000, hoje.plusDays(7));
        avulsa(admin, "Aluno Oitavo " + sufixo, 8_000, hoje.plusDays(8));
        String paga = avulsa(admin, "Aluno Paga " + sufixo, 16_000, hoje.plusDays(2));
        String cancelada = avulsa(admin, "Aluno Cancelada " + sufixo, 32_000, hoje.plusDays(3));
        String deOutroResponsavel = avulsa(admin, "Aluno Sem Responsável " + sufixo, 64_000, hoje.plusDays(3));
        jdbc.update("update cobranca_aluno set situacao = 'PAGA', forma = 'DINHEIRO', pago_em = ?::date where id = ?::uuid",
                hoje.toString(), paga);
        jdbc.update("update cobranca_aluno set situacao = 'CANCELADA' where id = ?::uuid", cancelada);
        // O cadastro põe o admin como responsável; este aluno sai do "meus" dele e continua na consultoria.
        jdbc.update("update aluno set responsavel_id = null where id = (select aluno_id from cobranca_aluno where id = ?::uuid)",
                deOutroResponsavel);
        JsonNode outro = api.novoTreinador();
        String daOutraConsultoria = avulsa(outro, "Aluno Outra " + sufixo, 128_000, hoje.plusDays(1));

        String link = "situacao=A_VENCER&de=" + hoje + "&ate=" + hoje.plusDays(7);
        confereCartaoIgualAoLink(admin, "", link, List.of(venceHoje, deOutroResponsavel, venceNoSetimo), 70_000);
        confereCartaoIgualAoLink(admin, "?meus=true", link + "&meus=true", List.of(venceHoje, venceNoSetimo), 6_000);
        confereCartaoIgualAoLink(outro, "", link, List.of(daOutraConsultoria), 128_000);
    }

    private void confereCartaoIgualAoLink(JsonNode quem, String painel, String link, List<String> esperadas, long valor)
            throws Exception {
        JsonNode em7Dias = api.get("/financeiro/painel" + painel, quem, 200).get("proximosRecebimentos").get("em7Dias");
        JsonNode lista = api.get("/financeiro/cobrancas?" + link, quem, 200);
        List<String> ids = new ArrayList<>();
        long soma = 0;
        for (JsonNode item : lista.get("itens")) {
            ids.add(item.get("id").asString());
            soma += item.get("valorCentavos").asLong();
        }
        assertThat(ids).as(link).containsExactlyElementsOf(esperadas);
        assertThat(lista.get("total").asLong()).as(link).isEqualTo(esperadas.size());
        assertThat(em7Dias.get("cobrancas").asLong()).as(painel).isEqualTo(lista.get("total").asLong());
        assertThat(soma).as(link).isEqualTo(valor);
        assertThat(lista.get("totais").get("emAbertoCentavos").asLong()).as(link).isEqualTo(valor);
        assertThat(lista.get("totais").get("totalCentavos").asLong()).as(link).isEqualTo(valor);
        assertThat(em7Dias.get("valorCentavos").asLong()).as(painel).isEqualTo(valor);
    }

    @Test
    void naoVazaDeOutraConsultoriaEValorDesconhecidoE400() throws Exception {
        avulsa(admin, "Aluno Daqui " + UUID.randomUUID(), 1_000, hoje.plusDays(1));
        JsonNode outro = api.novoTreinador();
        assertThat(ids(outro, "situacao=A_VENCER")).isEmpty();
        assertThat(api.get("/financeiro/cobrancas?situacao=A_VENCER", outro, 200).get("totais").get("totalCentavos").asLong())
                .isZero();

        for (String consulta : List.of("situacao=A_VENCIDA", "situacao=A_VENCER&situacao=QUITADA")) {
            JsonNode erro = api.get("/financeiro/cobrancas?" + consulta, admin, 400);
            assertThat(erro.get("codigo").asString()).as(consulta).isEqualTo("FILTRO_INVALIDO");
            assertThat(erro.toString()).doesNotContain("A_VENCIDA").doesNotContain("QUITADA");
        }
    }
}
