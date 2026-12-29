package br.com.treinos.api.integracao;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.termos.Termos;
import br.com.treinos.api.web.Fuso;
import com.sun.net.httpserver.HttpServer;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;

/**
 * Teste grátis de 7 dias no cadastro de treinador (contrato 6.8 da Central): o cadastro grava, na mesma transação, os direitos
 * locais v0 e o pedido {@code TESTE_REGISTRAR}; o entregador o envia com a {@code Idempotency-Key} = id da consultoria, repete em
 * 5xx e 401, adota o {@code contratacaoId} da resposta, trata {@code testeJaUsado}, {@code SLUG_EM_USO} (sufixos -2 a -5) e os 4xx
 * terminais (alerta, nunca silêncio), e o limite de 10 alunos vale pelo mecanismo de direitos de sempre. Central de mentira que
 * confere o HMAC. Só dados fictícios; nada de e-mail ou nome nas asserções de log.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "treinos.integracao.ativa=true",
        "treinos.integracao.chaves-entrada=entrada-t:" + TesteGratisNoCadastroIntegrationTest.SEGREDO_ENTRADA,
        "treinos.integracao.chave-saida-id=saida-t",
        "treinos.integracao.chave-saida-segredo=" + TesteGratisNoCadastroIntegrationTest.SEGREDO_SAIDA,
        "treinos.integracao.produto=TREINOS",
        "treinos.plano.aplicar=true"
})
class TesteGratisNoCadastroIntegrationTest extends AbstractIntegrationTest {

    static final String SEGREDO_ENTRADA = "VFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRU";
    static final String SEGREDO_SAIDA = "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";
    private static final byte[] BYTES_SAIDA = Base64.getDecoder().decode(SEGREDO_SAIDA);
    private static final String CAMINHO = "/integracao/v1/produtos/TREINOS/testes";

    /** Central de mentira: guarda cada pedido (com a assinatura conferida) e responde o que o teste armou. */
    static final class CentralFalsa {
        record Pedido(String caminho, String corpo, String idempotencia, String nonce, boolean assinaturaValida) { }

        record Resposta(int status, String corpo) { }

        final HttpServer servidor;
        final List<Pedido> pedidos = new CopyOnWriteArrayList<>();
        final Map<String, UUID> contratacoes = new ConcurrentHashMap<>();
        final AtomicReference<Function<Pedido, Resposta>> regra = new AtomicReference<>();

        CentralFalsa() {
            try {
                servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            } catch (IOException e) {
                throw new IllegalStateException(e);
            }
            servidor.createContext("/", troca -> {
                byte[] corpoReq = troca.getRequestBody().readAllBytes();
                String caminho = troca.getRequestURI().getRawPath();
                var h = troca.getRequestHeaders();
                String esperada = HmacAssinatura.assinar(BYTES_SAIDA, troca.getRequestMethod(), caminho,
                        h.getFirst(IntegracaoFiltro.TIMESTAMP), h.getFirst(IntegracaoFiltro.NONCE), corpoReq);
                boolean valida = "saida-t".equals(h.getFirst(IntegracaoFiltro.CHAVE)) && esperada.equals(h.getFirst(IntegracaoFiltro.ASSINATURA));
                var pedido = new Pedido(caminho, new String(corpoReq, StandardCharsets.UTF_8), h.getFirst("Idempotency-Key"),
                        h.getFirst(IntegracaoFiltro.NONCE), valida);
                pedidos.add(pedido);
                Resposta resposta = !valida ? new Resposta(401, "{}") : regra.get().apply(pedido);
                byte[] bytes = resposta.corpo().getBytes(StandardCharsets.UTF_8);
                troca.getResponseHeaders().add("Content-Type", "application/json");
                troca.sendResponseHeaders(resposta.status(), bytes.length);
                troca.getResponseBody().write(bytes);
                troca.close();
            });
            servidor.start();
        }

        String url() {
            return "http://127.0.0.1:" + servidor.getAddress().getPort();
        }

        /** O que a Central faz de verdade: 201 com o teste concedido (a repetição devolve o mesmo id). */
        Resposta concede(Pedido pedido) {
            UUID id = contratacoes.computeIfAbsent(pedido.idempotencia(), k -> UUID.randomUUID());
            return new Resposta(201, "{\"contratacaoId\":\"" + id + "\",\"versaoDireitos\":1,\"vigenteAte\":\""
                    + LocalDate.now(Fuso.BRASILIA).plusDays(6) + "\",\"testeJaUsado\":false}");
        }

        List<Pedido> de(UUID consultoria) {
            return pedidos.stream().filter(p -> consultoria.toString().equals(p.idempotencia())).toList();
        }
    }

    static final CentralFalsa CENTRAL = new CentralFalsa();

    @DynamicPropertySource
    static void propriedadesDaCentral(DynamicPropertyRegistry registry) {
        registry.add("treinos.integracao.central-url", CENTRAL::url);
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ContaLocalRepositorio contas;
    @Autowired private IntegracaoRepositorio saidas;
    @Autowired private EntregadorDeTesteGratis entregador;
    @Autowired private AcessoPorDireitos acesso;
    @Autowired private MeterRegistry medidor;
    @Autowired private LimpezaDaSaidaDaCentral limpeza;
    @Autowired private RelatorioDeErros relatorio;
    @MockitoSpyBean private TesteGratisNoCadastro registro;

    private ApiDeTeste api;

    @BeforeEach
    void preparar() {
        api = new ApiDeTeste(mvc, json);
        CENTRAL.regra.set(CENTRAL::concede);
        // Pedidos pendentes de outros testes (e das outras classes, que dividem o banco) não entram na fila deste.
        jdbc.update("update central_saida set situacao = 'ENTREGUE', corpo = null, reservado_ate = null where situacao = 'PENDENTE'");
    }

    private record Conta(JsonNode login, UUID consultoria, String email) { }

    private Conta cadastrar() throws Exception {
        String email = ApiDeTeste.emailUnico("teste-gratis");
        JsonNode login = api.cadastrarTreinador(email);
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        return new Conta(login, consultoria, email);
    }

    private Map<String, Object> saida(UUID consultoria) {
        return jdbc.queryForMap("select situacao, corpo, tentativas, slug_n, ultimo_codigo, proxima_em from central_saida "
                + "where consultoria_id = ? and tipo = 'TESTE_REGISTRAR'", consultoria);
    }

    private DireitosLocais direitos(UUID consultoria) {
        return contas.direitos(consultoria).orElseThrow();
    }

    private void vencerEspera(UUID consultoria) {
        jdbc.update("update central_saida set proxima_em = now() where consultoria_id = ?", consultoria);
    }

    private double alertas(String codigo) {
        var contador = medidor.find("treinos.alerta.operacao").tag("tipo", "TESTE_REGISTRAR").tag("codigo", codigo).counter();
        return contador == null ? 0 : contador.count();
    }

    @Test
    void cadastroGravaOsDireitosV0EOPedidoDoContrato() throws Exception {
        Conta conta = cadastrar();

        DireitosLocais d = direitos(conta.consultoria());
        assertThat(d.contratacaoId()).isNull();
        assertThat(d.versao()).isZero();
        assertThat(d.situacao()).isEqualTo("TRIAL");
        assertThat(d.planoCodigo()).isEqualTo("TESTE");
        assertThat(d.acessoLiberado()).isTrue();
        assertThat(d.vigenteAte()).isEqualTo(LocalDate.now(Fuso.BRASILIA).plusDays(6));
        assertThat(d.limites()).containsEntry("alunos_ativos", 10L);
        assertThat(d.funcionalidades()).containsExactlyInAnyOrder("MOBILIDADE", "PDF", "EQUIPE");
        // O teste local vale: nada o corta antes do dia 8.
        assertThat(acesso.decidir(conta.consultoria()).liberado()).isTrue();

        var saida = saida(conta.consultoria());
        assertThat(saida.get("situacao")).isEqualTo("PENDENTE");
        JsonNode pedido = json.readTree((String) saida.get("corpo"));
        // O corpo do 6.8 estendido e nada além dele: sem complemento (opcional e vazio no pedido).
        assertThat(pedido.propertyNames()).containsExactlyInAnyOrder("idExterno", "adminNome", "adminEmail", "nomeInstancia",
                "slugInstancia", "cadastradoEm", "termosVersao", "termosAceitosEm", "whatsapp", "tipoPessoa", "documento",
                "nomeCobranca", "cep", "logradouro", "numero", "bairro", "cidade", "uf");
        assertThat(pedido.path("whatsapp").asString()).isEqualTo("(45) 99999-8888");
        assertThat(pedido.path("tipoPessoa").asString()).isEqualTo("PF");
        // CPF só com os dígitos, como a Central recebe.
        assertThat(pedido.path("documento").asString()).matches("\\d{11}");
        // O nome de cobrança do pedido (o helper usa o "Seu nome").
        assertThat(pedido.path("nomeCobranca").asString()).isEqualTo("Treinador Teste");
        assertThat(pedido.path("cep").asString()).isEqualTo("85800-000");
        assertThat(pedido.path("logradouro").asString()).isEqualTo("Rua Fictícia");
        assertThat(pedido.path("numero").asString()).isEqualTo("100");
        assertThat(pedido.path("bairro").asString()).isEqualTo("Centro");
        assertThat(pedido.path("cidade").asString()).isEqualTo("Cascavel");
        assertThat(pedido.path("uf").asString()).isEqualTo("PR");
        // Os dados de cobrança saíram com o pedido confirmado: só ficam no corpo congelado da saída.
        assertThat(jdbc.queryForObject("select count(*) from cadastro_pendente where lower(email) = ?", Integer.class, conta.email()))
                .isZero();
        assertThat(pedido.path("idExterno").asString()).isEqualTo(conta.consultoria().toString());
        assertThat(pedido.path("adminEmail").asString()).isEqualTo(conta.email());
        assertThat(pedido.path("adminNome").asString()).isEqualTo("Treinador Teste");
        var consultoria = jdbc.queryForMap("select nome, slug from consultoria where id = ?", conta.consultoria());
        assertThat(pedido.path("nomeInstancia").asString()).isEqualTo(consultoria.get("nome"));
        assertThat(pedido.path("slugInstancia").asString()).isEqualTo(consultoria.get("slug"));
        assertThat(Instant.parse(pedido.path("cadastradoEm").asString())).isBeforeOrEqualTo(Instant.now());
        assertThat(pedido.path("termosVersao").asString()).isEqualTo(br.com.treinos.api.termos.Termos.VERSAO);
        assertThat(Instant.parse(pedido.path("termosAceitosEm").asString()))
                .isEqualTo(Instant.parse(pedido.path("cadastradoEm").asString()))
                .isEqualTo(jdbc.queryForObject("select aceito_em from aceite_termo where consultoria_id = ?",
                        java.sql.Timestamp.class, conta.consultoria()).toInstant());
        // Nada foi à Central ainda: quem envia é o entregador.
        assertThat(CENTRAL.de(conta.consultoria())).isEmpty();
    }

    @Test
    void semOPedidoNaMesmaTransacaoOCadastroNaoCria() throws Exception {
        String email = ApiDeTeste.emailUnico("atomico");
        int antes = ApiDeTeste.mensagensDeCadastro(email).size();
        mvc.perform(MockMvcRequestBuilders.post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(ApiDeTeste.pedidoDeCadastro("Consultoria " + email, "Treinador Teste", email))))
                .andReturn();
        EnviadorDeEmail.Mensagem mensagem = ApiDeTeste.aguardarMensagemDeCadastro(email, antes);
        // O campo é o proxy transacional (registrar é MANDATORY): chamá-lo sem transação, para armar o stub, estoura e deixa o Mockito
        // com um stub pela metade que vaza para o teste seguinte da mesma JVM. O stub vai no alvo, o spy de verdade.
        TesteGratisNoCadastro alvo = AopTestUtils.getUltimateTargetObject(registro);
        doThrow(new IllegalStateException("falha de teste")).when(alvo).registrar(any(), any(), any(), any(), any());
        try {
            int status;
            try {
                status = mvc.perform(MockMvcRequestBuilders.post("/auth/cadastro-treinador/confirmar")
                        .header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("codigo", ApiDeTeste.codigoDoCadastro(mensagem), "senha", ApiDeTeste.SENHA, "aceitouTermos", true, "versaoTermos", Termos.VERSAO))))
                        .andReturn().getResponse().getStatus();
            } catch (jakarta.servlet.ServletException e) {
                status = 500;
            }
            assertThat(status).isGreaterThanOrEqualTo(500);
        } finally {
            reset(alvo);
        }
        // Nem usuário, nem consultoria: a conta e o pedido à Central nascem juntos ou não nascem.
        assertThat(jdbc.queryForObject("select count(*) from usuario where lower(email) = ?", Integer.class, email)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from consultoria where nome = ?", Integer.class, "Consultoria " + email)).isZero();
    }

    @Test
    void resposta201AdotaOContratacaoIdENaoRepete() throws Exception {
        Conta conta = cadastrar();

        entregador.entregar();

        var pedidos = CENTRAL.de(conta.consultoria());
        assertThat(pedidos).hasSize(1);
        assertThat(pedidos.get(0).caminho()).isEqualTo(CAMINHO);
        assertThat(pedidos.get(0).assinaturaValida()).isTrue();
        assertThat(pedidos.get(0).idempotencia()).isEqualTo(conta.consultoria().toString());
        assertThat(json.readTree(pedidos.get(0).corpo()).path("idExterno").asString()).isEqualTo(conta.consultoria().toString());
        DireitosLocais d = direitos(conta.consultoria());
        assertThat(d.contratacaoId()).isEqualTo(CENTRAL.contratacoes.get(conta.consultoria().toString()));
        assertThat(d.versao()).isZero();
        assertThat(d.vigenteAte()).isEqualTo(LocalDate.now(Fuso.BRASILIA).plusDays(6));
        var saida = saida(conta.consultoria());
        assertThat(saida.get("situacao")).isEqualTo("ENTREGUE");
        // O corpo, que leva nome e e-mail, não fica depois de entregue.
        assertThat(saida.get("corpo")).isNull();

        entregador.entregar();
        assertThat(CENTRAL.de(conta.consultoria())).hasSize(1);
    }

    @Test
    void falhaDeServidorEDe401RepetemComAMesmaChaveENonceNovoDepoisAdotam() throws Exception {
        Conta conta = cadastrar();
        var respostas = new java.util.ArrayDeque<CentralFalsa.Resposta>(List.of(new CentralFalsa.Resposta(503, "{}"),
                new CentralFalsa.Resposta(401, "{}")));
        CENTRAL.regra.set(p -> {
            var arma = respostas.poll();
            return arma != null ? arma : CENTRAL.concede(p);
        });

        entregador.entregar();
        var saida = saida(conta.consultoria());
        assertThat(saida.get("situacao")).isEqualTo("PENDENTE");
        assertThat(saida.get("tentativas")).isEqualTo(1);
        assertThat(saida.get("ultimo_codigo")).isEqualTo("HTTP_503");
        assertThat(direitos(conta.consultoria()).contratacaoId()).isNull();
        // Com a espera, não tenta de novo.
        entregador.entregar();
        assertThat(CENTRAL.de(conta.consultoria())).hasSize(1);

        vencerEspera(conta.consultoria());
        entregador.entregar();
        assertThat(saida(conta.consultoria()).get("ultimo_codigo")).isEqualTo("HTTP_401");
        vencerEspera(conta.consultoria());
        entregador.entregar();

        var pedidos = CENTRAL.de(conta.consultoria());
        assertThat(pedidos).hasSize(3);
        assertThat(pedidos.stream().map(CentralFalsa.Pedido::corpo).distinct()).hasSize(1);
        assertThat(pedidos.stream().map(CentralFalsa.Pedido::nonce).distinct()).hasSize(3);
        assertThat(pedidos.stream().map(CentralFalsa.Pedido::idempotencia).distinct()).containsExactly(conta.consultoria().toString());
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("ENTREGUE");
        assertThat(direitos(conta.consultoria()).contratacaoId()).isNotNull();
    }

    @Test
    void respostaSemContratacaoNaoAdotaNadaERepete() throws Exception {
        Conta conta = cadastrar();
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(201, "{\"versaoDireitos\":1}"));

        entregador.entregar();

        assertThat(direitos(conta.consultoria()).contratacaoId()).isNull();
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("PENDENTE");
        assertThat(saida(conta.consultoria()).get("ultimo_codigo")).isEqualTo("RESPOSTA_INVALIDA");
    }

    @Test
    void repeticaoDeUmCreatedPerdidoRecebe200ComOMesmoId() throws Exception {
        Conta conta = cadastrar();
        // A Central criou e o app não viu o 201 (rede): a repetição volta 200 com o mesmo resultado.
        var chamadas = new java.util.concurrent.atomic.AtomicInteger();
        CENTRAL.regra.set(p -> {
            var r = CENTRAL.concede(p);
            return chamadas.getAndIncrement() == 0 ? new CentralFalsa.Resposta(504, "{}") : new CentralFalsa.Resposta(200, r.corpo());
        });

        entregador.entregar();
        vencerEspera(conta.consultoria());
        entregador.entregar();

        assertThat(direitos(conta.consultoria()).contratacaoId()).isEqualTo(CENTRAL.contratacoes.get(conta.consultoria().toString()));
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("ENTREGUE");
    }

    @Test
    void testeJaUsadoDeixaALinhaLocalEncerradaEOAdministradorNaTelaDeAssinatura() throws Exception {
        Conta conta = cadastrar();
        LocalDate ontem = LocalDate.now(Fuso.BRASILIA).minusDays(1);
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(201, "{\"contratacaoId\":\"" + CENTRAL.contratacoes
                .computeIfAbsent(p.idempotencia(), k -> UUID.randomUUID()) + "\",\"versaoDireitos\":1,\"vigenteAte\":\"" + ontem
                + "\",\"testeJaUsado\":true}"));

        entregador.entregar();

        DireitosLocais d = direitos(conta.consultoria());
        assertThat(d.contratacaoId()).isNotNull();
        assertThat(d.situacao()).isEqualTo("TRIAL");
        assertThat(d.vigenteAte()).isEqualTo(ontem);
        var decisao = acesso.decidir(conta.consultoria());
        assertThat(decisao.liberado()).isFalse();
        assertThat(decisao.bloqueio()).isEqualTo(AcessoPorDireitos.TESTE_ENCERRADO);
        // O administrador (já logado) cai na tela de assinatura: o /eu traz o motivo do bloqueio.
        JsonNode bloqueio = api.get("/eu", conta.login(), 200).path("bloqueio");
        assertThat(bloqueio.path("motivo").asString()).isEqualTo("TESTE_ENCERRADO");
        // E sabe que é o teste já usado (o aviso próprio), não o fim de um teste que ele aproveitou.
        assertThat(bloqueio.path("testeJaUsado").asBoolean(false)).isTrue();
        assertThat(contas.testeJaUsado(conta.consultoria())).isTrue();
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("ENTREGUE");
    }

    @Test
    void testeQueAcabouSemTerSidoUsadoAntesNaoTrazOAvisoDeJaUsado() throws Exception {
        Conta conta = cadastrar();
        entregador.entregar();
        assertThat(contas.testeJaUsado(conta.consultoria())).isFalse();
        // O fim normal do teste: o mesmo bloqueio, sem o aviso de já usado.
        jdbc.update("update direitos_locais set vigente_ate = ? where consultoria_id = ?",
                java.sql.Date.valueOf(LocalDate.now(Fuso.BRASILIA).minusDays(1)), conta.consultoria());
        JsonNode bloqueio = api.get("/eu", conta.login(), 200).path("bloqueio");
        assertThat(bloqueio.path("motivo").asString()).isEqualTo("TESTE_ENCERRADO");
        assertThat(bloqueio.path("testeJaUsado").isBoolean()).isTrue();
        assertThat(bloqueio.path("testeJaUsado").asBoolean(true)).isFalse();
    }

    @Test
    void testeJaUsadoMarcaMesmoComOVinculoJaAdotadoPeloWebhook() throws Exception {
        Conta conta = cadastrar();
        UUID contratacao = CENTRAL.contratacoes.computeIfAbsent(conta.consultoria().toString(), k -> UUID.randomUUID());
        // O PUT de direitos chegou antes da resposta do 6.8 e já gravou o vínculo.
        jdbc.update("update direitos_locais set contratacao_id = ? where consultoria_id = ?", contratacao, conta.consultoria());
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(201, "{\"contratacaoId\":\"" + contratacao
                + "\",\"versaoDireitos\":1,\"vigenteAte\":\"" + LocalDate.now(Fuso.BRASILIA).minusDays(1) + "\",\"testeJaUsado\":true}"));

        entregador.entregar();

        assertThat(contas.testeJaUsado(conta.consultoria())).isTrue();
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("ENTREGUE");
    }

    @Test
    void pessoaJuridicaLevaCnpjAlfanumericoRazaoSocialEComplemento() throws Exception {
        String email = ApiDeTeste.emailUnico("teste-gratis-pj");
        Map<String, Object> corpo = ApiDeTeste.pedidoDeCadastro("Consultoria " + email, "Treinador Teste", email);
        corpo.put("tipoPessoa", "PJ");
        corpo.put("documento", "12.abc.345/01de-35");
        corpo.put("nomeCobranca", "  Consultoria Fictícia Ltda  ");
        corpo.put("complemento", " Sala 2 ");
        corpo.put("whatsapp", "45999998888");
        corpo.put("cep", "85800000");
        corpo.put("uf", "pr");
        UUID consultoria = confirmarCadastro(email, corpo);

        JsonNode pedido = json.readTree((String) saida(consultoria).get("corpo"));
        assertThat(pedido.path("tipoPessoa").asString()).isEqualTo("PJ");
        assertThat(pedido.path("documento").asString()).isEqualTo("12ABC34501DE35");
        assertThat(pedido.path("nomeCobranca").asString()).isEqualTo("Consultoria Fictícia Ltda");
        assertThat(pedido.path("complemento").asString()).isEqualTo("Sala 2");
        assertThat(pedido.path("whatsapp").asString()).isEqualTo("(45) 99999-8888");
        assertThat(pedido.path("cep").asString()).isEqualTo("85800-000");
        assertThat(pedido.path("uf").asString()).isEqualTo("PR");
        // O nome de cobrança não troca o administrador: o contato continua sendo o "Seu nome".
        assertThat(pedido.path("adminNome").asString()).isEqualTo("Treinador Teste");
    }

    @Test
    void pedidoGravadoSemOsDadosDeCobrancaVaiSemOsOpcionais() throws Exception {
        // Pedido gravado pela versão anterior (blue-green): a coluna da V158 fica nula.
        String email = ApiDeTeste.emailUnico("teste-gratis-antigo");
        String codigo = br.com.treinos.api.security.OpaqueTokenGenerator.gerar();
        jdbc.update("insert into cadastro_pendente(id, email, nome_consultoria, nome, codigo_hash, expira_em) "
                        + "values (?, ?, ?, ?, ?, now() + interval '1 hour')", UUID.randomUUID(), email, "Consultoria " + email,
                "Treinador Teste", br.com.treinos.api.security.OpaqueTokenGenerator.hash(codigo));
        JsonNode login = json.readTree(mvc.perform(MockMvcRequestBuilders.post("/auth/cadastro-treinador/confirmar")
                        .header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA, "aceitouTermos", true, "versaoTermos", Termos.VERSAO))))
                .andReturn().getResponse().getContentAsString());
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());

        JsonNode pedido = json.readTree((String) saida(consultoria).get("corpo"));
        assertThat(pedido.propertyNames()).containsExactlyInAnyOrder("idExterno", "adminNome", "adminEmail", "nomeInstancia",
                "slugInstancia", "cadastradoEm", "termosVersao", "termosAceitosEm");
    }

    /** Pede o cadastro com {@code corpo}, confirma pelo link e devolve a consultoria criada. */
    private UUID confirmarCadastro(String email, Map<String, Object> corpo) throws Exception {
        int antes = ApiDeTeste.mensagensDeCadastro(email).size();
        mvc.perform(MockMvcRequestBuilders.post("/auth/cadastro-treinador").header("X-Treinos-Cliente", "nativo")
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo))).andReturn();
        String codigo = ApiDeTeste.codigoDoCadastro(ApiDeTeste.aguardarMensagemDeCadastro(email, antes));
        JsonNode login = json.readTree(mvc.perform(MockMvcRequestBuilders.post("/auth/cadastro-treinador/confirmar")
                        .header("X-Treinos-Cliente", "nativo").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA, "aceitouTermos", true, "versaoTermos", Termos.VERSAO))))
                .andReturn().getResponse().getContentAsString());
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    @Test
    void contratacaoJaAdotadaPeloPutFicaComoEstaEOutraContratacaoEAlerta() throws Exception {
        Conta adotada = cadastrar();
        UUID doPut = UUID.randomUUID();
        // O PUT de direitos chegou antes da resposta: adota a linha e aplica a versão 1.
        contas.aplicarSeMaisNova(new DireitosLocais(adotada.consultoria(), doPut, 1, "TRIAL", true, null,
                LocalDate.now(Fuso.BRASILIA).plusDays(6), "TESTE", "Teste de 7 dias", Map.of("alunos_ativos", 10L),
                List.of("MOBILIDADE", "PDF", "EQUIPE"), Instant.now()));
        CENTRAL.contratacoes.put(adotada.consultoria().toString(), doPut);
        entregador.entregar();
        assertThat(direitos(adotada.consultoria()).contratacaoId()).isEqualTo(doPut);
        assertThat(direitos(adotada.consultoria()).versao()).isEqualTo(1);
        assertThat(saida(adotada.consultoria()).get("situacao")).isEqualTo("ENTREGUE");

        Conta outra = cadastrar();
        UUID vinculada = UUID.randomUUID();
        contas.aplicarSeMaisNova(new DireitosLocais(outra.consultoria(), vinculada, 1, "TRIAL", true, null,
                LocalDate.now(Fuso.BRASILIA).plusDays(6), "TESTE", "Teste de 7 dias", Map.of(), List.of(), Instant.now()));
        double antes = alertas("CONTRATACAO_DIVERGENTE");
        long naMetrica = saidas.saidasFalhadasPorResolver();
        entregador.entregar();
        assertThat(direitos(outra.consultoria()).contratacaoId()).isEqualTo(vinculada);
        assertThat(saida(outra.consultoria()).get("situacao")).isEqualTo("FALHOU");
        assertThat(saida(outra.consultoria()).get("ultimo_codigo")).isEqualTo("CONTRATACAO_DIVERGENTE");
        assertThat(alertas("CONTRATACAO_DIVERGENTE")).isGreaterThan(antes);
        // Fora da métrica do alerta (o reenvio não a resolve), mas segue no relatório de erros (tela Logs).
        assertThat(saidas.saidasFalhadasPorResolver()).isEqualTo(naMetrica);
        assertThat(saidas.saidasFalhadas()).anyMatch(f -> f.consultoriaId().equals(outra.consultoria()));
    }

    @Test
    void slugEmUsoRepeteComSufixoAteAcharUmLivre() throws Exception {
        Conta conta = cadastrar();
        String base = jdbc.queryForObject("select slug from consultoria where id = ?", String.class, conta.consultoria());
        // Igual, e não "termina em -3": o slug de teste é cortado em 50 caracteres e às vezes já termina assim.
        CENTRAL.regra.set(p -> json.readTree(p.corpo()).path("slugInstancia").asString().equals(base + "-3")
                ? CENTRAL.concede(p) : new CentralFalsa.Resposta(422, "{\"codigo\":\"SLUG_EM_USO\",\"message\":\"x\"}"));

        entregador.entregar();
        entregador.entregar();
        entregador.entregar();

        var slugs = CENTRAL.de(conta.consultoria()).stream().map(p -> json.readTree(p.corpo()).path("slugInstancia").asString()).toList();
        assertThat(slugs).containsExactly(base, base + "-2", base + "-3");
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("ENTREGUE");
        assertThat(direitos(conta.consultoria()).contratacaoId()).isNotNull();
        // O endereço local da consultoria não muda.
        assertThat(jdbc.queryForObject("select slug from consultoria where id = ?", String.class, conta.consultoria())).isEqualTo(base);
        // O resto do corpo é o congelado no cadastro.
        var primeiro = json.readTree(CENTRAL.de(conta.consultoria()).get(0).corpo());
        var ultimo = json.readTree(CENTRAL.de(conta.consultoria()).get(2).corpo());
        assertThat(ultimo.propertyNames()).isEqualTo(primeiro.propertyNames());
        assertThat(ultimo.path("cadastradoEm")).isEqualTo(primeiro.path("cadastradoEm"));
        assertThat(ultimo.path("adminEmail")).isEqualTo(primeiro.path("adminEmail"));
    }

    @Test
    void slugEmUsoEsgotadoNoCincoEFalhaTerminalComAlertaSemCriarNada() throws Exception {
        Conta conta = cadastrar();
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(422, "{\"codigo\":\"SLUG_EM_USO\"}"));
        double antes = alertas("SLUG_EM_USO");

        for (int i = 0; i < 7; i++) {
            entregador.entregar();
        }

        var slugs = CENTRAL.de(conta.consultoria()).stream().map(p -> json.readTree(p.corpo()).path("slugInstancia").asString()).toList();
        String base = jdbc.queryForObject("select slug from consultoria where id = ?", String.class, conta.consultoria());
        assertThat(slugs).containsExactly(base, base + "-2", base + "-3", base + "-4", base + "-5");
        var saida = saida(conta.consultoria());
        assertThat(saida.get("situacao")).isEqualTo("FALHOU");
        assertThat(saida.get("ultimo_codigo")).isEqualTo("SLUG_EM_USO");
        assertThat(saida.get("corpo")).isNull();
        assertThat(alertas("SLUG_EM_USO")).isEqualTo(antes + 1);
        // Nada pela metade: a linha local continua o teste de 7 dias sem vínculo, a consultoria e o administrador existem.
        assertThat(direitos(conta.consultoria()).contratacaoId()).isNull();
        assertThat(acesso.decidir(conta.consultoria()).liberado()).isTrue();
    }

    @Test
    void demais4xxSaoTerminaisComAlertaESemRepeticao() throws Exception {
        for (var caso : Map.of("CONSULTORIA_JA_VINCULADA", 409, "IDEMPOTENCY_KEY_CONFLITO", 409, "PRODUTO_SEM_TESTE", 422,
                "DADOS_INVALIDOS", 400, "CADASTRO_FORA_DA_JANELA", 422).entrySet()) {
            Conta conta = cadastrar();
            CENTRAL.regra.set(p -> new CentralFalsa.Resposta(caso.getValue(), "{\"codigo\":\"" + caso.getKey() + "\",\"message\":\"texto\"}"));
            double antes = alertas(caso.getKey());

            entregador.entregar();
            entregador.entregar();

            assertThat(CENTRAL.de(conta.consultoria())).as(caso.getKey()).hasSize(1);
            var saida = saida(conta.consultoria());
            assertThat(saida.get("situacao")).isEqualTo("FALHOU");
            assertThat(saida.get("ultimo_codigo")).isEqualTo(caso.getKey());
            assertThat(saida.get("corpo")).isNull();
            assertThat(alertas(caso.getKey())).isEqualTo(antes + 1);
            assertThat(direitos(conta.consultoria()).contratacaoId()).isNull();
        }
        // 4xx sem código reconhecível também é terminal, com o status como código.
        Conta conta = cadastrar();
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(404, "<html>nao</html>"));
        entregador.entregar();
        assertThat(saida(conta.consultoria()).get("ultimo_codigo")).isEqualTo("HTTP_404");
        assertThat(alertas("HTTP_404")).isGreaterThanOrEqualTo(1);
    }

    @Test
    void esgotadasAsTentativasDeRepeticaoViraFalhaTerminalComAlerta() throws Exception {
        Conta conta = cadastrar();
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(503, "{}"));
        jdbc.update("update central_saida set tentativas = ? where consultoria_id = ?", EntregadorDeTesteGratis.MAXIMO_DE_TENTATIVAS - 1,
                conta.consultoria());

        entregador.entregar();

        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("FALHOU");
        assertThat(saida(conta.consultoria()).get("ultimo_codigo")).isEqualTo("ENTREGA_ESGOTADA");
        assertThat(alertas("ENTREGA_ESGOTADA")).isGreaterThanOrEqualTo(1);
    }

    @Test
    void tetoDeTentativasCobreAoMenosSeteDiasDeRepeticao() {
        // 1, 5 e 15 min e depois 1 h por tentativa: 21 min + (N - 4) h passa de 7 dias com N >= 172.
        assertThat(EntregadorDeTesteGratis.MAXIMO_DE_TENTATIVAS).isGreaterThanOrEqualTo(172);
    }

    @Test
    void reservaSemConclusaoVenceEOItemVoltaParaAFila() throws Exception {
        Conta conta = cadastrar();

        var reservados = saidas.reservarSaidas(10);
        assertThat(reservados).anyMatch(r -> r.consultoriaId().equals(conta.consultoria()));
        // Enquanto reservado (outra instância no meio da entrega), nenhuma rodada o pega nem reenvia.
        assertThat(saidas.reservarSaidas(10)).noneMatch(r -> r.consultoriaId().equals(conta.consultoria()));
        entregador.entregar();
        assertThat(CENTRAL.de(conta.consultoria())).isEmpty();
        // A reserva dura mais que uma rodada: 5 min, não 2.
        assertThat(jdbc.queryForObject("select reservado_ate > now() + interval '4 minutes' from central_saida where consultoria_id = ?",
                Boolean.class, conta.consultoria())).isTrue();

        jdbc.update("update central_saida set reservado_ate = now() - interval '1 second' where consultoria_id = ?", conta.consultoria());
        entregador.entregar();

        assertThat(CENTRAL.de(conta.consultoria())).hasSize(1);
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("ENTREGUE");
    }

    @Test
    void respostaTardiaDeQuemPerdeuAReservaNaoRegravaItemJaEncerrado() throws Exception {
        Conta conta = cadastrar();
        var item = saidas.reservarSaidas(10).stream().filter(r -> r.consultoriaId().equals(conta.consultoria())).findFirst().orElseThrow();
        assertThat(saidas.concluirSaida(item.id(), conta.consultoria())).isTrue();

        // O slot que ficou para trás chega depois, com qualquer desfecho: nada muda e ele fica sabendo.
        assertThat(saidas.falharSaida(item.id(), conta.consultoria(), "HTTP_404")).isFalse();
        assertThat(saidas.concluirSaida(item.id(), conta.consultoria())).isFalse();
        saidas.reagendarSaida(item.id(), conta.consultoria(), "HTTP_503", 60);
        saidas.trocarSlugDaSaida(item.id(), conta.consultoria(), "{}", 2);

        var saida = saida(conta.consultoria());
        assertThat(saida.get("situacao")).isEqualTo("ENTREGUE");
        assertThat(saida.get("tentativas")).isEqualTo(0);
        assertThat(saida.get("slug_n")).isEqualTo(1);
        assertThat(saida.get("ultimo_codigo")).isNull();
        assertThat(saida.get("corpo")).isNull();
    }

    @Test
    void falhaTerminalTardiaDeOutroSlotNaoViraFalhouNemAlerta() throws Exception {
        Conta conta = cadastrar();
        double antes = alertas("PRODUTO_SEM_TESTE");
        // Enquanto este slot espera a resposta, o outro termina a entrega.
        CENTRAL.regra.set(p -> {
            jdbc.update("update central_saida set situacao = 'ENTREGUE', corpo = null, reservado_ate = null where consultoria_id = ?",
                    conta.consultoria());
            return new CentralFalsa.Resposta(422, "{\"codigo\":\"PRODUTO_SEM_TESTE\"}");
        });

        entregador.entregar();

        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("ENTREGUE");
        assertThat(saida(conta.consultoria()).get("ultimo_codigo")).isNull();
        assertThat(alertas("PRODUTO_SEM_TESTE")).isEqualTo(antes);
    }

    @Test
    void falhaNossaNaEntregaContaATentativaERespeitaOTeto() throws Exception {
        Conta conta = cadastrar();
        // Corpo ilegível + SLUG_EM_USO: o JSON quebra do nosso lado, depois da resposta da Central.
        jdbc.update("update central_saida set corpo = 'nao-json' where consultoria_id = ?", conta.consultoria());
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(422, "{\"codigo\":\"SLUG_EM_USO\"}"));

        entregador.entregar();

        var saida = saida(conta.consultoria());
        assertThat(saida.get("situacao")).isEqualTo("PENDENTE");
        assertThat(saida.get("tentativas")).isEqualTo(1);
        assertThat((String) saida.get("ultimo_codigo")).startsWith("ERRO_");
        // Com espera: não reenvia em seguida, em vez de repetir para sempre.
        entregador.entregar();
        assertThat(CENTRAL.de(conta.consultoria())).hasSize(1);

        jdbc.update("update central_saida set tentativas = ?, proxima_em = now() where consultoria_id = ?",
                EntregadorDeTesteGratis.MAXIMO_DE_TENTATIVAS - 1, conta.consultoria());
        entregador.entregar();

        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("FALHOU");
        assertThat(saida(conta.consultoria()).get("ultimo_codigo")).isEqualTo("ENTREGA_ESGOTADA");
    }

    @Test
    void oLimiteDeDezAlunosValePeloMecanismoDeDireitosDoApp() throws Exception {
        Conta conta = cadastrar();
        for (int i = 0; i < 10; i++) {
            api.criarAluno(conta.login(), "Aluno Fictício " + i);
        }

        JsonNode recusa = api.post("/alunos", conta.login(), Map.of("nome", "Aluno Fictício 11"), 409);

        assertThat(recusa.path("codigo").asString()).isEqualTo("LIMITE_DO_PLANO");
        assertThat(recusa.path("message").asString()).isEqualTo("Seu plano permite até 10 alunos ativos.");
    }

    /** A rota da Central (contrato 5.7), assinada como ela assina. */
    private org.springframework.test.web.servlet.MvcResult reenviar(UUID consultoria) throws Exception {
        String caminho = "/integracao/v1/instancias/" + consultoria + "/teste/reenviar";
        String ts = Long.toString(Instant.now().getEpochSecond());
        String nonce = UUID.randomUUID().toString();
        return mvc.perform(MockMvcRequestBuilders.post(caminho).header(IntegracaoFiltro.CHAVE, "entrada-t")
                .header(IntegracaoFiltro.TIMESTAMP, ts).header(IntegracaoFiltro.NONCE, nonce)
                .header(IntegracaoFiltro.ASSINATURA, HmacAssinatura.assinar(Base64.getDecoder().decode(SEGREDO_ENTRADA),
                        "POST", caminho, ts, nonce, new byte[0]))).andReturn();
    }

    private void falharDeVez(Conta conta) {
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(422, "{\"codigo\":\"PRODUTO_SEM_TESTE\"}"));
        entregador.entregar();
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("FALHOU");
        CENTRAL.regra.set(CENTRAL::concede);
    }

    @Test
    void reenvioSemAceiteDoCadastroVaiComAVersaoVigenteNoInstanteDoCadastro() throws Exception {
        Conta conta = cadastrar();
        falharDeVez(conta);
        // Aceite dado bem depois do cadastro (no primeiro acesso): não é o do cadastro, e a Central o recusaria.
        jdbc.update("update aceite_termo set versao = 'versao-ficticia', aceito_em = now() + interval '1 day' where consultoria_id = ?",
                conta.consultoria());

        assertThat(reenviar(conta.consultoria()).getResponse().getStatus()).isEqualTo(202);

        JsonNode pedido = json.readTree((String) saida(conta.consultoria()).get("corpo"));
        assertThat(pedido.path("termosVersao").asString()).isEqualTo(br.com.treinos.api.termos.Termos.VERSAO);
        assertThat(pedido.path("termosAceitosEm").asString()).isEqualTo(pedido.path("cadastradoEm").asString());
    }

    @Test
    void operadorDaCentralReenviaOPedidoQueFalhouSoComOWhatsappEOAlertaSai() throws Exception {
        Conta conta = cadastrar();
        long antes = saidas.saidasFalhadasPorResolver();
        falharDeVez(conta);
        assertThat(saidas.saidasFalhadasPorResolver()).isEqualTo(antes + 1);
        // Sai a versão aceita no cadastro, não a vigente.
        jdbc.update("update aceite_termo set versao = 'versao-ficticia' where consultoria_id = ?", conta.consultoria());

        assertThat(reenviar(conta.consultoria()).getResponse().getStatus()).isEqualTo(202);

        assertThat(saidas.saidasFalhadasPorResolver()).isEqualTo(antes);
        var saida = saida(conta.consultoria());
        assertThat(saida.get("situacao")).isEqualTo("PENDENTE");
        assertThat(saida.get("tentativas")).isEqualTo(0);
        JsonNode pedido = json.readTree((String) saida.get("corpo"));
        assertThat(pedido.propertyNames()).containsExactlyInAnyOrder("idExterno", "adminNome", "adminEmail", "nomeInstancia",
                "slugInstancia", "cadastradoEm", "termosVersao", "termosAceitosEm", "whatsapp");
        assertThat(pedido.path("termosVersao").asString()).isEqualTo("versao-ficticia");
        assertThat(Instant.parse(pedido.path("termosAceitosEm").asString())).isEqualTo(jdbc.queryForObject(
                "select aceito_em from aceite_termo where consultoria_id = ?", java.sql.Timestamp.class, conta.consultoria()).toInstant());
        assertThat(pedido.path("whatsapp").asString()).isEqualTo("(45) 99999-8888");
        assertThat(pedido.path("adminEmail").asString()).isEqualTo(conta.email());
        assertThat(pedido.path("adminNome").asString()).isEqualTo("Treinador Teste");
        assertThat(jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and usuario_id is null "
                + "and acao = 'TESTE_GRATIS_REENVIADO'", Integer.class, conta.consultoria())).isOne();
        // De novo, já na fila: não há falha para reenviar.
        assertThat(reenviar(conta.consultoria()).getResponse().getStatus()).isEqualTo(404);

        entregador.entregar();
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("ENTREGUE");
        assertThat(direitos(conta.consultoria()).contratacaoId()).isNotNull();
    }

    @Test
    void reenvioSemAssinaturaEDeConsultoriaJaVinculadaSaoRecusados() throws Exception {
        Conta conta = cadastrar();
        long antes = saidas.saidasFalhadasPorResolver();
        falharDeVez(conta);
        mvc.perform(MockMvcRequestBuilders.post("/integracao/v1/instancias/" + conta.consultoria() + "/teste/reenviar"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isUnauthorized());
        // A contratação chegou por outro caminho: sai do alerta e o reenvio é recusado.
        jdbc.update("update direitos_locais set contratacao_id = ? where consultoria_id = ?", UUID.randomUUID(), conta.consultoria());
        assertThat(saidas.saidasFalhadasPorResolver()).isEqualTo(antes);

        var recusa = reenviar(conta.consultoria()).getResponse();

        assertThat(recusa.getStatus()).isEqualTo(409);
        assertThat(recusa.getContentAsString()).contains("TESTE_JA_VINCULADO");
        assertThat(saida(conta.consultoria()).get("situacao")).isEqualTo("FALHOU");
    }

    @Test
    void falhaPorResolverVoltaAoRelatorioDeErrosComOIdDoItem() throws Exception {
        Conta conta = cadastrar();
        falharDeVez(conta);
        relatorio.enviar();
        CENTRAL.regra.set(p -> new CentralFalsa.Resposta(202, "{}"));
        String item = jdbc.queryForObject("select id::text from central_saida where consultoria_id = ?", String.class, conta.consultoria());

        entregador.reanunciarFalhas();
        relatorio.enviar();

        assertThat(CENTRAL.pedidos).anyMatch(p -> p.caminho().endsWith("/erros") && p.corpo().contains(item)
                && p.corpo().contains(conta.consultoria().toString()) && p.corpo().contains("TESTE_REGISTRAR"));
    }

    @Test
    void limpezaApagaSoOsEncerradosHaMaisDeNoventaDias() throws Exception {
        Conta entregue = cadastrar();
        entregador.entregar();
        Conta falhou = cadastrar();
        falharDeVez(falhou);
        Conta recente = cadastrar();
        falharDeVez(recente);
        Conta pendente = cadastrar();
        for (var conta : List.of(entregue, falhou, pendente)) {
            jdbc.update("update central_saida set atualizado_em = now() - interval '91 days' where consultoria_id = ?",
                    conta.consultoria());
        }
        jdbc.update("update central_saida set atualizado_em = now() - interval '89 days' where consultoria_id = ?", recente.consultoria());

        limpeza.limpar(Instant.now());

        var restantes = jdbc.queryForList("select consultoria_id from central_saida where consultoria_id in (?, ?, ?, ?)", UUID.class,
                entregue.consultoria(), falhou.consultoria(), recente.consultoria(), pendente.consultoria());
        assertThat(restantes).containsExactlyInAnyOrder(recente.consultoria(), pendente.consultoria());
    }

    @Test
    void oItemReservadoNaoMostraDadoPessoalNoToString() {
        var item = new IntegracaoRepositorio.SaidaReservada(UUID.randomUUID(), UUID.randomUUID(), "TESTE_REGISTRAR",
                "{\"adminEmail\":\"fulano@example.com\"}", 0, 1, "slug");
        assertThat(item.toString()).doesNotContain("fulano").doesNotContain("@");
    }
}
