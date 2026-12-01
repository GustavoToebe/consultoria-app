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
 * O app já instalado nos celulares (contrato da base anterior à inadimplência) continua funcionando: {@code cartoes.emAtraso} do
 * painel, {@code GET /financeiro/inadimplentes} por cobrança, {@code GET /financeiro/alunos-em-atraso} e o
 * {@code PUT /financeiro/lembretes} sem os quatro campos de atraso (que não desliga a pausa automática já ligada). O formato novo
 * fica em {@code GET /financeiro/inadimplentes/por-aluno}. Dados fictícios; cada teste cria a própria consultoria.
 */
@AutoConfigureMockMvc
class ClienteAntigoDoAppIntegrationTest extends AbstractIntegrationTest {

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

    /** Uma avulsa com uma parcela por vencimento (de {@code valor} cada); devolve os ids na ordem dos vencimentos. */
    private List<UUID> cobrancas(UUID aluno, long valor, LocalDate... vencimentos) throws Exception {
        api.post("/financeiro/cobrancas-avulsas", admin, Map.of("pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(aluno.toString()), "descricao", "Cobrança fictícia", "valorCentavos", valor,
                "primeiroVencimento", hoje.plusDays(1).toString(), "parcelas", vencimentos.length), 201);
        List<UUID> ids = jdbc.queryForList("select id from cobranca_aluno where aluno_id = ? order by parcela", UUID.class, aluno);
        for (int i = 0; i < vencimentos.length; i++) {
            jdbc.update("update cobranca_aluno set vencimento = ?::date where id = ?", vencimentos[i].toString(), ids.get(i));
        }
        return ids;
    }

    @Test
    void painelInadimplentesEAlunosEmAtrasoNoFormatoAntigoEOPorAlunoNoNovo() throws Exception {
        UUID a = api.criarAluno(admin, "Aluno Antigo A " + UUID.randomUUID());
        List<UUID> deA = cobrancas(a, 3_000, hoje.minusDays(20), hoje.minusDays(5), hoje.plusDays(10));
        UUID b = api.criarAluno(admin, "Aluno Antigo B " + UUID.randomUUID());
        List<UUID> deB = cobrancas(b, 7_000, hoje.minusDays(3));

        // Painel: o emAtraso de antes (valor e quantidade, com o recorte do período) ao lado dos novos.
        JsonNode cartoes = api.get("/financeiro/painel", admin, 200).get("cartoes");
        assertThat(cartoes.get("emAtraso").get("valorCentavos").asLong()).isEqualTo(2 * 3_000 + 7_000);
        assertThat(cartoes.get("emAtraso").get("cobrancas").asLong()).isEqualTo(3);
        assertThat(cartoes.get("emAtraso")).isEqualTo(cartoes.get("venceuNoPeriodo"));
        assertThat(cartoes.get("vencidas").get("valorCentavos").asLong()).isEqualTo(2 * 3_000 + 7_000);
        assertThat(cartoes.get("vencidas").get("cobrancas").asLong()).isEqualTo(3);

        // Inadimplentes antigo: uma linha por COBRANÇA, das mais antigas; total = cobranças.
        JsonNode antigo = api.get("/financeiro/inadimplentes", admin, 200);
        assertThat(antigo.get("total").asLong()).isEqualTo(3);
        assertThat(antigo.get("valorTotalCentavos").asLong()).isEqualTo(2 * 3_000 + 7_000);
        assertThat(antigo.get("pagina").asInt()).isZero();
        assertThat(antigo.has("cobrancas")).isFalse();
        List<String> ids = new ArrayList<>();
        antigo.get("itens").forEach(i -> ids.add(i.get("cobrancaId").asString()));
        assertThat(ids).containsExactly(deA.get(0).toString(), deA.get(1).toString(), deB.get(0).toString());
        JsonNode primeira = antigo.get("itens").get(0);
        assertThat(primeira.get("alunoId").asString()).isEqualTo(a.toString());
        assertThat(primeira.get("alunoNome").asString()).startsWith("Aluno Antigo A");
        assertThat(primeira.get("valorCentavos").asLong()).isEqualTo(3_000);
        assertThat(primeira.get("vencimento").asString()).isEqualTo(hoje.minusDays(20).toString());
        assertThat(primeira.get("diasDeAtraso").asLong()).isEqualTo(20);
        assertThat(primeira.has("cobrancasEmAberto")).isFalse();

        // Alunos em atraso (rota deprecada): só ids, cada aluno uma vez.
        JsonNode emAtraso = api.get("/financeiro/alunos-em-atraso", admin, 200);
        List<String> alunos = new ArrayList<>();
        emAtraso.get("alunoIds").forEach(i -> alunos.add(i.asString()));
        assertThat(alunos).containsExactlyInAnyOrder(a.toString(), b.toString());
        assertThat(emAtraso.get("truncado").asBoolean()).isFalse();

        // O formato novo, por aluno: total = alunos, cobrancas = o mesmo número do cartoes.vencidas.
        JsonNode porAluno = api.get("/financeiro/inadimplentes/por-aluno", admin, 200);
        assertThat(porAluno.get("total").asLong()).isEqualTo(2);
        assertThat(porAluno.get("cobrancas").asLong()).isEqualTo(cartoes.get("vencidas").get("cobrancas").asLong());
        assertThat(porAluno.get("valorTotalCentavos").asLong()).isEqualTo(2 * 3_000 + 7_000);
        JsonNode itemA = porAluno.get("itens").get(0);
        assertThat(itemA.get("alunoId").asString()).isEqualTo(a.toString());
        assertThat(itemA.get("cobrancasEmAberto").asLong()).isEqualTo(2);
        assertThat(itemA.get("totalCentavos").asLong()).isEqualTo(2 * 3_000);
        assertThat(itemA.get("maiorAtrasoDias").asLong()).isEqualTo(20);
        assertThat(itemA.get("cobrancaMaisAntigaId").asString()).isEqualTo(deA.get(0).toString());
        assertThat(api.get("/financeiro/inadimplentes/por-aluno?ordem=NOME", admin, 400).get("codigo").asString())
                .isEqualTo("FILTRO_INVALIDO");
    }

