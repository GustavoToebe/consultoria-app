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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Extrato e contas a pagar: os números fecham com o saldo e com o resultado, a taxa só existe quando há diferença, a
 * transferência fica fora dos totais, marcar como paga e desfazer, "Sem conta" item a item, permissões, isolamento e o tempo
 * com 5 mil movimentações. Dados fictícios.
 */
@AutoConfigureMockMvc
class ExtratoIntegrationTest extends AbstractIntegrationTest {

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

    @Test
    void extratoFechaComOSaldoEOResultado() throws Exception {
        String banco = conta("Banco fictício", 10_000);
        String maos = conta("Em mãos", 500);
        String naMao = cobranca("Maria Fictícia");
        baixar(naMao, banco);
        String online = cobranca("Joana Fictícia");
        baixar(online, banco);
        // Como o Overtraining Pay grava: líquido do provedor e a parte da plataforma.
        jdbc.update("update cobranca_aluno set provedor = 'ASAAS', forma = 'PIX', valor_liquido_centavos = 9801, "
                + "retencao_centavos = 200 where id = ?::uuid", online);
        lancar("Venda fictícia", "ENTRADA", 3_000, banco, null);
        lancar("Anúncio fictício", "SAIDA", 700, banco, "Marketing");
        lancar("Retirada do mês", "SAIDA", 500, maos, "Retirada");
        Map<String, Object> futura = corpo("A pagar fictícia", "SAIDA", 900, hoje.plusDays(2));
        futura.put("contaId", banco);
        api.post("/financeiro/lancamentos", admin, futura, 200);
        api.post("/financeiro/transferencias", admin, Map.of("pedidoId", UUID.randomUUID(), "origemId", banco,
                "destinoId", maos, "valorCentavos", 4_000, "data", hoje.toString()), 200);

        JsonNode tudo = api.get("/financeiro/extrato", admin, 200);
        // Duas cobranças, três lançamentos, uma taxa e uma transferência; a pagar não entra.
        assertThat(tudo.get("total").asLong()).isEqualTo(7);
        assertThat(tudo.get("entrouCentavos").asLong()).isEqualTo(23_000);
        long taxa = 10_000 - (9_801 - 200);
        assertThat(tudo.get("saiuCentavos").asLong()).isEqualTo(1_200 + taxa);
        JsonNode resultado = api.get("/financeiro/painel", admin, 200).get("resultadoDoMes");
        assertThat(tudo.get("diferencaCentavos").asLong()).isEqualTo(resultado.get("recebidoCentavos").asLong()
                + resultado.get("entradasAvulsasCentavos").asLong() - resultado.get("saidasAvulsasCentavos").asLong() - taxa);

        // Por conta a transferência entra: saldo inicial + diferença = saldo, e a soma das contas = saldo somado.
        long somado = 0;
        for (String id : List.of(banco, maos)) {
            long diferenca = api.get("/financeiro/extrato?conta=" + id, admin, 200).get("diferencaCentavos").asLong();
            long inicial = id.equals(banco) ? 10_000 : 500;
            assertThat(saldo(id)).isEqualTo(inicial + diferenca);
            somado += saldo(id);
        }
        assertThat(api.get("/financeiro/contas", admin, 200).get("saldoSomadoCentavos").asLong()).isEqualTo(somado);

        JsonNode linhaDaTaxa = itens(api.get("/financeiro/extrato?categoria=" + categoria("Taxas"), admin, 200)).getFirst();
        assertThat(linhaDaTaxa.get("origem").asString()).isEqualTo("TAXA");
        assertThat(linhaDaTaxa.get("valorCentavos").asLong()).isEqualTo(taxa);
        assertThat(linhaDaTaxa.get("alunoNome").asString()).isEqualTo("Joana Fictícia");
        assertThat(linhaDaTaxa.get("cobranca").get("id").asString()).isEqualTo(online);
        assertThat(total("?categoria=" + categoria("Consultoria"))).isEqualTo(2);
        assertThat(total("?categoria=" + categoria("Retirada"))).isEqualTo(1);
        // Transferência: fora dos totais sem conta; com conta, entra ou sai dela.
        JsonNode transferencias = api.get("/financeiro/extrato?tipo=TRANSFERENCIA", admin, 200);
        assertThat(transferencias.get("entrouCentavos").asLong()).isZero();
        assertThat(transferencias.get("saiuCentavos").asLong()).isZero();
        assertThat(itens(transferencias).getFirst().get("tipo").isNull()).isTrue();
        assertThat(itens(api.get("/financeiro/extrato?tipo=TRANSFERENCIA&conta=" + maos, admin, 200)).getFirst()
                .get("tipo").asString()).isEqualTo("ENTRADA");
        assertThat(total("?tipo=ENTRADA&conta=" + maos)).isEqualTo(1);
        assertThat(total("?tipo=SAIDA")).isEqualTo(3);
        // Busca sem acento, no nome do aluno e na descrição; curinga não vale.
        assertThat(total("?busca=joana ficticia")).isEqualTo(2);
        assertThat(total("?busca=anuncio")).isEqualTo(1);
        assertThat(total("?busca=%25")).isZero();
        assertThat(total("?de=" + hoje.plusDays(1))).isZero();
        assertThat(total("?ate=" + hoje.minusDays(1))).isZero();
        api.get("/financeiro/extrato?de=" + hoje + "&ate=" + hoje.minusDays(1), admin, 400);
        api.get("/financeiro/extrato?tipo=OUTRO", admin, 400);
        api.get("/financeiro/extrato?conta=xyz", admin, 400);

        // Estornar tira do extrato e a taxa junto.
        jdbc.update("update cobranca_aluno set situacao = 'ESTORNADA' where id = ?::uuid", online);
        assertThat(total("")).isEqualTo(5);
    }

