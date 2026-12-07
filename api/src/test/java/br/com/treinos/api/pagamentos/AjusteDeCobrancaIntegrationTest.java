package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import tools.jackson.databind.JsonNode;

import java.sql.Date;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Mudar vencimento e dar desconto (item 5 da inadimplência). Herda o contexto da Kiwify ligada para testar a recusa da mensalidade
 * automática; as contas sem credencial da Kiwify têm cobrança comum. Dados fictícios; nenhuma chamada real.
 */
@AutoConfigureMockMvc
class AjusteDeCobrancaIntegrationTest extends KiwifyDeTeste {

    @Autowired private LembretesDeCobranca lembretes;
    @Autowired private EnviadorDeEmail enviador;

    /** Aluno novo com uma avulsa aberta; devolve a cobrança como a equipe a vê. */
    private JsonNode avulsa(JsonNode login, long valor, LocalDate vencimento) throws Exception {
        UUID aluno = api.criarAluno(login, "Aluno Ajuste " + UUID.randomUUID());
        api.post("/financeiro/cobrancas-avulsas", login, Map.of("pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(aluno.toString()), "descricao", "Consultoria extra", "valorCentavos", valor,
                "primeiroVencimento", vencimento.toString(), "parcelas", 1), 201);
        return api.get("/alunos/" + aluno + "/cobrancas", login, 200).get(0);
    }

    private JsonNode atual(JsonNode login, JsonNode c) throws Exception {
        return api.get("/alunos/" + c.get("alunoId").asString() + "/cobrancas", login, 200).get(0);
    }

    private static String id(JsonNode c) {
        return c.get("id").asString();
    }