    @Test
    void lembretesSemOsCamposDeAtrasoValemEMantemAPausaJaLigada() throws Exception {
        // Nunca configurou: o corpo antigo cria a configuração com o padrão do atraso (tudo desligado, 3 e 10 dias).
        JsonNode criada = api.put("/financeiro/lembretes", admin, antigo(true, null), 200);
        assertThat(criada.get("ligado").asBoolean()).isTrue();
        assertThat(criada.get("atrasoAvisoLigado").asBoolean()).isFalse();
        assertThat(criada.get("atrasoAvisoDias").asInt()).isEqualTo(3);
        assertThat(criada.get("pausaAutomaticaLigada").asBoolean()).isFalse();
        assertThat(criada.get("pausaAutomaticaDias").asInt()).isEqualTo(10);

        // O app novo liga o aviso e a pausa.
        Map<String, Object> novo = antigo(true, criada.get("versao").asLong());
        novo.put("atrasoAvisoLigado", true);
        novo.put("atrasoAvisoDias", 5);
        novo.put("pausaAutomaticaLigada", true);
        novo.put("pausaAutomaticaDias", 12);
        long versao = api.put("/financeiro/lembretes", admin, novo, 200).get("versao").asLong();

        // O app antigo salva só os campos dele: muda o que mandou e mantém o gravado do atraso.
        JsonNode depois = api.put("/financeiro/lembretes", admin, antigo(false, versao), 200);
        assertThat(depois.get("ligado").asBoolean()).isFalse();
        assertThat(depois.get("atrasoAvisoLigado").asBoolean()).isTrue();
        assertThat(depois.get("atrasoAvisoDias").asInt()).isEqualTo(5);
        assertThat(depois.get("pausaAutomaticaLigada").asBoolean()).as("o app antigo não desliga a pausa").isTrue();
        assertThat(depois.get("pausaAutomaticaDias").asInt()).isEqualTo(12);
        assertThat(api.get("/financeiro/lembretes", admin, 200).get("pausaAutomaticaLigada").asBoolean()).isTrue();

        // Presente continua conferido, mesmo sozinho.
        Map<String, Object> fora = antigo(false, depois.get("versao").asLong());
        fora.put("pausaAutomaticaDias", 2);
        JsonNode erro = api.put("/financeiro/lembretes", admin, fora, 422);
        assertThat(erro.get("codigo").asString()).isEqualTo("LEMBRETES_INVALIDOS");
        assertThat(erro.get("fieldErrors").get(0).get("field").asString()).isEqualTo("pausaAutomaticaDias");
    }

    /** O corpo que o app já instalado manda: só os quatro campos dos lembretes e a versão. */
    private static Map<String, Object> antigo(boolean ligado, Long versao) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("ligado", ligado);
        corpo.put("diasAntes", 3);
        corpo.put("noDia", true);
        corpo.put("diasDepois", 3);
        if (versao != null) {
            corpo.put("versao", versao);
        }
        return corpo;
    }
}