    @Test
    void marcarComoPagaDesfazERepetirNaoDuplica() throws Exception {
        String banco = conta("Banco fictício", 0);
        Map<String, Object> mensal = corpo("Internet fictícia", "SAIDA", 12_000, hoje.minusDays(2));
        mensal.put("situacao", "A_PAGAR");
        mensal.put("repeticao", "MENSAL");
        String id = api.post("/financeiro/lancamentos", admin, mensal, 200).get("id").asString();
        api.post("/financeiro/lancamentos", admin, avulsa("Hoje", 1, hoje), 200);
        api.post("/financeiro/lancamentos", admin, avulsa("Semana", 2, hoje.plusDays(7)), 200);
        api.post("/financeiro/lancamentos", admin, avulsa("Depois", 4, hoje.plusDays(40)), 200);

        JsonNode aPagar = api.get("/financeiro/a-pagar", admin, 200);
        // A atrasada, a próxima que a repetição criou e as três avulsas.
        assertThat(aPagar.get("itens")).hasSize(5);
        assertThat(aPagar.get("itens").get(0).get("id").asString()).isEqualTo(id);
        assertThat(grupo(aPagar, "atrasadas")).isEqualTo("12000/1");
        assertThat(grupo(aPagar, "hoje")).isEqualTo("1/1");
        assertThat(grupo(aPagar, "proximos7")).isEqualTo("2/1");
        assertThat(grupo(aPagar, "depois")).isEqualTo("12004/2");

        // Paga com outro valor: só esta muda; o mesmo pedido de novo devolve o gravado.
        Map<String, Object> pagar = new LinkedHashMap<>(Map.of("data", hoje.toString(), "valorCentavos", 12_500,
                "contaId", banco, "versao", 0));
        JsonNode paga = api.post("/financeiro/lancamentos/" + id + "/pagar", admin, pagar, 200);
        assertThat(paga.get("situacao").asString()).isEqualTo("PAGO");
        assertThat(paga.get("vencimento").asString()).isEqualTo(hoje.minusDays(2).toString());
        JsonNode repetida = api.post("/financeiro/lancamentos/" + id + "/pagar", admin, pagar, 200);
        assertThat(repetida.get("versao").asLong()).isEqualTo(paga.get("versao").asLong());
        assertThat(saldo(banco)).isEqualTo(-12_500);
        assertThat(api.get("/financeiro/a-pagar", admin, 200).get("itens")).hasSize(4);
        pagar.put("valorCentavos", 12_600);
        assertThat(api.post("/financeiro/lancamentos/" + id + "/pagar", admin, pagar, 409).get("codigo").asString())
                .isEqualTo("LANCAMENTO_PAGO");

        // Desfazer volta ao vencimento e ao valor previsto, e repetir não muda nada.
        String desfazer = "/financeiro/lancamentos/" + id + "/desfazer-pagamento";
        api.post(desfazer, admin, Map.of("versao", 0), 409);
        JsonNode volta = api.post(desfazer, admin, Map.of("versao", paga.get("versao").asLong()), 200);
        assertThat(volta.get("situacao").asString()).isEqualTo("A_PAGAR");
        assertThat(volta.get("data").asString()).isEqualTo(hoje.minusDays(2).toString());
        assertThat(volta.get("valorCentavos").asLong()).isEqualTo(12_000);
        assertThat(api.post(desfazer, admin, Map.of("versao", paga.get("versao").asLong()), 200).get("versao").asLong())
                .isEqualTo(volta.get("versao").asLong());
        assertThat(saldo(banco)).isZero();
        assertThat(api.get("/financeiro/a-pagar", admin, 200).get("itens")).hasSize(5);

        // Data futura não; o que nasceu pago não tem para onde voltar.
        api.post("/financeiro/lancamentos/" + id + "/pagar", admin, Map.of("data", hoje.plusDays(1).toString(),
                "valorCentavos", 1, "versao", volta.get("versao").asLong()), 422);
        String nascida = api.post("/financeiro/lancamentos", admin, corpo("Nasceu paga", "SAIDA", 5, hoje), 200)
                .get("id").asString();
        assertThat(api.post("/financeiro/lancamentos/" + nascida + "/desfazer-pagamento", admin, Map.of("versao", 0), 409)
                .get("codigo").asString()).isEqualTo("LANCAMENTO_SEM_VENCIMENTO");
    }