    private static Map<String, Object> vencimento(LocalDate data, String motivo, long versao) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("vencimento", data.toString());
        corpo.put("motivo", motivo);
        corpo.put("versao", versao);
        return corpo;
    }

    private static Map<String, Object> desconto(Long valor, Object percentual, String motivo, Long versao) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("valorCentavos", valor);
        corpo.put("percentual", percentual);
        corpo.put("motivo", motivo);
        corpo.put("versao", versao);
        return corpo;
    }

    private void semearLink(String cobranca) {
        jdbc.update("update cobranca_aluno set link_url = 'https://checkout.falsa.test/pagar/x', link_slug = 'slug-x', "
                + "link_valor_centavos = valor_centavos, link_gerado_em = now(), link_valido_ate = now() + interval '30 days' "
                + "where id = ?::uuid", cobranca);
    }

    private void conferirLinkZerado(String cobranca) {
        Map<String, Object> linha = jdbc.queryForMap("select link_url, link_slug, link_valor_centavos, link_gerado_em, "
                + "link_valido_ate from cobranca_aluno where id = ?::uuid", cobranca);
        assertThat(linha.values()).allMatch(java.util.Objects::isNull);
    }

    private List<String> resumos(String cobranca, String acao) {
        return jdbc.queryForList("select resumo from auditoria where entidade_id = ?::uuid and acao = ?", String.class,
                cobranca, acao);
    }

    private JsonNode membro(JsonNode dono, Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", dono, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", dono,
                Map.of("nome", "Leitor", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static void conferir422(JsonNode erro, String campo) {
        assertThat(erro.get("codigo").asString()).isEqualTo("AJUSTE_INVALIDO");
        assertThat(erro.get("fieldErrors").get(0).get("field").asString()).isEqualTo(campo);
    }

    // ---- vencimento ----

    @Test
    void mudarVencimentoGuardaOOriginalSoNaPrimeiraVezZeraOLinkEAuditaSemDataNemMotivo() throws Exception {
        JsonNode admin = api.novoTreinador();
        LocalDate antes = hoje.plusDays(5);
        JsonNode c = avulsa(admin, 10_000, antes);
        assertThat(c.get("ajuste").get("permitido").asBoolean()).isTrue();
        assertThat(c.get("ajuste").get("motivo").isNull()).isTrue();
        assertThat(c.get("ajuste").get("descontoPermitido").asBoolean()).isTrue();
        assertThat(c.get("ajuste").get("descontoMotivo").isNull()).isTrue();
        assertThat(c.get("vencimentoOriginal").isNull()).isTrue();
        semearLink(id(c));
        String marcador = "MARCADOR-" + UUID.randomUUID();

        JsonNode primeira = api.post("/cobrancas/" + id(c) + "/vencimento", admin,
                vencimento(hoje.plusDays(20), marcador, c.get("versao").asLong()), 200);

        assertThat(primeira.get("vencimento").asString()).isEqualTo(hoje.plusDays(20).toString());
        assertThat(primeira.get("vencimentoOriginal").asString()).isEqualTo(antes.toString());
        assertThat(primeira.get("motivo").asString()).isEqualTo(marcador);
        assertThat(primeira.get("valorCentavos").asLong()).isEqualTo(10_000);
        assertThat(primeira.get("valorOriginalCentavos").isNull()).isTrue();
        conferirLinkZerado(id(c));

        JsonNode segunda = api.post("/cobrancas/" + id(c) + "/vencimento", admin,
                vencimento(hoje.plusDays(30), null, primeira.get("versao").asLong()), 200);
        assertThat(segunda.get("vencimento").asString()).isEqualTo(hoje.plusDays(30).toString());
        assertThat(segunda.get("vencimentoOriginal").asString()).as("o original nunca é sobrescrito").isEqualTo(antes.toString());
        assertThat(segunda.get("motivo").asString()).as("sem motivo, o gravado fica").isEqualTo(marcador);

        JsonNode velha = api.post("/cobrancas/" + id(c) + "/vencimento", admin,
                vencimento(hoje.plusDays(40), null, primeira.get("versao").asLong()), 409);
        assertThat(velha.get("codigo").asString()).isEqualTo("CONFLITO_EDICAO");
        assertThat(atual(admin, c).get("vencimento").asString()).isEqualTo(hoje.plusDays(30).toString());

        assertThat(resumos(id(c), "COBRANCA_VENCIMENTO_ALTERADO"))
                .containsExactly("Mudou o vencimento de uma cobrança.", "Mudou o vencimento de uma cobrança.");
    }

    @Test
    void vencimentoAnteriorAHojeIgualAoAtualOuAlemDeUmAnoDa422() throws Exception {
        JsonNode admin = api.novoTreinador();
        JsonNode c = avulsa(admin, 10_000, hoje.plusDays(5));
        long versao = c.get("versao").asLong();

        conferir422(api.post("/cobrancas/" + id(c) + "/vencimento", admin, vencimento(hoje.minusDays(1), null, versao), 422),
                "vencimento");
        conferir422(api.post("/cobrancas/" + id(c) + "/vencimento", admin, vencimento(hoje.plusDays(5), null, versao), 422),
                "vencimento");
        conferir422(api.post("/cobrancas/" + id(c) + "/vencimento", admin,
                vencimento(hoje.plusYears(1).plusDays(1), null, versao), 422), "vencimento");
        api.post("/cobrancas/" + id(c) + "/vencimento", admin, vencimento(hoje.plusYears(1), null, versao), 200);
    }

    @Test
    void naMensalidadeACompetenciaNaoMuda() throws Exception {
        JsonNode admin = api.novoTreinador();
        JsonNode plano = api.post("/financeiro/planos", admin,
                Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", 20_000, "periodicidade", "MENSAL"), 200);
        UUID aluno = api.criarAluno(admin, "Aluno Mensal " + UUID.randomUUID());
        api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId", plano.get("id").asString(),
                "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
        JsonNode c = api.get("/alunos/" + aluno + "/cobrancas", admin, 200).get(0);
        LocalDate novo = LocalDate.parse(c.get("vencimento").asString()).plusDays(10);

        JsonNode depois = api.post("/cobrancas/" + id(c) + "/vencimento", admin,
                vencimento(novo, null, c.get("versao").asLong()), 200);

        assertThat(depois.get("tipo").asString()).isEqualTo("MENSALIDADE");
        assertThat(depois.get("competencia").asString()).isEqualTo(c.get("competencia").asString());
        assertThat(depois.get("vencimento").asString()).isEqualTo(novo.toString());
    }

    @Test
    void osLembretesPendentesSaemParaARotinaRefazerPelaDataNovaEOEnviadoFica() throws Exception {
        JsonNode admin = api.novoTreinador();
        UUID consultoria = consultoriaDe(admin);
        api.put("/financeiro/lembretes", admin, Map.of("ligado", true, "diasAntes", 3, "noDia", true, "diasDepois", 3,
                "atrasoAvisoLigado", false, "atrasoAvisoDias", 3, "pausaAutomaticaLigada", false, "pausaAutomaticaDias", 10), 200);
        JsonNode c = avulsa(admin, 10_000, hoje.plusDays(3));
        UUID cobranca = UUID.fromString(id(c));
        jdbc.update("insert into lembrete_cobranca (id, consultoria_id, cobranca_id, tipo, data_prevista) values (?, ?, ?, 'ANTES', ?)",
                UUID.randomUUID(), consultoria, cobranca, Date.valueOf(hoje));
        jdbc.update("insert into lembrete_cobranca (id, consultoria_id, cobranca_id, tipo, data_prevista, situacao, tentativas, "
                + "enviado_em) values (?, ?, ?, 'NO_DIA', ?, 'ENVIADO', 1, now())",
                UUID.randomUUID(), consultoria, cobranca, Date.valueOf(hoje));
        LocalDate novo = hoje.plusDays(10);

        api.post("/cobrancas/" + id(c) + "/vencimento", admin, vencimento(novo, null, c.get("versao").asLong()), 200);

        assertThat(jdbc.queryForList("select tipo || ':' || situacao from lembrete_cobranca where cobranca_id = ?", String.class,
                cobranca)).containsExactly("NO_DIA:ENVIADO");

        lembretes.rodar(novo.minusDays(3), enviador);
        lembretes.rodar(novo, enviador);

        assertThat(jdbc.queryForObject("select data_prevista from lembrete_cobranca where cobranca_id = ? and tipo = 'ANTES'",
                LocalDate.class, cobranca)).as("o ANTES nasce de novo pela data nova").isEqualTo(novo.minusDays(3));
        assertThat(jdbc.queryForList("select situacao from lembrete_cobranca where cobranca_id = ? and tipo = 'NO_DIA'",
                String.class, cobranca)).as("o já enviado nunca é reenviado").containsExactly("ENVIADO");
    }

    // ---- desconto ----

    @Test
    void previaSoLeEConfereOsCampos() throws Exception {
        JsonNode admin = api.novoTreinador();
        JsonNode c = avulsa(admin, 10_000, hoje.plusDays(5));
        String rota = "/cobrancas/" + id(c) + "/desconto/previa";

        JsonNode porValor = api.post(rota, admin, Map.of("valorCentavos", 2_500), 200);
        assertThat(porValor.get("valorAtualCentavos").asLong()).isEqualTo(10_000);
        assertThat(porValor.get("descontoCentavos").asLong()).isEqualTo(2_500);
        assertThat(porValor.get("valorFinalCentavos").asLong()).isEqualTo(7_500);
        assertThat(api.post(rota, admin, Map.of("percentual", 12.5), 200).get("descontoCentavos").asLong()).isEqualTo(1_250);

        conferir422(api.post(rota, admin, Map.of(), 422), "valorCentavos");
        conferir422(api.post(rota, admin, Map.of("valorCentavos", 100, "percentual", 10), 422), "valorCentavos");
        conferir422(api.post(rota, admin, Map.of("percentual", 12.345), 422), "percentual");
        conferir422(api.post(rota, admin, Map.of("percentual", 100.01), 422), "percentual");
        conferir422(api.post(rota, admin, Map.of("percentual", 100), 422), "percentual");
        conferir422(api.post(rota, admin, Map.of("valorCentavos", 0), 422), "valorCentavos");

        JsonNode depois = atual(admin, c);
        assertThat(depois.get("valorCentavos").asLong()).isEqualTo(10_000);
        assertThat(depois.get("versao").asLong()).isEqualTo(c.get("versao").asLong());
    }

    @Test
    void descontoGuardaOOriginalSoNaPrimeiraVezZeraOLinkEOTotalReflete() throws Exception {
        JsonNode admin = api.novoTreinador();
        JsonNode c = avulsa(admin, 10_000, hoje.plusDays(5));
        semearLink(id(c));
        String rota = "/cobrancas/" + id(c) + "/desconto";

        JsonNode primeira = api.post(rota, admin, desconto(null, 10, "MARCADOR-desconto", c.get("versao").asLong()), 200);
        assertThat(primeira.get("valorCentavos").asLong()).isEqualTo(9_000);
        assertThat(primeira.get("valorOriginalCentavos").asLong()).isEqualTo(10_000);
        assertThat(primeira.get("vencimentoOriginal").isNull()).isTrue();
        conferirLinkZerado(id(c));

        JsonNode segunda = api.post(rota, admin, desconto(1_000L, null, null, primeira.get("versao").asLong()), 200);
        assertThat(segunda.get("valorCentavos").asLong()).isEqualTo(8_000);
        assertThat(segunda.get("valorOriginalCentavos").asLong()).as("o original nunca é sobrescrito").isEqualTo(10_000);

        conferir422(api.post(rota, admin, desconto(8_000L, null, null, segunda.get("versao").asLong()), 422), "valorCentavos");
        assertThat(api.post(rota, admin, desconto(100L, null, null, primeira.get("versao").asLong()), 409).get("codigo").asString())
                .isEqualTo("CONFLITO_EDICAO");

        JsonNode pagina = api.get("/financeiro/cobrancas?alunoId=" + c.get("alunoId").asString(), admin, 200);
        assertThat(pagina.get("totais").get("totalCentavos").asLong()).isEqualTo(8_000);
        assertThat(pagina.get("totais").get("emAbertoCentavos").asLong()).isEqualTo(8_000);
        assertThat(resumos(id(c), "COBRANCA_DESCONTO_DADO"))
                .containsExactly("Deu desconto em uma cobrança.", "Deu desconto em uma cobrança.");
    }

    // ---- recusas ----

    @Test
    void naoAbertaKiwifyEOvertrainingPayRecusamComOMotivo() throws Exception {
        Conta conta = novaConta();
        Assinante kiwify = novoAssinante(conta);
        JsonNode daKiwify = cobrancasDe(conta, kiwify.aluno(), "ABERTA").get(0);
        conferirRecusa(conta.login(), daKiwify, AjusteDeCobrancaService.DA_KIWIFY);

        JsonNode admin = api.novoTreinador();
        JsonNode noAsaas = avulsa(admin, 10_000, hoje.plusDays(5));
        jdbc.update("update cobranca_aluno set asaas_cobranca_id = ? where id = ?::uuid", "pay_ficticio_" + UUID.randomUUID(),
                id(noAsaas));
        conferirRecusa(admin, atual(admin, noAsaas), AjusteDeCobrancaService.NO_OVERTRAINING_PAY);

        JsonNode cancelada = avulsa(admin, 10_000, hoje.plusDays(5));
        api.post("/cobrancas/" + id(cancelada) + "/cancelar", admin, Map.of("motivo", "Teste", "versao",
                cancelada.get("versao").asLong()), 200);
        conferirRecusa(admin, atual(admin, cancelada), AjusteDeCobrancaService.NAO_ABERTA);
    }

    private void conferirRecusa(JsonNode login, JsonNode c, String mensagem) throws Exception {
        assertThat(c.get("ajuste").get("permitido").asBoolean()).isFalse();
        assertThat(c.get("ajuste").get("motivo").asString()).isEqualTo(mensagem);
        // O desconto recusa pelo mesmo motivo.
        assertThat(c.get("ajuste").get("descontoPermitido").asBoolean()).isFalse();
        assertThat(c.get("ajuste").get("descontoMotivo").asString()).isEqualTo(mensagem);
        long versao = c.get("versao").asLong();
        for (JsonNode erro : List.of(
                api.post("/cobrancas/" + id(c) + "/vencimento", login, vencimento(hoje.plusDays(40), null, versao), 409),
                api.post("/cobrancas/" + id(c) + "/desconto/previa", login, Map.of("valorCentavos", 100), 409),
                api.post("/cobrancas/" + id(c) + "/desconto", login, desconto(100L, null, null, versao), 409))) {
            assertThat(erro.get("codigo").asString()).isEqualTo("AJUSTE_INDISPONIVEL");
            assertThat(erro.get("message").asString()).isEqualTo(mensagem);
        }
    }

    @Test
    void parcelaDeContratoFechadoEDeAcordoMudamOVencimentoMasNaoAceitamDesconto() throws Exception {
        JsonNode admin = api.novoTreinador();
        ContratoDeTeste contrato = new ContratoDeTeste(api, admin);
        UUID aluno = contrato.aluno();
        contrato.contratar(aluno, ContratoDeTeste.corpo(contrato.plano("TRIMESTRAL"), "PARCELADO_FIXO", 30_000L,
                ContratoDeTeste.entrada(10_000, hoje, false, null), List.of(ContratoDeTeste.parcela(hoje.plusMonths(1), 10_000),
                        ContratoDeTeste.parcela(hoje.plusMonths(2), 10_000))), 200);
        List<JsonNode> doContrato = contrato.cobrancas(aluno);
        assertThat(doContrato).hasSize(3);
        for (JsonNode c : doContrato) {
            conferirSemDesconto(admin, c);
        }
        JsonNode parcela = contrato.doTipo(aluno, "RENEGOCIACAO").get(0);
        api.post("/cobrancas/" + id(parcela) + "/vencimento", admin,
                vencimento(LocalDate.parse(parcela.get("vencimento").asString()).plusDays(7), null, parcela.get("versao").asLong()), 200);
        JsonNode bloco = contrato.contratacao(aluno).get("contrato");
        assertThat(bloco.get("saldoCentavos").asLong()).isEqualTo(30_000);
        assertThat(contrato.cobrancas(aluno).stream().mapToLong(c -> c.get("valorCentavos").asLong()).sum()).isEqualTo(30_000);

        // Parcela de acordo de renegociação (sem contrato): o mesmo.
        JsonNode original = avulsa(admin, 10_000, hoje.plusDays(5));
        api.post("/cobrancas/renegociar", admin, Map.of("itens", List.of(Map.of("cobrancaId", id(original), "versao",
                original.get("versao").asLong())), "acrescimoCentavos", 0, "descontoCentavos", 0, "parcelas", 2,
                "primeiroVencimento", hoje.plusDays(10).toString(), "pedidoId", UUID.randomUUID().toString(), "motivo", "Acordo fictício"), 201);
        JsonNode doAcordo = null;
        for (JsonNode c : api.get("/alunos/" + original.get("alunoId").asString() + "/cobrancas", admin, 200)) {
            if ("RENEGOCIACAO".equals(c.get("tipo").asString())) {
                doAcordo = c;
            }
        }
        assertThat(doAcordo).isNotNull();
        conferirSemDesconto(admin, doAcordo);
        api.post("/cobrancas/" + id(doAcordo) + "/vencimento", admin,
                vencimento(LocalDate.parse(doAcordo.get("vencimento").asString()).plusDays(3), null, doAcordo.get("versao").asLong()), 200);
    }

    private void conferirSemDesconto(JsonNode login, JsonNode c) throws Exception {
        assertThat(c.get("ajuste").get("permitido").asBoolean()).as("o vencimento continua permitido").isTrue();
        assertThat(c.get("ajuste").get("motivo").isNull()).isTrue();
        // O app já sabe pela leitura que o desconto não vale, antes do 409.
        assertThat(c.get("ajuste").get("descontoPermitido").asBoolean()).isFalse();
        assertThat(c.get("ajuste").get("descontoMotivo").asString()).isEqualTo(AjusteDeCobrancaService.DESCONTO_NO_CONTRATO);
        for (JsonNode erro : List.of(
                api.post("/cobrancas/" + id(c) + "/desconto/previa", login, Map.of("valorCentavos", 100), 409),
                api.post("/cobrancas/" + id(c) + "/desconto", login, desconto(100L, null, null, c.get("versao").asLong()), 409))) {
            assertThat(erro.get("codigo").asString()).isEqualTo("AJUSTE_INDISPONIVEL");
            assertThat(erro.get("message").asString()).isEqualTo(AjusteDeCobrancaService.DESCONTO_NO_CONTRATO);
        }
    }

    // ---- saída e reajuste ----

    @Test
    void vencidaComADataEmpurradaNaoECanceladaAoInativar() throws Exception {
        JsonNode admin = api.novoTreinador();
        JsonNode vencida = avulsa(admin, 10_000, hoje.minusDays(5));
        String aluno = vencida.get("alunoId").asString();
        api.post("/financeiro/cobrancas-avulsas", admin, Map.of("pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(aluno), "descricao", "A vencer", "valorCentavos", 5_000,
                "primeiroVencimento", hoje.plusDays(10).toString(), "parcelas", 1), 201);
        api.post("/cobrancas/" + id(vencida) + "/vencimento", admin, vencimento(hoje.plusDays(10), null, vencida.get("versao").asLong()), 200);

        api.patch("/alunos/" + aluno + "/situacao", admin, Map.of("ativo", false), 200);

        assertThat(jdbc.queryForList("select valor_centavos || ':' || situacao from cobranca_aluno where aluno_id = ?::uuid",
                String.class, aluno)).containsExactlyInAnyOrder("10000:ABERTA", "5000:CANCELADA");
    }

    @Test
    void reajustarDaContratacaoNaoDesfazODescontoEDeixaAVencidaEmpurrada() throws Exception {
        JsonNode admin = api.novoTreinador();
        JsonNode plano = api.post("/financeiro/planos", admin,
                Map.of("nome", "Plano " + UUID.randomUUID(), "valorCentavos", 20_000, "periodicidade", "MENSAL"), 200);
        JsonNode comDesconto = mensalidade(admin, plano);
        JsonNode descontada = api.post("/cobrancas/" + id(comDesconto) + "/desconto", admin,
                desconto(null, 10, null, comDesconto.get("versao").asLong()), 200);
        assertThat(descontada.get("valorOriginalCentavos").asLong()).isEqualTo(20_000);
        JsonNode empurrada = mensalidade(admin, plano);
        jdbc.update("update cobranca_aluno set vencimento = ? where id = ?::uuid", Date.valueOf(hoje.minusDays(5)), id(empurrada));
        JsonNode depoisDoBanco = atual(admin, empurrada);
        api.post("/cobrancas/" + id(empurrada) + "/vencimento", admin,
                vencimento(hoje.plusDays(5), null, depoisDoBanco.get("versao").asLong()), 200);

        JsonNode simples = mensalidade(admin, plano);
        for (JsonNode c : List.of(descontada, empurrada, simples)) {
            JsonNode contratacao = api.get("/alunos/" + c.get("alunoId").asString() + "/contratacoes", admin, 200).get(0);
            api.put("/contratacoes/" + contratacao.get("id").asString(), admin, Map.of("valorCentavos", 25_000,
                    "motivoValor", "Reajuste fictício", "diaVencimento", contratacao.get("diaVencimento").asInt(),
                    "versao", contratacao.get("versao").asLong()), 200);
        }

        JsonNode reajustada = atual(admin, descontada);
        assertThat(reajustada.get("valorCentavos").asLong()).as("o desconto do treinador fica").isEqualTo(18_000);
        assertThat(reajustada.get("valorOriginalCentavos").asLong()).isEqualTo(20_000);
        assertThat(reajustada.get("vencimentoOriginal").isNull()).isTrue();
        assertThat(atual(admin, simples).get("valorCentavos").asLong()).as("sem desconto, o valor novo vale").isEqualTo(25_000);
        JsonNode intacta = atual(admin, empurrada);
        assertThat(intacta.get("valorCentavos").asLong()).as("vencida pelo original: o reajuste não a toca").isEqualTo(20_000);
        assertThat(intacta.get("vencimento").asString()).isEqualTo(hoje.plusDays(5).toString());
        assertThat(intacta.get("vencimentoOriginal").asString()).isEqualTo(hoje.minusDays(5).toString());
    }

    /** Aluno novo com plano mensal contratado hoje; devolve a primeira mensalidade (vence hoje). */
    private JsonNode mensalidade(JsonNode admin, JsonNode plano) throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Reajuste " + UUID.randomUUID());
        api.post("/alunos/" + aluno + "/contratacoes", admin, Map.of("planoComercialId", plano.get("id").asString(),
                "inicio", hoje.toString(), "diaVencimento", hoje.getDayOfMonth()), 200);
        return api.get("/alunos/" + aluno + "/cobrancas", admin, 200).get(0);
    }

    @Test
    void semFinanceiroAlterarDa403EOutraConsultoriaDa404() throws Exception {
        JsonNode admin = api.novoTreinador();
        JsonNode c = avulsa(admin, 10_000, hoje.plusDays(5));
        long versao = c.get("versao").asLong();
        JsonNode leitor = membro(admin, Set.of("FINANCEIRO_LER", "ALUNO_LER"));
        JsonNode outro = api.novoTreinador();

        for (var caso : List.of(Map.entry(leitor, 403), Map.entry(outro, 404))) {
            JsonNode quem = caso.getKey();
            int esperado = caso.getValue();
            api.post("/cobrancas/" + id(c) + "/vencimento", quem, vencimento(hoje.plusDays(9), null, versao), esperado);
            api.post("/cobrancas/" + id(c) + "/desconto/previa", quem, Map.of("valorCentavos", 100), esperado);
            api.post("/cobrancas/" + id(c) + "/desconto", quem, desconto(100L, null, null, versao), esperado);
        }
        JsonNode depois = atual(admin, c);
        assertThat(depois.get("versao").asLong()).isEqualTo(versao);
        assertThat(depois.get("valorCentavos").asLong()).isEqualTo(10_000);
    }
}
