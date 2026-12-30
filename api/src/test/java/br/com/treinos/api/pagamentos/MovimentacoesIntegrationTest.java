package br.com.treinos.api.pagamentos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.pagamentos.provedor.InfinitePay;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Movimentações do financeiro: contas e saldo registrado, transferência, "onde cai cada recebimento", categorias, lançamento
 * (pago, a pagar, repetido, comprovante), resultado só até hoje, líquido informado, permissões e isolamento. Dados fictícios.
 */
@AutoConfigureMockMvc
class MovimentacoesIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RotinaDeLancamentos rotina;
    @Autowired private BaixaDeCobranca baixaDeCobranca;
    @Autowired private PlatformTransactionManager transacoes;
    @Autowired private ConsultoriaRepository consultorias;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void saldoTransferenciaEOndeCaiCadaRecebimento() throws Exception {
        String banco = conta("Banco fictício", "BANCO", 10_000, hoje.minusDays(30));
        String maos = conta("Em mãos", "DINHEIRO", 0, hoje.minusDays(30));

        // Sem padrão, a baixa fica "Sem conta", fora dos saldos, e a ação em lote a traz.
        JsonNode solta = baixar(cobranca(), null);
        assertThat(contas().get("semConta").get("pagamentos").asLong()).isEqualTo(1);
        assertThat(contas().get("saldoSomadoCentavos").asLong()).isEqualTo(10_000);
        api.post("/financeiro/contas/" + banco + "/definir-sem-conta", admin, Map.of(), 200);
        assertThat(saldo(banco)).isEqualTo(20_000);
        assertThat(contas().get("semConta").get("pagamentos").asLong()).isZero();

        // A padrão da forma vale daqui em diante; mudá-la não mexe no que já foi.
        api.put("/financeiro/contas/padroes", admin, Map.of("origem", "DINHEIRO", "contaId", maos), 204);
        JsonNode emMaos = baixar(cobranca(), null);
        assertThat(saldo(maos)).isEqualTo(10_000);
        api.put("/financeiro/contas/padroes", admin, Map.of("origem", "DINHEIRO", "contaId", banco), 204);
        assertThat(saldo(maos)).isEqualTo(10_000);
        Map<String, Object> semPadrao = new LinkedHashMap<>();
        semPadrao.put("origem", "DINHEIRO");
        semPadrao.put("contaId", null);
        api.put("/financeiro/contas/padroes", admin, semPadrao, 204);
        assertThat(contas().get("padroes")).isEmpty();
        api.put("/financeiro/contas/padroes", admin, Map.of("origem", "DINHEIRO", "contaId", banco), 204);

        // Desfazer a baixa e estornar tiram do saldo.
        desfazer(emMaos);
        assertThat(saldo(maos)).isZero();
        estornar(solta);
        assertThat(saldo(banco)).isEqualTo(10_000);
        baixar(cobranca(), maos);
        assertThat(saldo(maos)).isEqualTo(10_000);

        // Transferência: um registro só, não é receita nem despesa, o clique repetido não duplica.
        Map<String, Object> corpo = Map.of("pedidoId", UUID.randomUUID(), "origemId", maos, "destinoId", banco,
                "valorCentavos", 4_000, "data", hoje.toString());
        JsonNode antes = api.get("/financeiro/painel", admin, 200).get("resultadoDoMes");
        String id = api.post("/financeiro/transferencias", admin, corpo, 200).get("id").asString();
        assertThat(api.post("/financeiro/transferencias", admin, corpo, 200).get("id").asString()).isEqualTo(id);
        assertThat(saldo(maos)).isEqualTo(6_000);
        assertThat(saldo(banco)).isEqualTo(14_000);
        assertThat(contas().get("saldoSomadoCentavos").asLong()).isEqualTo(20_000);
        assertThat(api.get("/financeiro/painel", admin, 200).get("resultadoDoMes")).isEqualTo(antes);
        assertThat(api.get("/financeiro/transferencias", admin, 200).get("total").asLong()).isEqualTo(1);
        api.post("/financeiro/transferencias", admin, Map.of("pedidoId", UUID.randomUUID(), "origemId", banco,
                "destinoId", banco, "valorCentavos", 1, "data", hoje.toString()), 422);

        // Com movimentação só arquiva; sem, exclui. Arquivada sai do padrão e do saldo somado.
        api.delete("/financeiro/contas/" + banco + "?versao=" + conta(banco).get("versao").asLong(), admin, 409);
        api.post("/financeiro/contas/" + banco + "/arquivar", admin, Map.of(), 200);
        assertThat(contas().get("padroes")).isEmpty();
        assertThat(contas().get("saldoSomadoCentavos").asLong()).isEqualTo(6_000);
        String vazia = conta("Sem uso", "BANCO", 500, hoje);
        api.delete("/financeiro/contas/" + vazia + "?versao=" + conta(vazia).get("versao").asLong(), admin, 204);
    }

    @Test
    void lancamentoPagoAPagarESemDuplicar() throws Exception {
        String banco = conta("Banco fictício", "BANCO", 0, hoje.minusDays(5));
        Map<String, Object> entrada = corpo("Venda fictícia", "ENTRADA", 3_000, hoje);
        entrada.put("contaId", banco);
        String id = api.post("/financeiro/lancamentos", admin, entrada, 200).get("id").asString();
        assertThat(api.post("/financeiro/lancamentos", admin, entrada, 200).get("id").asString()).isEqualTo(id);
        assertThat(api.get("/financeiro/lancamentos", admin, 200).get("total").asLong()).isEqualTo(1);

        // Antes da data inicial da conta não conta; a pagar também não.
        Map<String, Object> antiga = corpo("Antiga", "SAIDA", 700, hoje.minusDays(6));
        antiga.put("contaId", banco);
        api.post("/financeiro/lancamentos", admin, antiga, 200);
        Map<String, Object> futura = corpo("Conta a pagar", "SAIDA", 900, hoje.plusDays(10));
        futura.put("contaId", banco);
        JsonNode aPagar = api.post("/financeiro/lancamentos", admin, futura, 200);
        assertThat(aPagar.get("situacao").asString()).isEqualTo("A_PAGAR");
        assertThat(aPagar.get("vencimento").asString()).isEqualTo(hoje.plusDays(10).toString());
        assertThat(saldo(banco)).isEqualTo(3_000);
        api.post("/financeiro/lancamentos", admin, corpo("Entrada futura", "ENTRADA", 1, hoje.plusDays(1)), 422);

        // "Já paguei" com a data do pagamento entra no saldo.
        Map<String, Object> paga = corpo("Conta a pagar", "SAIDA", 900, hoje);
        paga.put("contaId", banco);
        paga.put("situacao", "PAGO");
        paga.put("versao", aPagar.get("versao").asLong());
        api.put("/financeiro/lancamentos/" + aPagar.get("id").asString(), admin, paga, 200);
        assertThat(saldo(banco)).isEqualTo(2_100);
    }

    @Test
    void repeticaoCriaSoAProximaESegueODiaDoMes() throws Exception {
        LocalDate ancora = LocalDate.of(hoje.getYear() - 1, 1, 31);
        Map<String, Object> mensal = corpo("Aluguel fictício", "SAIDA", 1_000, ancora);
        mensal.put("repeticao", "MENSAL");
        mensal.put("situacao", "A_PAGAR");
        api.post("/financeiro/lancamentos", admin, mensal, 200);
        List<String> vencimentos = jdbc.queryForList("select data::text from lancamento_financeiro where consultoria_id = ?::uuid "
                + "order by serie_numero", String.class, consultoria());
        // Atrasada: uma por mês até a primeira que ainda não venceu, sempre no dia 31 ou no último do mês.
        assertThat(vencimentos).startsWith(ancora.toString(), ancora.plusMonths(1).toString(), ancora.plusMonths(2).toString(),
                ancora.plusMonths(3).toString());
        assertThat(ancora.plusMonths(1).getMonthValue()).isEqualTo(2);
        assertThat(ancora.plusMonths(2).getDayOfMonth()).isEqualTo(31);
        assertThat(LocalDate.parse(vencimentos.getLast())).isAfterOrEqualTo(hoje);
        assertThat(LocalDate.parse(vencimentos.get(vencimentos.size() - 2))).isBefore(hoje);
        rotina.rodarNa(consultoria(), hoje);
        rotina.rodarNa(consultoria(), hoje);
        assertThat(total()).isEqualTo(vencimentos.size());

        JsonNode outro = api.novoTreinador();
        Map<String, Object> parcelado = corpo("Notebook fictício", "SAIDA", 500, hoje.plusDays(3));
        parcelado.put("repeticao", "PARCELADO");
        parcelado.put("parcelas", 3);
        JsonNode primeira = api.post("/financeiro/lancamentos", outro, parcelado, 200);
        assertThat(primeira.get("parcelas").asInt()).isEqualTo(3);
        assertThat(api.get("/financeiro/lancamentos", outro, 200).get("total").asLong()).isEqualTo(1);
        // Pagar a última criada traz a seguinte; "esta e as próximas" não muda o que foi pago.
        Map<String, Object> pagar = corpo("Notebook fictício", "SAIDA", 500, hoje);
        pagar.put("situacao", "PAGO");
        pagar.put("versao", primeira.get("versao").asLong());
        api.put("/financeiro/lancamentos/" + primeira.get("id").asString(), outro, pagar, 200);
        JsonNode segunda = porParcela(outro, 2);
        Map<String, Object> novoValor = corpo("Notebook fictício", "SAIDA", 800, LocalDate.parse(segunda.get("data").asString()));
        novoValor.put("versao", segunda.get("versao").asLong());
        novoValor.put("escopo", "ESTA_E_PROXIMAS");
        JsonNode alterada = api.put("/financeiro/lancamentos/" + segunda.get("id").asString(), outro, novoValor, 200);
        assertThat(porParcela(outro, 1).get("valorCentavos").asLong()).isEqualTo(500);
        assertThat(alterada.get("valorCentavos").asLong()).isEqualTo(800);
        api.delete("/financeiro/lancamentos/" + segunda.get("id").asString() + "?escopo=ESTA_E_PROXIMAS&versao="
                + alterada.get("versao").asLong(), outro, 204);
        assertThat(api.get("/financeiro/lancamentos", outro, 200).get("total").asLong()).isEqualTo(1);

        Map<String, Object> entrada = corpo("Entrada", "ENTRADA", 1, hoje);
        entrada.put("repeticao", "MENSAL");
        api.post("/financeiro/lancamentos", outro, entrada, 422);
        parcelado.put("pedidoId", UUID.randomUUID());
        parcelado.put("parcelas", 25);
        api.post("/financeiro/lancamentos", outro, parcelado, 422);

        // O parcelado para no total, por mais que o tempo passe.
        JsonNode terceiro = api.novoTreinador();
        parcelado.put("parcelas", 3);
        api.post("/financeiro/lancamentos", terceiro, parcelado, 200);
        rotina.rodarNa(consultoriaDe(terceiro), hoje.plusYears(2));
        assertThat(api.get("/financeiro/lancamentos", terceiro, 200).get("total").asLong()).isEqualTo(3);

        // A próxima da anual nasce a mais de um ano; editá-la sem mudar a data continua valendo.
        Map<String, Object> anual = corpo("Domínio fictício", "SAIDA", 100, hoje.plusMonths(2));
        anual.put("repeticao", "ANUAL");
        JsonNode primeiraAnual = api.post("/financeiro/lancamentos", terceiro, anual, 200);
        Map<String, Object> adiantado = corpo("Domínio fictício", "SAIDA", 100, hoje);
        adiantado.put("situacao", "PAGO");
        adiantado.put("versao", primeiraAnual.get("versao").asLong());
        api.put("/financeiro/lancamentos/" + primeiraAnual.get("id").asString(), terceiro, adiantado, 200);
        LocalDate seguinte = hoje.plusMonths(2).plusYears(1);
        for (JsonNode l : api.get("/financeiro/lancamentos", terceiro, 200).get("itens")) {
            if (l.get("data").asString().equals(seguinte.toString())) {
                Map<String, Object> novoPreco = corpo("Domínio fictício", "SAIDA", 120, seguinte);
                novoPreco.put("versao", l.get("versao").asLong());
                api.put("/financeiro/lancamentos/" + l.get("id").asString(), terceiro, novoPreco, 200);
                return;
            }
        }
        throw new AssertionError("A próxima da anual não foi criada.");
    }

    @Test
    void resultadoSoAteHojeELegadoConvertido() throws Exception {
        LocalDate fimDoMesPassado = hoje.withDayOfMonth(1).minusDays(1);
        api.post("/financeiro/lancamentos", admin, corpo("Mês passado", "SAIDA", 111, fimDoMesPassado), 200);
        api.post("/financeiro/lancamentos", admin, corpo("Hoje", "SAIDA", 222, hoje), 200);
        api.post("/financeiro/lancamentos", admin, corpo("A pagar", "SAIDA", 333, hoje.plusDays(1)), 200);
        legado("Antiga", hoje, "Aluguel");
        legado("Antiga também", hoje, "aluguel ");
        legado("Antiga futura", hoje.plusDays(2), "Cafezinho fictício");
        JsonNode mes = api.get("/financeiro/painel", admin, 200).get("resultadoDoMes");
        assertThat(mes.get("saidasAvulsasCentavos").asLong()).isEqualTo(222 + 200);

        rotina.rodarNa(consultoria(), hoje);
        rotina.rodarNa(consultoria(), hoje);
        assertThat(jdbc.queryForList("select situacao from lancamento_financeiro where consultoria_id = ?::uuid and descricao = 'Antiga futura'",
                String.class, consultoria())).containsExactly("A_PAGAR");
        assertThat(jdbc.queryForList("select distinct categoria_id::text from lancamento_financeiro where consultoria_id = ?::uuid "
                + "and descricao in ('Antiga', 'Antiga também')", String.class, consultoria()))
                .containsExactly(categoria("Aluguel").get("id").asString());
        assertThat(categoria("Cafezinho fictício").get("grupo").asString()).isEqualTo("DESPESA");
        assertThat(api.get("/financeiro/painel", admin, 200).get("resultadoDoMes")).isEqualTo(mes);
    }

    @Test
    void categoriasNaoDuplicamENaoMudamDeGrupoDepoisDeUsadas() throws Exception {
        JsonNode nova = api.post("/financeiro/categorias", admin, Map.of("nome", "Café fictício", "grupo", "DESPESA"), 200);
        api.post("/financeiro/categorias", admin, Map.of("nome", "cafe  FICTÍCIO", "grupo", "DESPESA"), 409);
        Map<String, Object> corpo = corpo("Pó", "SAIDA", 50, hoje);
        corpo.put("categoriaId", nova.get("id").asString());
        api.post("/financeiro/lancamentos", admin, corpo, 200);
        String caminho = "/financeiro/categorias/" + nova.get("id").asString();
        api.put(caminho, admin, Map.of("nome", "Café", "grupo", "RECEITA", "versao", nova.get("versao").asLong()), 409);
        api.put(caminho, admin, Map.of("nome", "Copa", "grupo", "DESPESA", "versao", nova.get("versao").asLong()), 200);
        assertThat(api.get("/financeiro/lancamentos", admin, 200).get("itens").get(0).get("categoria").asString()).isEqualTo("Copa");
        api.post(caminho + "/arquivar", admin, Map.of(), 200);
        corpo.put("pedidoId", UUID.randomUUID());
        api.post("/financeiro/lancamentos", admin, corpo, 409);
        // Categoria de receita não serve numa saída.
        corpo.put("categoriaId", categoria("Consultoria").get("id").asString());
        api.post("/financeiro/lancamentos", admin, corpo, 422);
    }

    @Test
    void baixaDoProvedorUsaAPadraoDaFormaENuncaFalhaPorFaltaDela() throws Exception {
        String recebimento = conta("Recebimento fictício", "RECEBIMENTO", 0, hoje.minusDays(5));
        JsonNode sem = cobranca();
        baixarDoProvedor(sem);
        assertThat(contaDaCobranca(sem)).isNull();
        api.put("/financeiro/contas/padroes", admin, Map.of("origem", "INFINITEPAY", "contaId", recebimento), 204);
        JsonNode com = cobranca();
        baixarDoProvedor(com);
        assertThat(contaDaCobranca(com)).isEqualTo(recebimento);
        assertThat(saldo(recebimento)).isEqualTo(10_000);
    }

    @Test
    void liquidoMostraSoOInformado() throws Exception {
        JsonNode paga = baixar(cobranca(), null);
        baixar(cobranca(), null);
        JsonNode antes = api.get("/financeiro/painel", admin, 200).get("liquido");
        assertThat(antes.get("disponivel").asBoolean()).isFalse();
        assertThat(antes.get("cobrancasSemLiquido").asLong()).isEqualTo(2);
        jdbc.update("update cobranca_aluno set provedor = 'ASAAS', forma = 'PIX', valor_liquido_centavos = 9801 where id = ?::uuid",
                paga.get("id").asString());
        JsonNode depois = api.get("/financeiro/painel", admin, 200).get("liquido");
        // Sempre falso: o app instalado mostraria o bruto como líquido. O atual decide por liquidoCentavos.
        assertThat(depois.get("disponivel").asBoolean()).isFalse();
        assertThat(depois.get("liquidoCentavos").asLong()).isEqualTo(9_801);
        assertThat(depois.get("cobrancasSemLiquido").asLong()).isEqualTo(1);
    }

    @Test
    void comprovanteSaiComOLancamento() throws Exception {
        String id = api.post("/financeiro/lancamentos", admin, corpo("Com nota", "SAIDA", 10, hoje), 200).get("id").asString();
        String caminho = "/financeiro/lancamentos/" + id + "/comprovante";
        assertThat(anexar(caminho, admin, "texto".getBytes(StandardCharsets.UTF_8))).isEqualTo(422);
        assertThat(anexar(caminho, api.novoTreinador(), pdf())).isEqualTo(404);
        assertThat(anexar(caminho, admin, pdf())).isEqualTo(200);
        assertThat(api.get(caminho, admin, 200).get("url").asString()).isNotBlank();
        api.delete(caminho, admin, 200);
        api.get(caminho, admin, 404);

        // Excluir o lançamento leva o arquivo junto.
        assertThat(anexar(caminho, admin, pdf())).isEqualTo(200);
        String arquivo = jdbc.queryForObject("select comprovante_id::text from lancamento_financeiro where id = ?::uuid",
                String.class, id);
        assertThat(MinioDeTeste.chaves()).anyMatch(k -> k.contains(arquivo));
        long versao = api.get("/financeiro/lancamentos", admin, 200).get("itens").get(0).get("versao").asLong();
        api.delete("/financeiro/lancamentos/" + id + "?versao=" + versao, admin, 204);
        assertThat(MinioDeTeste.chaves()).noneMatch(k -> k.contains(arquivo));
    }

    @Test
    void contaDeRepeticaoEncerradaPodeSerExcluida() throws Exception {
        String banco = conta("Banco fictício", "BANCO", 0, hoje);
        Map<String, Object> mensal = corpo("Assinatura fictícia", "SAIDA", 100, hoje.plusDays(1));
        mensal.put("repeticao", "MENSAL");
        mensal.put("contaId", banco);
        JsonNode criada = api.post("/financeiro/lancamentos", admin, mensal, 200);
        String exclusao = "/financeiro/contas/" + banco + "?versao=" + conta(banco).get("versao").asLong();
        api.delete(exclusao, admin, 409);
        api.delete("/financeiro/lancamentos/" + criada.get("id").asString() + "?escopo=ESTA_E_PROXIMAS&versao="
                + criada.get("versao").asLong(), admin, 204);
        api.delete(exclusao, admin, 204);
    }

    @Test
    void outraConsultoriaEPermissoes() throws Exception {
        String banco = conta("Banco fictício", "BANCO", 0, hoje);
        String outraDaqui = conta("Outra", "BANCO", 0, hoje);
        JsonNode minha = categoria("Marketing");
        String lancamento = api.post("/financeiro/lancamentos", admin, corpo("Meu", "SAIDA", 10, hoje), 200).get("id").asString();
        JsonNode cobranca = cobranca();

        JsonNode outro = api.novoTreinador();
        assertThat(api.get("/financeiro/contas", outro, 200).get("contas")).isEmpty();
        api.put("/financeiro/contas/" + banco, outro, dadosDaConta("x", "BANCO", 0, hoje, 0L), 404);
        api.delete("/financeiro/contas/" + banco + "?versao=0", outro, 404);
        api.post("/financeiro/contas/" + banco + "/definir-sem-conta", outro, Map.of(), 404);
        api.put("/financeiro/contas/padroes", outro, Map.of("origem", "DINHEIRO", "contaId", banco), 404);
        api.post("/financeiro/transferencias", outro, Map.of("pedidoId", UUID.randomUUID(), "origemId", banco,
                "destinoId", outraDaqui, "valorCentavos", 1, "data", hoje.toString()), 404);
        Map<String, Object> comContaAlheia = corpo("Alheio", "SAIDA", 10, hoje);
        comContaAlheia.put("contaId", banco);
        api.post("/financeiro/lancamentos", outro, comContaAlheia, 404);
        comContaAlheia.remove("contaId");
        comContaAlheia.put("categoriaId", minha.get("id").asString());
        api.post("/financeiro/lancamentos", outro, comContaAlheia, 404);
        api.put("/financeiro/categorias/" + minha.get("id").asString(), outro,
                Map.of("nome", "x", "grupo", "DESPESA", "versao", 0), 404);
        api.get("/financeiro/lancamentos/" + lancamento + "/comprovante", outro, 404);

        JsonNode leitor = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        api.get("/financeiro/contas", leitor, 200);
        api.get("/financeiro/categorias", leitor, 200);
        api.post("/financeiro/contas", leitor, dadosDaConta("x", "BANCO", 0, hoje, null), 403);
        api.post("/financeiro/categorias", leitor, Map.of("nome", "x", "grupo", "DESPESA"), 403);
        api.post("/cobrancas/" + cobranca.get("id").asString() + "/baixa-manual", leitor,
                Map.of("data", hoje.toString(), "forma", "DINHEIRO", "versao", 0, "contaId", banco), 403);
        for (JsonNode quem : List.of(membro(Set.of("ALUNO_LER"), false),
                membro(Set.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR", "ALUNO_LER"), true))) {
            for (String rota : List.of("/financeiro/contas", "/financeiro/categorias", "/financeiro/transferencias",
                    "/financeiro/lancamentos", "/financeiro/lancamentos/" + lancamento + "/comprovante")) {
                api.get(rota, quem, 403);
            }
        }
    }

    @Test
    void appInstaladoEditaSemApagarOQueNaoConhece() throws Exception {
        String banco = conta("Banco fictício", "BANCO", 0, hoje.minusDays(5));
        Map<String, Object> completo = corpo("Fornecedor fictício", "SAIDA", 100, hoje);
        completo.put("contaId", banco);
        completo.put("paraQuem", "Alguém fictício");
        completo.put("forma", "PIX");
        completo.put("observacao", "Nota fictícia");
        String id = api.post("/financeiro/lancamentos", admin, completo, 200).get("id").asString();

        Map<String, Object> antigo = corpo("Editado", "SAIDA", 200, hoje);
        antigo.remove("pedidoId");
        antigo.put("versao", 0);
        JsonNode editado = api.put("/financeiro/lancamentos/" + id, admin, antigo, 200);
        assertThat(editado.get("contaId").asString()).isEqualTo(banco);
        assertThat(editado.get("paraQuem").asString()).isEqualTo("Alguém fictício");
        assertThat(editado.get("forma").asString()).isEqualTo("PIX");
        assertThat(editado.get("observacao").asString()).isEqualTo("Nota fictícia");

        // A tela nova manda a situação: aí o PUT substitui e o omitido é apagado.
        antigo.put("situacao", "PAGO");
        antigo.put("versao", editado.get("versao").asLong());
        JsonNode limpo = api.put("/financeiro/lancamentos/" + id, admin, antigo, 200);
        for (String campo : List.of("contaId", "paraQuem", "forma", "observacao")) {
            assertThat(limpo.get(campo).isNull()).as(campo).isTrue();
        }

        // Sem pedidoId (app instalado) grava, e cada envio é um lançamento.
        antigo.remove("versao");
        antigo.remove("situacao");
        api.post("/financeiro/lancamentos", admin, antigo, 200);
        api.post("/financeiro/lancamentos", admin, antigo, 200);
        assertThat(total()).isEqualTo(3);
    }

    @Test
    void entradaAntigaComDataFuturaContinuaEditavel() throws Exception {
        jdbc.update("insert into lancamento_financeiro(id, consultoria_id, data, descricao, valor_centavos, tipo) "
                + "values (gen_random_uuid(), ?::uuid, ?::date, 'Entrada antiga', 100, 'ENTRADA')",
                consultoria(), hoje.plusDays(3).toString());
        rotina.rodarNa(consultoria(), hoje);
        JsonNode entrada = api.get("/financeiro/lancamentos", admin, 200).get("itens").get(0);
        assertThat(entrada.get("situacao").asString()).isEqualTo("A_PAGAR");
        assertThat(api.get("/financeiro/painel", admin, 200).get("resultadoDoMes").get("entradasAvulsasCentavos").asLong())
                .isZero();

        Map<String, Object> antigo = corpo("Entrada corrigida", "ENTRADA", 100, hoje.plusDays(3));
        antigo.put("versao", entrada.get("versao").asLong());
        String caminho = "/financeiro/lancamentos/" + entrada.get("id").asString();
        JsonNode editada = api.put(caminho, admin, antigo, 200);
        assertThat(editada.get("situacao").asString()).isEqualTo("A_PAGAR");
        antigo.put("data", hoje.toString());
        antigo.put("situacao", "PAGO");
        antigo.put("versao", editada.get("versao").asLong());
        assertThat(api.put(caminho, admin, antigo, 200).get("situacao").asString()).isEqualTo("PAGO");
    }

    @Test
    void arquivarTiraAContaDaRepeticaoEDoQueEstaAPagar() throws Exception {
        String banco = conta("Banco fictício", "BANCO", 0, hoje.minusDays(5));
        Map<String, Object> mensal = corpo("Assinatura fictícia", "SAIDA", 100, hoje);
        mensal.put("repeticao", "MENSAL");
        mensal.put("situacao", "PAGO");
        mensal.put("contaId", banco);
        api.post("/financeiro/lancamentos", admin, mensal, 200);
        assertThat(porParcela(admin, 2).get("contaId").asString()).isEqualTo(banco);

        api.post("/financeiro/contas/" + banco + "/arquivar", admin, Map.of(), 200);
        assertThat(porParcela(admin, 2).get("contaId").isNull()).isTrue();
        JsonNode paga = porParcela(admin, 1);
        assertThat(paga.get("contaId").asString()).isEqualTo(banco);

        // Editar a paga "esta e as próximas" não devolve a conta arquivada à série.
        Map<String, Object> editar = corpo("Assinatura fictícia", "SAIDA", 150, hoje);
        editar.put("contaId", banco);
        editar.put("situacao", "PAGO");
        editar.put("escopo", "ESTA_E_PROXIMAS");
        editar.put("versao", paga.get("versao").asLong());
        api.put("/financeiro/lancamentos/" + paga.get("id").asString(), admin, editar, 200);
        assertThat(porParcela(admin, 2).get("contaId").isNull()).isTrue();
        assertThat(jdbc.queryForObject("select count(*) from serie_de_lancamento where consultoria_id = ?::uuid "
                + "and conta_id is not null", Long.class, consultoria())).isZero();
    }

    @Test
    void mesmoPedidoComOutroConteudoEConflito() throws Exception {
        Map<String, Object> lancamento = corpo("Compra fictícia", "SAIDA", 100, hoje);
        lancamento.put("categoria", "Material fictício");
        api.post("/financeiro/lancamentos", admin, lancamento, 200);
        api.post("/financeiro/lancamentos", admin, lancamento, 200);
        lancamento.put("valorCentavos", 101);
        assertThat(api.post("/financeiro/lancamentos", admin, lancamento, 409).get("codigo").asString())
                .isEqualTo("PEDIDO_JA_USADO");
        assertThat(total()).isEqualTo(1);

        String origem = conta("Banco fictício", "BANCO", 0, hoje);
        String destino = conta("Em mãos", "DINHEIRO", 0, hoje);
        Map<String, Object> transferencia = new LinkedHashMap<>(Map.of("pedidoId", UUID.randomUUID(), "origemId", origem,
                "destinoId", destino, "valorCentavos", 1, "data", hoje.toString()));
        api.post("/financeiro/transferencias", admin, transferencia, 200);
        transferencia.put("valorCentavos", 2);
        assertThat(api.post("/financeiro/transferencias", admin, transferencia, 409).get("codigo").asString())
                .isEqualTo("PEDIDO_JA_USADO");
        assertThat(saldo(destino)).isEqualTo(1);
    }

    @Test
    void categoriaArquivadaNaoVoltaPeloNome() throws Exception {
        Map<String, Object> corpo = corpo("Anúncio fictício", "SAIDA", 100, hoje);
        corpo.put("categoria", "Marketing");
        String id = api.post("/financeiro/lancamentos", admin, corpo, 200).get("id").asString();
        api.post("/financeiro/categorias/" + categoria("Marketing").get("id").asString() + "/arquivar", admin, Map.of(), 200);

        Map<String, Object> novo = corpo("Outro", "SAIDA", 100, hoje);
        novo.put("categoria", "marketing");
        assertThat(api.post("/financeiro/lancamentos", admin, novo, 409).get("codigo").asString())
                .isEqualTo("CATEGORIA_ARQUIVADA");
        // Quem já a tinha continua com ela (o app instalado reenvia o nome a cada edição), e o legado ainda a recebe.
        corpo.put("versao", 0);
        assertThat(api.put("/financeiro/lancamentos/" + id, admin, corpo, 200).get("categoria").asString()).isEqualTo("Marketing");
        legado("Antiga", hoje, "Marketing");
        rotina.rodarNa(consultoria(), hoje);
        assertThat(jdbc.queryForObject("select categoria_id::text from lancamento_financeiro where consultoria_id = ?::uuid "
                + "and descricao = 'Antiga'", String.class, consultoria())).isEqualTo(categoria("Marketing").get("id").asString());
    }

    @Test
    void estaEAsProximasAPartirDeUmPagoNaoFingeExcluir() throws Exception {
        Map<String, Object> mensal = corpo("Assinatura fictícia", "SAIDA", 100, hoje);
        mensal.put("repeticao", "MENSAL");
        JsonNode paga = api.post("/financeiro/lancamentos", admin, mensal, 200);
        String exclusao = "/financeiro/lancamentos/" + paga.get("id").asString() + "?escopo=ESTA_E_PROXIMAS&versao="
                + paga.get("versao").asLong();
        JsonNode recusa = api.delete(exclusao, admin, 409);
        assertThat(recusa.get("codigo").asString()).isEqualTo("LANCAMENTO_PAGO");
        assertThat(recusa.get("message").asString()).contains("Movimentações › A pagar", "Esta e as próximas");
        assertThat(total()).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from serie_de_lancamento where consultoria_id = ?::uuid "
                + "and encerrada_em is null", Long.class, consultoria())).isEqualTo(1);
    }

    @Test
    void rotinaTravaAConsultoriaAntesDeMexerNosLancamentos() throws Exception {
        UUID consultoria = consultoria();
        legado("Antiga", hoje, "Categoria fictícia");
        var tx = new TransactionTemplate(transacoes);
        Thread emParalelo = new Thread(() -> rotina.rodarNa(consultoria, hoje));
        tx.executeWithoutResult(s -> {
            consultorias.travar(consultoria);
            emParalelo.start();
            esperarAlguemNaTrava();
            // A rotina está parada na consultoria sem ter travado linha: o nowait passa.
            assertThat(jdbc.queryForList("select id from lancamento_financeiro where consultoria_id = ?::uuid for update nowait",
                    consultoria)).hasSize(1);
        });
        emParalelo.join(30_000);
        assertThat(jdbc.queryForObject("select situacao from lancamento_financeiro where consultoria_id = ?::uuid",
                String.class, consultoria)).isEqualTo("PAGO");
    }

    private void esperarAlguemNaTrava() {
        long limite = System.nanoTime() + 20_000_000_000L;
        while (jdbc.queryForObject("select count(*) from pg_locks where not granted", Long.class) == 0) {
            assertThat(System.nanoTime()).as("a rotina não chegou na trava").isLessThan(limite);
            Thread.onSpinWait();
        }
    }

    private UUID consultoria() {
        return consultoriaDe(admin);
    }

    private UUID consultoriaDe(JsonNode quem) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                quem.get("usuario").get("id").asString());
    }

    private long total() {
        return jdbc.queryForObject("select count(*) from lancamento_financeiro where consultoria_id = ?::uuid", Long.class,
                consultoria());
    }

    private Map<String, Object> corpo(String descricao, String tipo, long valor, LocalDate data) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("pedidoId", UUID.randomUUID());
        corpo.put("data", data.toString());
        corpo.put("descricao", descricao);
        corpo.put("valorCentavos", valor);
        corpo.put("tipo", tipo);
        return corpo;
    }

    private void legado(String descricao, LocalDate data, String categoria) {
        jdbc.update("insert into lancamento_financeiro(id, consultoria_id, data, descricao, valor_centavos, tipo, categoria) "
                        + "values (gen_random_uuid(), ?::uuid, ?::date, ?, 100, 'SAIDA', ?)",
                consultoria(), data.toString(), descricao, categoria);
    }

    private static Map<String, Object> dadosDaConta(String nome, String tipo, long saldo, LocalDate desde, Long versao) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", nome);
        corpo.put("tipo", tipo);
        corpo.put("saldoInicialCentavos", saldo);
        corpo.put("dataInicial", desde.toString());
        corpo.put("versao", versao);
        return corpo;
    }

    private String conta(String nome, String tipo, long saldo, LocalDate desde) throws Exception {
        return api.post("/financeiro/contas", admin, dadosDaConta(nome, tipo, saldo, desde, null), 200).get("id").asString();
    }

    private JsonNode contas() throws Exception {
        return api.get("/financeiro/contas", admin, 200);
    }

    private JsonNode conta(String id) throws Exception {
        for (JsonNode c : contas().get("contas")) {
            if (c.get("id").asString().equals(id)) {
                return c;
            }
        }
        throw new AssertionError("Conta fora da lista.");
    }

    private long saldo(String conta) throws Exception {
        return conta(conta).get("saldoCentavos").asLong();
    }

    private JsonNode categoria(String nome) throws Exception {
        for (JsonNode c : api.get("/financeiro/categorias", admin, 200)) {
            if (c.get("nome").asString().equals(nome)) {
                return c;
            }
        }
        throw new AssertionError("Categoria fora da lista: " + nome);
    }

    private JsonNode porParcela(JsonNode quem, int parcela) throws Exception {
        for (JsonNode l : api.get("/financeiro/lancamentos", quem, 200).get("itens")) {
            if (l.get("parcela").asInt() == parcela) {
                return l;
            }
        }
        throw new AssertionError("Parcela não criada: " + parcela);
    }

    /** Cobrança aberta de R$ 100,00 de um aluno novo. */
    private JsonNode cobranca() throws Exception {
        String plano = api.post("/financeiro/planos", admin,
                Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", 10_000, "periodicidade", "MENSAL"), 200)
                .get("id").asString();
        UUID aluno = api.criarAluno(admin, "Aluno Fictício " + UUID.randomUUID());
        api.post("/alunos/" + aluno + "/contratacoes", admin,
                Map.of("planoComercialId", plano, "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
        return api.get("/alunos/" + aluno + "/cobrancas", admin, 200).get(0);
    }

    private JsonNode baixar(JsonNode cobranca, String contaId) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("data", hoje.toString());
        corpo.put("forma", "DINHEIRO");
        corpo.put("versao", cobranca.get("versao").asLong());
        corpo.put("contaId", contaId);
        api.post("/cobrancas/" + cobranca.get("id").asString() + "/baixa-manual", admin, corpo, 200);
        return atual(cobranca);
    }

    private JsonNode atual(JsonNode cobranca) throws Exception {
        for (JsonNode c : api.get("/alunos/" + cobranca.get("alunoId").asString() + "/cobrancas", admin, 200)) {
            if (c.get("id").asString().equals(cobranca.get("id").asString())) {
                return c;
            }
        }
        throw new AssertionError("Cobrança fora da lista.");
    }

    private void desfazer(JsonNode cobranca) throws Exception {
        api.post("/cobrancas/" + cobranca.get("id").asString() + "/desfazer-baixa", admin,
                Map.of("motivo", "Engano fictício", "versao", cobranca.get("versao").asLong()), 200);
    }

    private void estornar(JsonNode cobranca) {
        UUID id = UUID.fromString(cobranca.get("id").asString());
        var tx = new TransactionTemplate(transacoes);
        TenantContext.executarComo(consultoria(), () -> tx.execute(s -> baixaDeCobranca.estornar(id, "Devolvido", null)));
    }

    private void baixarDoProvedor(JsonNode cobranca) {
        UUID id = UUID.fromString(cobranca.get("id").asString());
        var tx = new TransactionTemplate(transacoes);
        TenantContext.executarComo(consultoria(), () -> tx.execute(s -> baixaDeCobranca.baixarDoProvedor(id,
                new BaixaDeCobranca.Baixa(InfinitePay.CODIGO, FormaDePagamento.PIX, hoje, null, null, null, "teste-" + id))));
    }

    private String contaDaCobranca(JsonNode cobranca) {
        return jdbc.queryForObject("select conta_id::text from cobranca_aluno where id = ?::uuid", String.class,
                cobranca.get("id").asString());
    }

    private static byte[] pdf() {
        return "%PDF-1.4\n%fictício\n%%EOF\n".getBytes(StandardCharsets.UTF_8);
    }

    private int anexar(String caminho, JsonNode quem, byte[] bytes) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.multipart(caminho)
                        .file(new MockMultipartFile("arquivo", "nota.pdf", "application/pdf", bytes))
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(quem)))
                .andReturn().getResponse().getStatus();
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }
}