    @Test
    void semContaItemAItem() throws Exception {
        String banco = conta("Banco fictício", 0);
        String cobranca = cobranca("Aluno Fictício");
        baixar(cobranca, null);
        String outraCobranca = cobranca("Outro Fictício");
        baixar(outraCobranca, null);
        String lancamento = lancar("Sem conta fictício", "SAIDA", 300, null, null);
        jdbc.update("update cobranca_aluno set valor_liquido_centavos = 9000 where id = ?::uuid", cobranca);
        // Três itens a definir e a linha da taxa, que segue o pagamento (a tela não a deixa marcar).
        assertThat(total("?conta=SEM")).isEqualTo(4);

        String caminho = "/financeiro/contas/" + banco + "/definir-sem-conta-itens";
        api.post(caminho, admin, Map.of(), 400);
        api.post(caminho, admin, Map.of("cobrancaIds", List.of(cobranca, UUID.randomUUID().toString())), 404);
        Map<String, Object> escolhidas = Map.of("cobrancaIds", List.of(cobranca), "lancamentoIds", List.of(lancamento));
        JsonNode feito = api.post(caminho, admin, escolhidas, 200);
        assertThat(feito.get("pagamentos").asInt()).isEqualTo(1);
        assertThat(feito.get("lancamentos").asInt()).isEqualTo(1);
        JsonNode deNovo = api.post(caminho, admin, escolhidas, 200);
        assertThat(deNovo.get("pagamentos").asInt()).isZero();
        assertThat(deNovo.get("lancamentos").asInt()).isZero();
        assertThat(saldo(banco)).isEqualTo(9_000 - 300);
        assertThat(total("?conta=SEM")).isEqualTo(1);

        JsonNode outro = api.novoTreinador();
        String alheia = api.post("/financeiro/contas", outro, dadosDaConta("x", 0), 200).get("id").asString();
        api.post("/financeiro/contas/" + alheia + "/definir-sem-conta-itens", outro,
                Map.of("cobrancaIds", List.of(outraCobranca)), 404);
        api.post(caminho, outro, escolhidas, 404);
    }

