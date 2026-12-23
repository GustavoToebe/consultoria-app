package br.com.treinos.api.dominioemail;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Locale;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Rotas do domínio de e-mail próprio, com o Resend de mentira: ciclo completo, isolamento, recusas e falhas. */
@AutoConfigureMockMvc
class DominioDeEmailIntegrationTest extends AbstractIntegrationTest {

    private static final String ROTA = "/consultoria/dominio-de-email";
    static final ResendDeMentira RESEND = new ResendDeMentira();

    @DynamicPropertySource
    static void resendDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.email-dominio.resend-url", RESEND::url);
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RemetenteProprio remetente;

    private ApiDeTeste api;
    private JsonNode admin;
    private String dominio;

    @BeforeEach
    void preparar() throws Exception {
        RESEND.zerar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        dominio = dominioNovo();
    }

    private static String dominioNovo() {
        return "marca-" + UUID.randomUUID().toString().substring(0, 12) + ".com.br";
    }

    private static Map<String, Object> pedido(String dominio, String endereco, Long versao) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("dominio", dominio);
        corpo.put("endereco", endereco);
        corpo.put("versao", versao);
        return corpo;
    }

    private UUID consultoriaDe(JsonNode login) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    private int linhas(UUID consultoria) {
        return jdbc.queryForObject("select count(*) from consultoria_dominio_email where consultoria_id = ?", Integer.class,
                consultoria);
    }

    private int auditorias(UUID consultoria, String acao) {
        return jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = ?", Integer.class,
                consultoria, acao);
    }

    /** O intervalo entre verificações já passou. */
    private void esperarOIntervalo(UUID consultoria) {
        jdbc.update("update consultoria_dominio_email set verificacao_pedida_em = now() - interval '1 minute' "
                + "where consultoria_id = ?", consultoria);
    }

    private JsonNode verificar(JsonNode quem, int esperado) throws Exception {
        return api.post(ROTA + "/verificar", quem, Map.of(), esperado);
    }

    @Test
    void cadastraMostraOsRegistrosVerificaTrocaOEnderecoERemoveNosDoisLados() throws Exception {
        UUID consultoria = consultoriaDe(admin);
        assertThat(api.get("/eu", admin, 200).path("emailDominioProprioHabilitado").asBoolean()).isTrue();
        assertThat(api.get(ROTA, admin, 200).path("configurado").asBoolean()).isFalse();

        JsonNode criado = api.put(ROTA, admin, pedido("  " + dominio.toUpperCase(Locale.ROOT) + " ", "Contato", null), 200);
        assertThat(criado.path("dominio").asString()).isEqualTo(dominio);
        assertThat(criado.path("endereco").asString()).isEqualTo("contato");
        assertThat(criado.path("situacao").asString()).isEqualTo("PENDENTE");
        assertThat(criado.path("verificacaoPedidaEm").isNull()).isTrue();
        assertThat(criado.path("registros").size()).isEqualTo(2);
        assertThat(criado.path("registros").path(0).path("tipo").asString()).isEqualTo("MX");
        assertThat(criado.path("registros").path(0).path("prioridade").asInt()).isEqualTo(10);
        assertThat(criado.toString()).doesNotContain("re_so-da-suite");
        assertThat(RESEND.chamadas.get(0).autorizacao()).isEqualTo("Bearer re_so-da-suite-de-testes");
        assertThat(RESEND.chamadas.get(0).corpo()).contains("\"open_tracking\":false").contains("\"click_tracking\":false");
        assertThat(remetente.enderecoDe(consultoria)).as("pendente não envia").isNull();

        RESEND.status = "pending";
        JsonNode verificando = verificar(admin, 200);
        assertThat(verificando.path("situacao").asString()).isEqualTo("PENDENTE");
        assertThat(verificando.path("verificacaoPedidaEm").isNull()).isFalse();
        assertThat(verificar(admin, 429).path("codigo").asString()).isEqualTo("VERIFICACAO_LIMITADA");

        RESEND.status = "verified";
        esperarOIntervalo(consultoria);
        JsonNode verificado = verificar(admin, 200);
        assertThat(verificado.path("situacao").asString()).isEqualTo("VERIFICADO");
        assertThat(verificado.path("registros").path(1).path("verificado").asBoolean()).isTrue();
        assertThat(remetente.enderecoDe(consultoria)).isEqualTo("contato@" + dominio);
        assertThat(auditorias(consultoria, "DOMINIO_DE_EMAIL_VERIFICADO")).isEqualTo(1);

        // Só o endereço muda, com a versão lida, sem chamar o provedor; outro domínio exige remover antes.
        int chamadas = RESEND.chamadas.size();
        long versao = verificado.path("versao").asLong();
        api.put(ROTA, admin, pedido(dominio, "avisos", null), 409);
        api.put(ROTA, admin, pedido(dominio, "avisos", versao + 7), 409);
        JsonNode trocado = api.put(ROTA, admin, pedido(dominio, "avisos", versao), 200);
        assertThat(trocado.path("situacao").asString()).isEqualTo("VERIFICADO");
        assertThat(remetente.enderecoDe(consultoria)).isEqualTo("avisos@" + dominio);
        assertThat(api.put(ROTA, admin, pedido(dominioNovo(), "avisos", trocado.path("versao").asLong()), 409)
                .path("codigo").asString()).isEqualTo("DOMINIO_JA_CONFIGURADO");
        assertThat(RESEND.chamadas).hasSize(chamadas);

        api.delete(ROTA + "?versao=" + (trocado.path("versao").asLong() + 1), admin, 409);
        api.delete(ROTA + "?versao=" + trocado.path("versao").asLong(), admin, 204);
        assertThat(RESEND.dominios).isEmpty();
        assertThat(linhas(consultoria)).isZero();
        assertThat(remetente.enderecoDe(consultoria)).isNull();
        assertThat(auditorias(consultoria, "DOMINIO_DE_EMAIL_REMOVIDO")).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from auditoria a where a.consultoria_id = ? and a::text like ?",
                Integer.class, consultoria, "%" + dominio + "%")).as("a auditoria não leva o domínio").isZero();
    }

    @Test
    void cadastrarERemoverTemLimitePorHoraSemChamarOProvedorDepoisDele() throws Exception {
        for (int i = 0; i < 5; i++) {
            api.put(ROTA, admin, pedido(dominio, "contato", null), 200);
            api.delete(ROTA, admin, 204);
        }
        int chamadas = RESEND.chamadas.size();

        assertThat(api.put(ROTA, admin, pedido(dominio, "contato", null), 429).path("codigo").asString())
                .isEqualTo("DOMINIO_DE_EMAIL_LIMITE");
        assertThat(RESEND.chamadas).hasSize(chamadas);
        api.put(ROTA, api.novoTreinador(), pedido(dominioNovo(), "contato", null), 200);
    }

    @Test
    void umaConsultoriaNuncaVeUsaNemApagaODominioDaOutra() throws Exception {
        UUID consultoria = consultoriaDe(admin);
        JsonNode outra = api.novoTreinador();
        UUID consultoriaB = consultoriaDe(outra);
        api.put(ROTA, admin, pedido(dominio, "contato", null), 200);
        int chamadas = RESEND.chamadas.size();

        assertThat(api.put(ROTA, outra, pedido(dominio.toUpperCase(Locale.ROOT) + ".", "contato", null), 409).path("codigo").asString())
                .isEqualTo("DOMINIO_EM_USO");
        assertThat(api.get(ROTA, outra, 200).path("configurado").asBoolean()).isFalse();
        verificar(outra, 404);
        api.delete(ROTA, outra, 204);
        assertThat(RESEND.chamadas).as("nada foi ao provedor").hasSize(chamadas);
        assertThat(linhas(consultoria)).isEqualTo(1);

        RESEND.status = "verified";
        verificar(admin, 200);
        assertThat(remetente.enderecoDe(consultoriaB)).isNull();
        // Verificado: os de baixo e os de cima também são da dona.
        assertThat(api.put(ROTA, outra, pedido("mail." + dominio, "contato", null), 409).path("codigo").asString())
                .isEqualTo("DOMINIO_EM_USO");
        assertThat(linhas(consultoriaB)).isZero();
    }

    @Test
    void nomeInvalidoDaPlataformaOuDeProvedorPublicoNemChegaAoResend() throws Exception {
        for (String ruim : new String[] {"", "suamarca", "http://x.com.br", "a@x.com.br", "com.br", "gmail.com",
                "overtraining.app", "mail.overtraining.app", "OVERTRAINING.APP.", "resend.dev", "teste.local", "x.teste.local"}) {
            JsonNode erro = api.put(ROTA, admin, pedido(ruim, "contato", null), 422);
            assertThat(erro.path("codigo").asString()).as(ruim).isEqualTo("DOMINIO_INVALIDO");
            assertThat(erro.path("fieldErrors").path(0).path("field").asString()).isEqualTo("dominio");
        }
        assertThat(api.put(ROTA, admin, pedido(dominio, "a@b", null), 422).path("fieldErrors").path(0).path("field")
                .asString()).isEqualTo("endereco");
        assertThat(RESEND.chamadas).isEmpty();
        assertThat(linhas(consultoriaDe(admin))).isZero();
    }

    @Test
    void falhaDoProvedorNaoGravaPelaMetade() throws Exception {
        UUID consultoria = consultoriaDe(admin);
        RESEND.foraDoAr = true;
        assertThat(api.put(ROTA, admin, pedido(dominio, "contato", null), 502).path("codigo").asString())
                .isEqualTo("PROVEDOR_DE_EMAIL_INDISPONIVEL");
        assertThat(linhas(consultoria)).isZero();

        // Já registrado na conta do provedor (fora deste banco): nunca é adotado.
        RESEND.foraDoAr = false;
        RESEND.dominios.put("de-outro-projeto", dominio);
        assertThat(api.put(ROTA, admin, pedido(dominio, "contato", null), 409).path("codigo").asString())
                .isEqualTo("DOMINIO_EM_USO");
        assertThat(linhas(consultoria)).isZero();
        assertThat(RESEND.dominios).containsKey("de-outro-projeto");

        RESEND.dominios.clear();
        api.put(ROTA, admin, pedido(dominio, "contato", null), 200);
        RESEND.foraDoAr = true;
        verificar(admin, 502);
        api.delete(ROTA, admin, 502);
        assertThat(linhas(consultoria)).as("sem resposta do provedor nada se apaga").isEqualTo(1);

        RESEND.foraDoAr = false;
        RESEND.status = "failed";
        assertThat(verificar(admin, 200).path("situacao").asString()).isEqualTo("FALHOU");

        // Sumiu do provedor: falhou, e remover ainda funciona.
        RESEND.dominios.clear();
        esperarOIntervalo(consultoria);
        assertThat(verificar(admin, 200).path("situacao").asString()).isEqualTo("FALHOU");
        api.delete(ROTA, admin, 204);
        assertThat(linhas(consultoria)).isZero();
    }

    @Test
    void corridaPeloMesmoDominioApagaNoProvedorOQueNaoFoiGravado() throws Exception {
        UUID consultoria = consultoriaDe(admin);
        UUID consultoriaB = consultoriaDe(api.novoTreinador());
        // Outra consultoria grava o mesmo domínio enquanto o provedor ainda está respondendo.
        RESEND.aoCriar = () -> jdbc.update("insert into consultoria_dominio_email (id, consultoria_id, dominio, endereco, "
                + "resend_id, situacao, registros) values (gen_random_uuid(), ?, ?, 'contato', 'da-outra', 'PENDENTE', '[]')",
                consultoriaB, dominio);

        assertThat(api.put(ROTA, admin, pedido(dominio, "contato", null), 409).path("codigo").asString())
                .isEqualTo("DOMINIO_EM_USO");

        assertThat(linhas(consultoria)).isZero();
        assertThat(linhas(consultoriaB)).isEqualTo(1);
        assertThat(RESEND.dominios).isEmpty();
        assertThat(RESEND.chamadas("DELETE")).isEqualTo(1);
    }

    @Test
    void soQuemAlteraAMarcaAcessa() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Ficticio");
        JsonNode loginDoAluno = api.convidarEEntrar(admin, aluno);
        api.get(ROTA, loginDoAluno, 403);
        api.put(ROTA, loginDoAluno, pedido(dominio, "contato", null), 403);

        jdbc.update("update usuario u set perfil_id = p.id from perfil p where u.id = ?::uuid "
                + "and p.consultoria_id = u.consultoria_id and p.nome = 'Treinador'", admin.path("usuario").path("id").asString());
        api.get(ROTA, admin, 403);
        api.put(ROTA, admin, pedido(dominio, "contato", null), 403);
        verificar(admin, 403);
        api.delete(ROTA, admin, 403);
        assertThat(RESEND.chamadas).isEmpty();
    }
}
