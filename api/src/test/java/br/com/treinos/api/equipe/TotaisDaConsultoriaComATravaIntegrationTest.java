package br.com.treinos.api.equipe;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.conta.FonteDaConta;
import br.com.treinos.api.conta.MinhaContaDto;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;

/**
 * Quem só vê os próprios alunos não recebe nenhum total da consultoria inteira, e o limite de alunos do plano continua
 * valendo sobre todos. A consultoria tem 3 alunos (1 do travado), então o total dela nunca se confunde com o dele. Dados
 * fictícios.
 */
@AutoConfigureMockMvc
// Asaas "ligado" sem chamada nenhuma (chaves fictícias): sem isso o GET do Overtraining Pay responde 503.
@TestPropertySource(properties = {"treinos.plano.aplicar=true", "treinos.pagamentos.asaas.habilitado=true",
        "treinos.pagamentos.asaas.url-base=http://localhost:1", "treinos.pagamentos.asaas.api-key-matriz=chave-ficticia",
        "treinos.pagamentos.asaas.url-publica=https://api.teste.local", "treinos.pagamentos.asaas.wallet-matriz=wal_matriz",
        "treinos.pagamentos.asaas.wallet-socio=wal_socio", "treinos.pagamentos.asaas.percentual-socio-bps=3500",
        "treinos.pagamentos.asaas.conciliacao-ativa=false"})
class TotaisDaConsultoriaComATravaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private ContaLocalRepositorio contas;
    @MockitoSpyBean private FonteDaConta fonte;

    private ApiDeTeste api;
    private JsonNode admin;
    private JsonNode travado;
    private UUID meu;
    private UUID outro;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        UUID consultoria = banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, id(admin));
        String perfil = api.post("/perfis", admin, Map.of("nome", "Travado", "soAlunosProprios", true, "permissoes",
                List.of("CONTA_LER", "ALUNO_LER", "ALUNO_ALTERAR", "ALUNO_SENSIVEL_LER", "ATUALIZACAO_LER", "FINANCEIRO_LER",
                        "FINANCEIRO_ALTERAR", "INSCRICAO_LER", "QUESTIONARIO_LER", "CONTRATO_LER", "TREINO_LER",
                        "COMUNIDADE_MODERAR", "INSCRICAO_ALTERAR", "EQUIPE_LER", "MARCA_ALTERAR", "AGENTE_USAR",
                        "REGRA_ATENCAO_ALTERAR", "QUESTIONARIO_ALTERAR", "CONTRATO_ALTERAR")), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro Fictício", "email", ApiDeTeste.emailUnico("travado"), "perfilId", perfil), 200);
        travado = api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
        meu = aluno(travado);
        outro = aluno(admin);
        aluno(admin);
        // Limite de 3 alunos ativos, já atingido pela consultoria (o travado tem só 1).
        contas.gravarDireitos(new DireitosLocais(consultoria, UUID.randomUUID(), 1, "ATIVA", true, null, null, "PAGO", "Pago",
                Map.of("alunos_ativos", 3L), List.of("MOBILIDADE", "PDF", "EQUIPE"), Instant.now()));
    }

    private UUID aluno(JsonNode responsavel) throws Exception {
        return UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno Fictício", "email", ApiDeTeste.emailUnico("aluno"),
                "responsavelId", id(responsavel)), 200).path("id").asString());
    }

    private static String id(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    @Test
    void contaNaoTrazTotalEOLimiteSegueSobreAConsultoriaInteira() throws Exception {
        JsonNode resumo = api.get("/minha-conta/resumo", travado, 200);
        for (String total : List.of("alunos", "equipe", "treinos", "dietas")) assertThat(resumo.path(total).isNull()).as(total).isTrue();
        JsonNode doAdmin = api.get("/minha-conta/resumo", admin, 200);
        assertThat(doAdmin.path("alunos").asInt()).isEqualTo(3);
        assertThat(doAdmin.path("equipe").asInt()).isEqualTo(2);

        // Sem item: "usado", "disponivel" e "estado" são derivados do total.
        assertThat(api.get("/minha-conta/consumo", travado, 200).path("itens")).isEmpty();
        assertThat(api.get("/minha-conta/consumo", admin, 200).path("itens")).hasSize(2);

        assertThat(api.post("/alunos", travado, Map.of("nome", "Quarto Fictício"), 409).path("codigo").asString())
                .isEqualTo("LIMITE_DO_PLANO");

        doReturn(Optional.of(new MinhaContaDto(null, null, List.of(), "ASAAS",
                new MinhaContaDto.PoliticaSplitResumo("ABATER_MENSALIDADE", 1000, 9900L, 4200L, 5700L, null))))
                .when(fonte).minhaConta(any());
        assertThat(api.get("/minha-conta", travado, 200).path("politicaSplit").isNull()).isTrue();
        assertThat(api.get("/minha-conta", admin, 200).at("/politicaSplit/abatidoMesCentavos").asLong()).isEqualTo(4200);
    }

    @Test
    void contagensDaConsultoriaSaemRecortadasOuVazias() throws Exception {
        String tag = api.post("/tags-de-alunos", admin, Map.of("nome", "Fictícia", "cor", "#1D4ED8"), 200).path("id").asString();
        for (UUID aluno : List.of(meu, outro)) api.put("/alunos/" + aluno + "/tags", admin, Map.of("tagIds", List.of(tag)), 200);
        JsonNode daTag = api.get("/tags-de-alunos", travado, 200).get(0);
        assertThat(daTag.path("totalAlunos").asInt()).isEqualTo(1);
        assertThat(api.put("/tags-de-alunos/" + tag, travado,
                Map.of("nome", "Fictícia Dois", "cor", "#1D4ED8", "versao", daTag.path("versao").asLong()), 200)
                .path("totalAlunos").asInt()).isEqualTo(1);
        assertThat(api.get("/tags-de-alunos", admin, 200).get(0).path("totalAlunos").asInt()).isEqualTo(2);

        JsonNode questionarios = api.get("/questionarios", travado, 200);
        assertThat(questionarios).isNotEmpty();
        questionarios.forEach(q -> assertThat(q.path("uso").isNull()).isTrue());
        assertThat(api.get("/questionarios/" + questionarios.get(0).path("id").asString(), travado, 200).path("uso").isNull()).isTrue();
        assertThat(api.get("/questionarios", admin, 200).get(0).path("uso").isObject()).isTrue();

        assertThat(api.post("/questionarios", travado, Map.of("nome", "Questionário fictício", "origem", "VAZIO"), 200)
                .path("uso").isNull()).isTrue();

        api.post("/contratos/modelos", admin, Map.of("nome", "Modelo fictício", "texto", "<p>Texto fictício</p>"), 201);
        assertThat(api.post("/contratos/modelos", travado, Map.of("nome", "Outro modelo fictício", "texto", "<p>Texto fictício</p>"), 201)
                .path("usadoEm").isNull()).isTrue();
        assertThat(api.get("/contratos/modelos", travado, 200).get(0).path("usadoEm").isNull()).isTrue();
        assertThat(api.get("/contratos/modelos", admin, 200).get(0).path("usadoEm").isNumber()).isTrue();

        long versao = api.get("/regras-de-atencao", admin, 200).path("versao").asLong();
        api.put("/regras-de-atencao", admin, Map.of("versao", versao, "regras",
                List.of(Map.of("tipo", "PAGAMENTO_ATRASADO", "limite", 3, "ativa", true))), 200);
        assertThat(api.get("/regras-de-atencao", travado, 200).at("/regras/0/alunosComExcecao").isNull()).isTrue();
        assertThat(api.get("/regras-de-atencao", admin, 200).at("/regras/0/alunosComExcecao").isNumber()).isTrue();
        assertThat(api.put("/regras-de-atencao", travado, Map.of("versao",
                api.get("/regras-de-atencao", travado, 200).path("versao").asLong(), "regras",
                List.of(Map.of("tipo", "PAGAMENTO_ATRASADO", "limite", 4, "ativa", true))), 200)
                .at("/regras/0/alunosComExcecao").isNull()).isTrue();

        String pod = api.post("/comunidade/pods", admin, Map.of("nome", "Grupo fictício"), 200).path("id").asString();
        api.put("/alunos/" + outro + "/pod", admin, Map.of("podId", pod), 204);
        assertThat(api.get("/comunidade/pods", travado, 200).get(0).path("membros").isNull()).isTrue();
        assertThat(api.get("/comunidade/pods", admin, 200).get(0).path("membros").asInt()).isEqualTo(1);
        assertThat(api.put("/comunidade/pods/" + pod, travado, Map.of("nome", "Grupo fictício dois"), 200)
                .path("membros").isNull()).isTrue();
        assertThat(api.post("/comunidade/pods", travado, Map.of("nome", "Outro grupo fictício"), 200)
                .path("membros").isNull()).isTrue();
    }

    @Test
    void sugestaoDoOverNaoContaOsAlunosDaConsultoria() throws Exception {
        UUID sugestao = UUID.randomUUID();
        banco.update("insert into agente_sugestao (id, consultoria_id, chave, secao, texto, motivo, origem, situacao, criada_em)"
                        + " select ?, consultoria_id, 'ficticia', 'VOLUME', 'Combinado fictício', 'Visto em 140 de 180 alunos.',"
                        + " 'PLANOS', 'ACEITA', now() from usuario where id = ?::uuid", sugestao, id(admin));
        String rota = "/agente/sugestoes/" + sugestao + "/aceitar";
        assertThat(api.post(rota, travado, null, 200).path("motivo").asString()).isEqualTo("Percebido no uso da consultoria.");
        assertThat(api.post(rota, admin, null, 200).path("motivo").asString()).isEqualTo("Visto em 140 de 180 alunos.");
    }

    /** A fila de interessados é compartilhada; retornos, valor das propostas e entradas da oferta, não. */
    @Test
    void interessadosDaoSoOsRetornosDeQuemPedeSemSomaNemEntradas() throws Exception {
        Map<String, Object> abrir = new HashMap<>();
        abrir.put("aberta", true);
        JsonNode config = api.get("/inscricoes/configuracao", admin, 200);
        abrir.put("versao", config.path("versao").isNull() ? null : config.path("versao").asLong());
        String codigo = api.put("/inscricoes/configuracao", admin, abrir, 200).path("codigo").asString();
        String rotaDaOferta = "/questionarios/" + api.get("/publico/inscricoes/" + codigo, null, 200).path("questionarioId").asString()
                + "/link/oferta";
        Map<String, Object> oferta = new HashMap<>(Map.of("ativa", true, "atualizarModelo", false, "publicarModelo", false));
        api.put(rotaDaOferta, admin, oferta, 200);
        for (String whatsapp : List.of("11900000001", "11900000002")) {
            api.post("/publico/inscricoes/" + codigo, null,
                    Map.of("nome", "Interessada Fictícia", "whatsapp", whatsapp, "ofertaVersao", 1), 202);
        }

        assertThat(api.get(rotaDaOferta, travado, 200).path("entradas").isNull()).isTrue();
        assertThat(api.get(rotaDaOferta, admin, 200).path("entradas").asInt()).isEqualTo(2);
        oferta.put("versao", 1);
        oferta.put("limiteEntradas", 1);
        assertThat(api.put(rotaDaOferta, travado, oferta, 422).at("/fieldErrors/0/message").asString())
                .isEqualTo("Use um número maior que as inscrições que já entraram ou deixe sem limite.");
        assertThat(api.put(rotaDaOferta, admin, oferta, 422).at("/fieldErrors/0/message").asString()).contains("(2)");

        String inscricao = api.get("/inscricoes?situacao=TODAS", admin, 200).at("/itens/0/id").asString();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        api.post("/inscricoes/" + inscricao + "/retornos", admin,
                Map.of("descricao", "Retorno fictício", "data", hoje.minusDays(1).toString(), "responsavelId", id(admin)), 200);

        JsonNode contagens = api.get("/inscricoes/contagens", travado, 200);
        assertThat(contagens.path("todas").asInt()).isEqualTo(2);
        assertThat(contagens.path("retornosAtrasados").asInt()).isZero();
        assertThat(contagens.path("valorPropostasPorSituacao").isNull()).isTrue();
        assertThat(api.get("/inscricoes/retornos", travado, 200)).isEmpty();
        assertThat(api.get("/inscricoes/para-fazer", travado, 200).path("total").asInt()).isZero();
        JsonNode doAdmin = api.get("/inscricoes/contagens", admin, 200);
        assertThat(doAdmin.path("retornosAtrasados").asInt()).isEqualTo(1);
        assertThat(doAdmin.path("valorPropostasPorSituacao").isObject()).isTrue();
        assertThat(api.get("/inscricoes/retornos", admin, 200)).hasSize(1);
        assertThat(api.get("/inscricoes/para-fazer", admin, 200).at("/itens/0/motivo").asString()).isEqualTo("RETORNO_ATRASADO");

        // Parada há tempo com o retorno vencido de um colega: não vira "parada sem retorno" para quem tem a trava.
        banco.update("update inscricao set situacao = 'EM_CONTATO', ultima_atividade_em = now() - interval '60 days' where id = ?::uuid",
                inscricao);
        assertThat(api.get("/inscricoes/para-fazer", travado, 200).path("total").asInt()).isZero();

        api.post("/inscricoes/" + inscricao + "/retornos", travado,
                Map.of("descricao", "Retorno meu", "data", hoje.toString(), "responsavelId", id(travado)), 200);
        assertThat(api.get("/inscricoes/contagens", travado, 200).path("retornosHoje").asInt()).isEqualTo(1);
        assertThat(api.get("/inscricoes/retornos", travado, 200)).hasSize(1);
        assertThat(api.get("/inscricoes/para-fazer", travado, 200).at("/itens/0/motivo").asString()).isEqualTo("RETORNO_HOJE");
    }

    @Test
    void perfisEContasDeRecebimentoNaoTrazemTotal() throws Exception {
        api.get("/perfis", travado, 200).forEach(p -> assertThat(p.path("usuarios").isNull()).isTrue());
        assertThat(api.get("/perfis", admin, 200).get(0).path("usuarios").isNumber()).isTrue();

        assertThat(api.get("/financeiro/overtraining-pay", travado, 200).path("cobrancasLiquidadas").isNull()).isTrue();
        assertThat(api.get("/financeiro/overtraining-pay", admin, 200).path("cobrancasLiquidadas").isNumber()).isTrue();
        assertThat(api.get("/financeiro/recebimento-online", travado, 200).path("linksDeInteressadosAbertos").isNull()).isTrue();
        assertThat(api.get("/financeiro/recebimento-online", admin, 200).path("linksDeInteressadosAbertos").isNumber()).isTrue();

        // Com a subconta gravada, a renda informada também não sai. Valores fictícios.
        UUID subconta = UUID.randomUUID();
        banco.update("insert into subconta_asaas (id, consultoria_id, token_caminho, token_webhook_cifrado, tipo_pessoa,"
                        + " documento_cifrado, documento_mascarado, nome_titular, email_financeiro, renda_mensal_centavos,"
                        + " banco_codigo, banco_nome, agencia_mascarada, conta_mascarada, tipo_conta)"
                        + " select ?, consultoria_id, ?, 'ficticio', 'PJ', 'ficticio', '**', 'Titular Fictício',"
                        + " 'titular@teste.local', 1500000, '', '', '', '', 'CORRENTE' from usuario where id = ?::uuid",
                subconta, UUID.randomUUID().toString(), id(admin));
        assertThat(api.get("/financeiro/overtraining-pay", travado, 200).path("rendaMensalCentavos").isNull()).isTrue();
        assertThat(api.get("/financeiro/overtraining-pay", admin, 200).path("rendaMensalCentavos").asLong()).isEqualTo(1500000);
        // o banco é o mesmo das outras classes: linha com cifra fictícia impede o contexto seguinte de subir
        banco.update("delete from subconta_asaas where id = ?", subconta);
    }

    @Test
    void caixaEIndicadoresDaConsultoriaRespondem403() throws Exception {
        for (String rota : List.of("/financeiro/lancamentos", "/financeiro/lancamentos/categorias", "/financeiro/contas",
                "/financeiro/categorias", "/financeiro/categorias/uso", "/financeiro/transferencias", "/financeiro/extrato",
                "/financeiro/a-pagar", "/financeiro/resultado", "/inscricoes/indicadores")) {
            assertThat(api.get(rota, travado, 403).path("codigo").asString()).as(rota).isEqualTo("PERMISSAO_NEGADA");
            api.get(rota, admin, 200);
        }
        // Os CSVs do resultado e do extrato: o admin recebe arquivo, não JSON (cobertos no ResultadoIntegrationTest).
        for (String rota : List.of("/financeiro/exportacao/resultado",
                "/financeiro/exportacao/extrato?de=2026-01-01&ate=2026-01-31")) {
            assertThat(api.get(rota, travado, 403).path("codigo").asString()).as(rota).isEqualTo("PERMISSAO_NEGADA");
        }
        api.post("/financeiro/lancamentos", travado, Map.of("data", LocalDate.now(Fuso.BRASILIA).toString(),
                "descricao", "Lançamento fictício", "valorCentavos", 100, "tipo", "ENTRADA"), 403);
    }
}