    @Test
    void outraConsultoriaEPermissoes() throws Exception {
        String banco = conta("Banco fictício", 0);
        baixar(cobranca("Segredo Fictício"), banco);
        api.post("/financeiro/transferencias", admin, Map.of("pedidoId", UUID.randomUUID(), "origemId", banco,
                "destinoId", conta("Outra", 0), "valorCentavos", 1, "data", hoje.toString()), 200);
        Map<String, Object> futura = avulsa("Minha", 10, hoje.plusDays(1));
        String id = api.post("/financeiro/lancamentos", admin, futura, 200).get("id").asString();
        lancar("Paga fictícia", "SAIDA", 10, banco, null);
        String marketing = categoria("Marketing");
        Map<String, Object> pagar = Map.of("data", hoje.toString(), "valorCentavos", 10, "versao", 0);

        JsonNode outro = api.novoTreinador();
        assertThat(api.get("/financeiro/extrato", outro, 200).get("total").asLong()).isZero();
        assertThat(api.get("/financeiro/a-pagar", outro, 200).get("itens")).isEmpty();
        api.get("/financeiro/extrato?conta=" + banco, outro, 404);
        api.get("/financeiro/extrato?categoria=" + marketing, outro, 404);
        api.post("/financeiro/lancamentos/" + id + "/pagar", outro, pagar, 404);
        api.post("/financeiro/lancamentos/" + id + "/desfazer-pagamento", outro, Map.of("versao", 0), 404);

        // Quem lê o financeiro lê os alunos (dependência do catálogo de permissões).
        JsonNode leitor = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        assertThat(api.get("/financeiro/extrato", leitor, 200).get("total").asLong()).isEqualTo(3);
        assertThat(total("?busca=segredo")).isEqualTo(1);
        api.get("/financeiro/a-pagar", leitor, 200);
        api.post("/financeiro/lancamentos/" + id + "/pagar", leitor, pagar, 403);
        api.post("/financeiro/lancamentos/" + id + "/desfazer-pagamento", leitor, Map.of("versao", 0), 403);
        api.post("/financeiro/contas/" + banco + "/definir-sem-conta-itens", leitor, Map.of("lancamentoIds", List.of(id)), 403);
        for (JsonNode quem : List.of(membro(Set.of("ALUNO_LER"), false),
                membro(Set.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR", "ALUNO_LER"), true))) {
            api.get("/financeiro/extrato", quem, 403);
            api.get("/financeiro/a-pagar", quem, 403);
        }
    }

    @Test
    void usoPorCategoriaBateComOExtratoDoMesmoPeriodo() throws Exception {
        String banco = conta("Banco fictício", 0);
        LocalDate antes = hoje.withDayOfMonth(1).minusDays(1);
        // Antes de qualquer leitura das categorias: o uso já acha as prontas das cobranças.
        String mensalidade = cobranca("Maria Fictícia");
        baixar(mensalidade, banco);
        jdbc.update("update cobranca_aluno set valor_liquido_centavos = 9000 where id = ?::uuid", mensalidade);
        String avulsa = cobranca("Joana Fictícia");
        baixar(avulsa, banco);
        jdbc.update("update cobranca_aluno set tipo = 'AVULSA', contratacao_id = null, competencia = null, "
                + "descricao = 'Avulsa fictícia' where id = ?::uuid", avulsa);
        JsonNode primeiro = api.get("/financeiro/categorias/uso", admin, 200);
        assertThat(primeiro.get("de").asString()).isEqualTo(hoje.withDayOfMonth(1).toString());
        assertThat(primeiro.get("ate").asString()).isEqualTo(hoje.toString());
        assertThat(uso(admin, categoria("Consultoria"))).isEqualTo("1/10000");
        assertThat(uso(admin, categoria("Avulsos"))).isEqualTo("1/10000");
        assertThat(uso(admin, categoria("Taxas"))).isEqualTo("1/1000");

        String marketing = categoria("Marketing");
        lancar("Anúncio fictício", "SAIDA", 700, banco, "Marketing");
        lancar("Anúncio sem conta", "SAIDA", 50, null, "Marketing");
        Map<String, Object> velho = corpo("Mês passado", "SAIDA", 9_999, antes);
        velho.put("categoriaId", marketing);
        api.post("/financeiro/lancamentos", admin, velho, 200);
        Map<String, Object> soAntes = corpo("Só no mês passado", "SAIDA", 40, antes);
        soAntes.put("categoriaId", categoria("Equipe"));
        api.post("/financeiro/lancamentos", admin, soAntes, 200);
        Map<String, Object> aPagar = avulsa("A pagar fictícia", 900, hoje.plusDays(2));
        aPagar.put("categoriaId", categoria("Ferramentas"));
        api.post("/financeiro/lancamentos", admin, aPagar, 200);
        lancar("Retirada do mês", "SAIDA", 500, banco, "Retirada");

        String criada = api.post("/financeiro/categorias", admin, Map.of("nome", "Café fictício", "grupo", "DESPESA"), 200)
                .get("id").asString();
        lancar("Pó fictício", "SAIDA", 30, banco, "Café fictício");
        String caminho = "/financeiro/categorias/" + criada;
        assertThat(api.put(caminho, admin, Map.of("nome", " marketing ", "grupo", "DESPESA", "versao", 0), 409)
                .get("codigo").asString()).isEqualTo("CATEGORIA_REPETIDA");
        api.put(caminho, admin, Map.of("nome", "Copa fictícia", "grupo", "DESPESA", "versao", 0), 200);
        api.post(caminho + "/arquivar", admin, Map.of(), 200);
        assertThat(api.post("/financeiro/categorias", admin, Map.of("nome", "copa ficticia", "grupo", "DESPESA"), 409)
                .get("codigo").asString()).isEqualTo("CATEGORIA_REPETIDA");

        assertThat(uso(admin, marketing)).isEqualTo("2/750");
        assertThat(uso(admin, criada)).isEqualTo("1/30");
        // Usada só antes: vem zerada. Nunca realizada (nada, ou só a pagar): não vem.
        assertThat(uso(admin, categoria("Equipe"))).isEqualTo("0/0");
        assertThat(uso(admin, categoria("Aluguel"))).isNull();
        assertThat(uso(admin, categoria("Ferramentas"))).isNull();
        // Cada linha é igual ao extrato filtrado por aquela categoria no período devolvido.
        for (JsonNode c : api.get("/financeiro/categorias", admin, 200)) {
            String id = c.get("id").asString();
            JsonNode extrato = api.get("/financeiro/extrato?categoria=" + id + "&de=" + primeiro.get("de").asString()
                    + "&ate=" + primeiro.get("ate").asString(), admin, 200);
            assertThat(uso(admin, id) == null ? "0/0" : uso(admin, id)).as(c.get("nome").asString())
                    .isEqualTo(extrato.get("total").asLong() + "/"
                            + (extrato.get("entrouCentavos").asLong() + extrato.get("saiuCentavos").asLong()));
        }
        // Arquivar e desfazer não mexe no uso.
        api.post(caminho + "/desarquivar", admin, Map.of(), 200);
        assertThat(uso(admin, criada)).isEqualTo("1/30");

        JsonNode outro = api.novoTreinador();
        assertThat(api.get("/financeiro/categorias/uso", outro, 200).get("categorias")).isEmpty();
        api.put(caminho, outro, Map.of("nome", "x", "grupo", "DESPESA", "versao", 0), 404);
        api.post(caminho + "/arquivar", outro, Map.of(), 404);
        api.post(caminho + "/desarquivar", outro, Map.of(), 404);

        JsonNode leitor = membro(Set.of("FINANCEIRO_LER", "ALUNO_LER"), false);
        assertThat(uso(leitor, marketing)).isEqualTo("2/750");
        api.post("/financeiro/categorias", leitor, Map.of("nome", "x", "grupo", "DESPESA"), 403);
        api.put(caminho, leitor, Map.of("nome", "x", "grupo", "DESPESA", "versao", 0), 403);
        api.post(caminho + "/arquivar", leitor, Map.of(), 403);
        api.post(caminho + "/desarquivar", leitor, Map.of(), 403);
        api.get("/financeiro/categorias/uso", membro(Set.of("ALUNO_LER"), false), 403);
        api.get("/financeiro/categorias/uso",
                membro(Set.of("FINANCEIRO_LER", "FINANCEIRO_ALTERAR", "ALUNO_LER"), true), 403);
    }

    /** "quantidade/centavos" da categoria no uso; nulo quando ela não vem. */
    private String uso(JsonNode quem, String categoria) throws Exception {
        for (JsonNode u : api.get("/financeiro/categorias/uso", quem, 200).get("categorias")) {
            if (u.get("categoriaId").asString().equals(categoria)) {
                return u.get("quantidade").asLong() + "/" + u.get("valorCentavos").asLong();
            }
        }
        return null;
    }

    /** O pedido da entrega 2: medir o extrato com 5 mil movimentações. O tempo sai no relatório do teste. */
    @Test
    void cincoMilMovimentacoes() throws Exception {
        String banco = conta("Banco fictício", 0);
        String maos = conta("Em mãos", 0);
        String modelo = cobranca("Aluno Fictício");
        baixar(modelo, banco);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from cobranca_aluno where id = ?::uuid", UUID.class,
                modelo);
        jdbc.update("insert into cobranca_aluno select (jsonb_populate_record(c, jsonb_build_object('id', gen_random_uuid(), "
                + "'tipo', 'AVULSA', 'contratacao_id', null, 'competencia', null, 'descricao', 'Avulsa fictícia', "
                + "'valor_liquido_centavos', case when n % 2 = 0 then 9000 end, 'pago_em', ?::date - (n % 28)))).* "
                + "from cobranca_aluno c, generate_series(1, 1999) n where c.id = ?::uuid", hoje.toString(), modelo);
        jdbc.update("insert into lancamento_financeiro(id, consultoria_id, data, descricao, valor_centavos, tipo, situacao, "
                + "conta_id) select gen_random_uuid(), ?::uuid, ?::date - (n % 28), 'Despesa fictícia ' || n, 100, 'SAIDA', "
                + "'PAGO', ?::uuid from generate_series(1, 2500) n", consultoria, hoje.toString(), banco);
        jdbc.update("insert into transferencia_financeira(id, consultoria_id, origem_id, destino_id, valor_centavos, data, "
                + "pedido_id) select gen_random_uuid(), ?::uuid, ?::uuid, ?::uuid, 1, ?::date - (n % 28), gen_random_uuid() "
                + "from generate_series(1, 500) n", consultoria, banco, maos, hoje.toString());
        jdbc.execute("analyze cobranca_aluno");
        jdbc.execute("analyze lancamento_financeiro");
        jdbc.execute("analyze transferencia_financeira");

        for (String consultaDaTela : List.of("", "?pagina=80", "?de=" + hoje.minusDays(27) + "&conta=" + banco,
                "?busca=ficticia", "?conta=SEM")) {
            api.get("/financeiro/extrato" + consultaDaTela, admin, 200);
            long antes = System.nanoTime();
            JsonNode pagina = api.get("/financeiro/extrato" + consultaDaTela, admin, 200);
            System.out.println("EXTRATO 5 mil [" + consultaDaTela.replaceAll("=[0-9a-f-]{36}", "=<id>") + "] total="
                    + pagina.get("total").asLong() + " ms=" + (System.nanoTime() - antes) / 1_000_000);
        }
        // 2.000 pagamentos + 999 taxas (a baixa do modelo não tem líquido) + 2.500 lançamentos + 500 transferências.
        assertThat(total("")).isEqualTo(5_999);
        JsonNode tudo = api.get("/financeiro/extrato?pagina=119", admin, 200);
        assertThat(tudo.get("itens")).hasSize(49);
        assertThat(tudo.get("entrouCentavos").asLong()).isEqualTo(2_000 * 10_000);
        assertThat(tudo.get("saiuCentavos").asLong()).isEqualTo(2_500 * 100 + 999 * 1_000);
    }

    private JsonNode membro(Set<String> permissoes, boolean soAlunosProprios) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", soAlunosProprios), 200).get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static String grupo(JsonNode aPagar, String nome) {
        return aPagar.get(nome).get("valorCentavos").asLong() + "/" + aPagar.get(nome).get("quantidade").asLong();
    }

