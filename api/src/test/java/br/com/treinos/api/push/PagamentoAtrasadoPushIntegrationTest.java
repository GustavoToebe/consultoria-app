package br.com.treinos.api.push;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.pagamentos.AvisoDeCobrancaAtrasada;
import br.com.treinos.api.pagamentos.PausaAutomaticaDeAcesso;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.AfterEach;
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

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Inadimplência, onda final (V141): o push {@code COBRANCA_ATRASADA} da regra de atenção "Pagamento atrasado" (nasce desligada; N
 * dias com a exceção do aluno; um push por marco, {@code ATRASO_N} e {@code ULTIMO_LEMBRETE}, gravado em {@code aviso_de_atraso}
 * só quando alguém recebe: rodar de novo não repete; a renegociada não conta) e o {@code ACESSO_PAUSADO} da pausa automática. Os dois vão a quem vê o
 * financeiro do aluno (o responsável com o Financeiro, senão os administradores), com o primeiro nome e nunca o valor. Fica no
 * pacote do push por causa do {@code ExpoFalso}. Dados fictícios; as rotinas são chamadas à mão com o "hoje" do cenário.
 */
@AutoConfigureMockMvc
class PagamentoAtrasadoPushIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PushDoExpo job;
    @Autowired private AvisoDeCobrancaAtrasada rotina;
    @Autowired private ContaLocalRepositorio contas;
    @Autowired private PausaAutomaticaDeAcesso pausa;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        EXPO.zerar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, idDe(admin));
    }

    @AfterEach
    void limpar() {
        jdbc.update("update push_envio set situacao = 'CANCELADO', motivo = 'TESTE' where situacao = 'PENDENTE' and consultoria_id = ?",
                consultoria);
    }

    // ---- testes ----

    @Test
    void regraDesligadaNadaLigadaUmPushPorMarcoSemValorENuncaRepete() throws Exception {
        String token = registrar(admin);
        UUID aluno = api.criarAluno(admin, "Ana Fictícia Atraso");
        UUID cobranca = cobranca(aluno, hoje.minusDays(5), 12_345);

        rotina.rodarNa(consultoria, hoje); // sem linha da regra
        String regra = ligar(true, 3);
        ligar(false, 3);
        rotina.rodarNa(consultoria, hoje); // regra desligada
        assertThat(total("COBRANCA_ATRASADA")).isZero();
        assertThat(marcos(cobranca)).isEmpty();

        ligar(true, 3);
        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isEqualTo(1);
        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isZero();
        assertThat(rotina.rodarNa(consultoria, hoje.plusDays(1)).avisos()).isZero();
        assertThat(marcos(cobranca)).containsExactly("ATRASO_N");
        assertThat(total("COBRANCA_ATRASADA")).isEqualTo(1);
        // O item do sino abre a própria cobrança, entre as do aluno.
        assertThat(jdbc.queryForList("select destino from notificacao where consultoria_id = ? and tipo = 'COBRANCA_ATRASADA'", String.class,
                consultoria)).containsExactly("/treinador/financeiro?aba=cobrancas&alunoId=" + aluno + "&cobranca=" + cobranca);
        job.rodar();
        JsonNode mensagem = mensagemPara(token);
        assertThat(mensagem.path("title").asString()).isEqualTo("Pagamento atrasado");
        assertThat(mensagem.path("body").asString()).isEqualTo("Ana está com o pagamento atrasado há 5 dias.");
        assertThat(mensagem.path("data").toString()).isEqualTo("{\"tipo\":\"cobranca\"}");
        assertThat(mensagem.toString()).doesNotContain("123,45").doesNotContain("12345").doesNotContain(aluno.toString());

        // O lembrete DEPOIS saiu e ela segue aberta: o segundo marco, com outro push (outra referência), uma vez só.
        lembreteDepoisEnviado(cobranca);
        EXPO.zerar();
        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isEqualTo(1);
        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isZero();
        assertThat(marcos(cobranca)).containsExactlyInAnyOrder("ATRASO_N", "ULTIMO_LEMBRETE");
        job.rodar();
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo("Ana não pagou depois do último lembrete.");
        assertThat(total("COBRANCA_ATRASADA")).isEqualTo(2);
        assertThat(regra).isNotBlank();
    }

    @Test
    void testeGratisEncerradoNaoAvisaNemGravaOMarco() throws Exception {
        registrar(admin);
        ligar(true, 3);
        UUID cobranca = cobranca(api.criarAluno(admin, "Lia Fictícia Teste"), hoje.minusDays(5), 10_000);
        contas.gravarDireitos(new DireitosLocais(consultoria, null, 1, "TRIAL", true, null, hoje.minusDays(1), "TESTE", "Teste",
                Map.of(), List.of(), Instant.now()));

        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isZero();
        assertThat(marcos(cobranca)).isEmpty();
        assertThat(total("COBRANCA_ATRASADA")).isZero();
    }

    @Test
    void abaixoDosDiasNadaExcecaoDoAlunoMudaOsDiasOuDesligaERenegociadaNaoConta() throws Exception {
        registrar(admin);
        String regra = ligar(true, 3);
        UUID comExcecao = api.criarAluno(admin, "Bia Fictícia Exceção");
        UUID desligado = api.criarAluno(admin, "Caio Fictício Desligado");
        UUID renegociado = api.criarAluno(admin, "Duda Fictícia Acordo");
        UUID c1 = cobranca(comExcecao, hoje.minusDays(2), 10_000);
        UUID c2 = cobranca(desligado, hoje.minusDays(9), 10_000);
        UUID c3 = cobranca(renegociado, hoje.minusDays(9), 10_000);

        api.put("/alunos/" + desligado + "/regras-de-atencao/" + regra, admin, Map.of("ativa", false), 200);
        renegociar(c3);
        rotina.rodarNa(consultoria, hoje);
        // 2 dias com a regra em 3: nada; o desligado e a renegociada também não.
        assertThat(marcos(c1)).isEmpty();
        assertThat(marcos(c2)).isEmpty();
        assertThat(marcos(c3)).isEmpty();
        assertThat(total("COBRANCA_ATRASADA")).isZero();

        api.put("/alunos/" + comExcecao + "/regras-de-atencao/" + regra, admin, Map.of("ativa", true, "limite", 2), 200);
        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isEqualTo(1);
        assertThat(marcos(c1)).containsExactly("ATRASO_N");
        assertThat(corpos("COBRANCA_ATRASADA")).containsExactly("Bia está com o pagamento atrasado há 2 dias.");
    }

    @Test
    void vaiAoResponsavelComOFinanceiroSenaoAosAdministradores() throws Exception {
        String tokenAdmin = registrar(admin);
        ligar(true, 1);
        JsonNode semFinanceiro = membro(Set.of("ALUNO_LER"));
        JsonNode comFinanceiro = membro(Set.of("ALUNO_LER", "FINANCEIRO_LER"));
        registrar(semFinanceiro);
        String tokenComFinanceiro = registrar(comFinanceiro);

        UUID doSemFinanceiro = api.criarAluno(admin, "Eva Fictícia Um");
        UUID doComFinanceiro = api.criarAluno(admin, "Fabi Fictícia Dois");
        jdbc.update("update aluno set responsavel_id = ? where id = ?", idDe(semFinanceiro), doSemFinanceiro);
        jdbc.update("update aluno set responsavel_id = ? where id = ?", idDe(comFinanceiro), doComFinanceiro);
        cobranca(doSemFinanceiro, hoje.minusDays(3), 10_000);
        cobranca(doComFinanceiro, hoje.minusDays(3), 10_000);

        rotina.rodarNa(consultoria, hoje);
        assertThat(totalDe(semFinanceiro, "COBRANCA_ATRASADA")).isZero();
        assertThat(totalDe(admin, "COBRANCA_ATRASADA")).isEqualTo(1);
        assertThat(totalDe(comFinanceiro, "COBRANCA_ATRASADA")).isEqualTo(1);
        job.rodar();
        assertThat(mensagemPara(tokenAdmin).path("body").asString()).isEqualTo("Eva está com o pagamento atrasado há 3 dias.");
        assertThat(mensagemPara(tokenComFinanceiro).path("body").asString()).isEqualTo("Fabi está com o pagamento atrasado há 3 dias.");

        // Administrador com a preferência desligada não recebe.
        api.put("/eu/preferencias-de-push", admin, Map.of("atencao", false), 200);
        UUID outro = api.criarAluno(admin, "Gabi Fictícia Três");
        jdbc.update("update aluno set responsavel_id = ? where id = ?", idDe(semFinanceiro), outro);
        cobranca(outro, hoje.minusDays(3), 10_000);
        rotina.rodarNa(consultoria, hoje);
        assertThat(totalDe(admin, "COBRANCA_ATRASADA")).isEqualTo(1);
    }

    @Test
    void semQuemRecebaNaoGravaOMarcoEAvisaQuandoPassaAReceber() throws Exception {
        ligar(true, 3);
        UUID aluno = api.criarAluno(admin, "Juca Fictício Sem Token");
        UUID cobranca = cobranca(aluno, hoje.minusDays(4), 10_000);

        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isZero(); // sem token
        assertThat(marcos(cobranca)).isEmpty();
        String token = registrar(admin);
        api.put("/eu/preferencias-de-push", admin, Map.of("atencao", false), 200);
        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isZero(); // preferência desligada
        assertThat(marcos(cobranca)).isEmpty();

        api.put("/eu/preferencias-de-push", admin, Map.of("atencao", true), 200);
        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isEqualTo(1);
        assertThat(rotina.rodarNa(consultoria, hoje).avisos()).isZero();
        assertThat(marcos(cobranca)).containsExactly("ATRASO_N");
        job.rodar();
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo("Juca está com o pagamento atrasado há 4 dias.");
    }

    @Test
    void cadaConsultoriaComASuaRegra() throws Exception {
        JsonNode outra = api.novoTreinador();
        UUID consultoriaDaOutra = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, idDe(outra));
        registrar(admin);
        registrar(outra);
        ligar(true, 1); // só a minha liga
        UUID dela = api.criarAluno(outra, "Helô Fictícia Dela");
        cobranca(outra, consultoriaDaOutra, dela, hoje.minusDays(10), 10_000);

        rotina.rodarNa(consultoriaDaOutra, hoje);
        rotina.rodarNa(consultoria, hoje);
        assertThat(totalDe(outra, "COBRANCA_ATRASADA")).isZero();
        assertThat(totalDe(admin, "COBRANCA_ATRASADA")).isZero();
    }

    @Test
    void pausaAutomaticaAvisaQuemVeOFinanceiroComOPrimeiroNome() throws Exception {
        String token = registrar(admin);
        api.put("/financeiro/lembretes", admin, configDaPausa(10), 200);
        UUID aluno = api.criarAluno(admin, "Iara Fictícia Pausada");
        api.convidarEEntrar(admin, aluno);
        cobranca(aluno, hoje.minusDays(7), 15_000);

        pausa.rodarNa(consultoria, hoje); // o aviso prévio: nada de push
        assertThat(total("ACESSO_PAUSADO")).isZero();
        pausa.rodarNa(consultoria, hoje.plusDays(3));
        pausa.rodarNa(consultoria, hoje.plusDays(4));
        assertThat(jdbc.queryForObject("select acesso_desativado_motivo from aluno where id = ?", String.class, aluno))
                .isEqualTo("ATRASO");
        assertThat(total("ACESSO_PAUSADO")).isEqualTo(1);
        job.rodar();
        JsonNode mensagem = mensagemPara(token);
        assertThat(mensagem.path("title").asString()).isEqualTo("Acesso pausado por atraso");
        assertThat(mensagem.path("body").asString()).isEqualTo("O acesso de Iara foi pausado por atraso no pagamento.");
        assertThat(mensagem.path("data").toString()).isEqualTo("{\"tipo\":\"pausa\"}");
        String textoVisivel = mensagem.path("title").asString() + " " + mensagem.path("body").asString();
        assertThat(textoVisivel).doesNotContain("150").doesNotContain(aluno.toString());
    }

    // ---- apoio ----

    private static UUID idDe(JsonNode quem) {
        return UUID.fromString(quem.path("usuario").path("id").asString());
    }

    private String registrar(JsonNode quem) throws Exception {
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        api.put("/eu/push-token", quem, Map.of("token", token, "plataforma", "ANDROID"), 204);
        return token;
    }

    /** Grava a regra "Pagamento atrasado" (ativa ou não, com N dias); devolve o id dela. */
    private String ligar(boolean ativa, int dias) throws Exception {
        JsonNode atual = api.get("/regras-de-atencao", admin, 200);
        Map<String, Object> regra = new LinkedHashMap<>();
        for (JsonNode r : atual.path("regras")) {
            if ("PAGAMENTO_ATRASADO".equals(r.path("tipo").asString())) {
                regra.put("id", r.path("id").asString());
            }
        }
        regra.put("tipo", "PAGAMENTO_ATRASADO");
        regra.put("ativa", ativa);
        regra.put("limite", dias);
        JsonNode salva = api.put("/regras-de-atencao", admin, Map.of("versao", atual.path("versao").asLong(), "regras", List.of(regra)),
                200);
        return salva.path("regras").get(0).path("id").asString();
    }

    private UUID cobranca(UUID alunoId, LocalDate vencimento, long valorCentavos) throws Exception {
        return cobranca(admin, consultoria, alunoId, vencimento, valorCentavos);
    }

    private UUID cobranca(JsonNode dono, UUID consultoriaId, UUID alunoId, LocalDate vencimento, long valorCentavos) throws Exception {
        api.post("/financeiro/cobrancas-avulsas", dono, Map.of(
                "pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(alunoId.toString()),
                "descricao", "Cobrança fictícia",
                "valorCentavos", valorCentavos,
                "primeiroVencimento", vencimento.toString(),
                "parcelas", 1), 201);
        return jdbc.queryForObject("select id from cobranca_aluno where consultoria_id = ? and aluno_id = ? and vencimento = ? "
                + "order by criado_em desc limit 1", UUID.class, consultoriaId, alunoId, vencimento);
    }

    private void renegociar(UUID cobranca) throws Exception {
        long versao = jdbc.queryForObject("select versao from cobranca_aluno where id = ?", Long.class, cobranca);
        api.post("/cobrancas/renegociar", admin, Map.of("itens", List.of(Map.of("cobrancaId", cobranca.toString(), "versao", versao)),
                "acrescimoCentavos", 0, "descontoCentavos", 0, "parcelas", 1, "primeiroVencimento", hoje.plusDays(10).toString(),
                "pedidoId", UUID.randomUUID().toString(), "motivo", "Acordo fictício"), 201);
    }

    private void lembreteDepoisEnviado(UUID cobranca) {
        jdbc.update("insert into lembrete_cobranca (id, consultoria_id, cobranca_id, tipo, data_prevista, situacao, enviado_em) "
                + "values (gen_random_uuid(), ?, ?, 'DEPOIS', ?, 'ENVIADO', ?)", consultoria, cobranca, hoje.minusDays(1),
                java.sql.Timestamp.from(Instant.now()));
    }

    private static Map<String, Object> configDaPausa(int dias) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("ligado", false);
        corpo.put("diasAntes", 3);
        corpo.put("noDia", true);
        corpo.put("diasDepois", 3);
        corpo.put("atrasoAvisoLigado", false);
        corpo.put("atrasoAvisoDias", 3);
        corpo.put("pausaAutomaticaLigada", true);
        corpo.put("pausaAutomaticaDias", dias);
        return corpo;
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin,
                Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", CatalogoPermissoes.comDependencias(permissoes)), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private List<String> marcos(UUID cobranca) {
        return jdbc.queryForList("select marco from aviso_de_atraso where consultoria_id = ? and cobranca_id = ? order by criado_em",
                String.class, consultoria, cobranca);
    }

    private int total(String tipo) {
        return jdbc.queryForObject("select count(*) from push_envio where consultoria_id = ? and tipo = ?", Integer.class, consultoria,
                tipo);
    }

    private int totalDe(JsonNode quem, String tipo) {
        return jdbc.queryForObject("select count(*) from push_envio where usuario_id = ? and tipo = ?", Integer.class, idDe(quem), tipo);
    }

    private List<String> corpos(String tipo) {
        return jdbc.queryForList("select corpo from push_envio where consultoria_id = ? and tipo = ? and situacao = 'PENDENTE'",
                String.class, consultoria, tipo);
    }

    private JsonNode mensagemPara(String token) throws Exception {
        for (ExpoFalso.Chamada c : EXPO.chamadas()) {
            for (JsonNode m : json.readTree(c.corpo())) {
                if (token.equals(m.path("to").asString())) return m;
            }
        }
        return null;
    }
}