    private static List<JsonNode> itens(JsonNode pagina) {
        return pagina.get("itens").valueStream().toList();
    }

    private long total(String filtro) throws Exception {
        return api.get("/financeiro/extrato" + filtro, admin, 200).get("total").asLong();
    }

    @Test
    void voltarAPagarPelaEdicaoEsqueceOValorPrevistoAntigo() throws Exception {
        String banco = conta("Banco da edição fictício", 0);
        String id = api.post("/financeiro/lancamentos", admin, avulsa("Energia fictícia", 1_000, hoje), 200).get("id").asString();
        Map<String, Object> pagar = new LinkedHashMap<>(Map.of("data", hoje.toString(), "valorCentavos", 1_200, "contaId", banco, "versao", 0));
        JsonNode paga = api.post("/financeiro/lancamentos/" + id + "/pagar", admin, pagar, 200);
        Map<String, Object> edicao = avulsa("Energia fictícia", 1_200, hoje);
        edicao.put("contaId", banco);
        edicao.put("versao", paga.get("versao").asLong());
        JsonNode aPagarDeNovo = api.put("/financeiro/lancamentos/" + id, admin, edicao, 200);
        pagar.put("versao", aPagarDeNovo.get("versao").asLong());
        JsonNode outraVez = api.post("/financeiro/lancamentos/" + id + "/pagar", admin, pagar, 200);
        JsonNode volta = api.post("/financeiro/lancamentos/" + id + "/desfazer-pagamento", admin,
                Map.of("versao", outraVez.get("versao").asLong()), 200);
        assertThat(volta.get("valorCentavos").asLong()).isEqualTo(1_200);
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

    private Map<String, Object> avulsa(String descricao, long valor, LocalDate vencimento) {
        Map<String, Object> corpo = corpo(descricao, "SAIDA", valor, vencimento);
        corpo.put("situacao", "A_PAGAR");
        return corpo;
    }

    private String lancar(String descricao, String tipo, long valor, String conta, String categoria) throws Exception {
        Map<String, Object> corpo = corpo(descricao, tipo, valor, hoje);
        corpo.put("contaId", conta);
        corpo.put("categoriaId", categoria == null ? null : categoria(categoria));
        return api.post("/financeiro/lancamentos", admin, corpo, 200).get("id").asString();
    }

    private Map<String, Object> dadosDaConta(String nome, long saldo) {
        return Map.of("nome", nome, "tipo", "BANCO", "saldoInicialCentavos", saldo, "dataInicial",
                hoje.minusDays(30).toString());
    }

    private String conta(String nome, long saldo) throws Exception {
        return api.post("/financeiro/contas", admin, dadosDaConta(nome, saldo), 200).get("id").asString();
    }

    private long saldo(String conta) throws Exception {
        for (JsonNode c : api.get("/financeiro/contas", admin, 200).get("contas")) {
            if (c.get("id").asString().equals(conta)) {
                return c.get("saldoCentavos").asLong();
            }
        }
        throw new AssertionError("Conta fora da lista.");
    }

    private String categoria(String nome) throws Exception {
        for (JsonNode c : api.get("/financeiro/categorias", admin, 200)) {
            if (c.get("nome").asString().equals(nome)) {
                return c.get("id").asString();
            }
        }
        throw new AssertionError("Categoria fora da lista: " + nome);
    }

    /** Cobrança aberta de R$ 100,00 de um aluno novo. */
    private String cobranca(String nomeDoAluno) throws Exception {
        String plano = api.post("/financeiro/planos", admin,
                Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", 10_000, "periodicidade", "MENSAL"), 200)
                .get("id").asString();
        UUID aluno = api.criarAluno(admin, nomeDoAluno);
        api.post("/alunos/" + aluno + "/contratacoes", admin,
                Map.of("planoComercialId", plano, "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
        return api.get("/alunos/" + aluno + "/cobrancas", admin, 200).get(0).get("id").asString();
    }

    private void baixar(String cobranca, String contaId) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("data", hoje.toString());
        corpo.put("forma", "DINHEIRO");
        corpo.put("versao", 0);
        corpo.put("contaId", contaId);
        api.post("/cobrancas/" + cobranca + "/baixa-manual", admin, corpo, 200);
    }
}
