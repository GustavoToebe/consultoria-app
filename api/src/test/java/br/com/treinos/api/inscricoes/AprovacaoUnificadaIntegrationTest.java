package br.com.treinos.api.inscricoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * "Aprovar aluno" em 1 passo ({@code POST /inscricoes/{id}/aprovar}): numa transação cadastra o aluno (com o WhatsApp), libera o
 * acesso por e-mail, aceita a inscrição, contrata o plano (com a primeira cobrança já paga em {@code PAGO_AGORA}, valor em
 * centavos {@code long}) e envia a anamnese com o link. Permissão no servidor antes de qualquer efeito, recusa desfaz tudo,
 * aprovação repetida é 409 e a resposta é {@code no-store}. Também o WhatsApp que chega ao aluno no aceite normal (D7a).
 * Só dados fictícios.
 */
@AutoConfigureMockMvc
class AprovacaoUnificadaIntegrationTest extends AbstractIntegrationTest {

    /** Valor fictício com centavos de verdade (R$ 189,90): nada de ponto flutuante no caminho. */
    private static final long VALOR_DO_PLANO = 18_990L;
    private static final long VALOR_DIFERENTE = 17_550L;

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;
    private String codigo;
    private String plano;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = consultoriaDe(admin);
        JsonNode atual = api.get("/inscricoes/configuracao", admin, 200);
        Map<String, Object> config = new HashMap<>();
        config.put("aberta", true);
        config.put("versao", atual.path("versao").isNull() ? null : atual.path("versao").asLong());
        codigo = api.put("/inscricoes/configuracao", admin, config, 200).path("codigo").asString();
        plano = criarPlano(admin, VALOR_DO_PLANO).path("id").asString();
    }

    // ---- apoio ----

    private static String usuarioId(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private UUID consultoriaDe(JsonNode login) {
        return banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class, usuarioId(login));
    }

    private JsonNode criarPlano(JsonNode login, long valorCentavos) throws Exception {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", "Plano fictício " + UUID.randomUUID());
        corpo.put("valorCentavos", valorCentavos);
        corpo.put("periodicidade", "MENSAL");
        return api.post("/financeiro/planos", login, corpo, 200);
    }

    private static String whatsappUnico() {
        return "119" + (10_000_000 + ThreadLocalRandom.current().nextInt(89_999_999));
    }

    /** O telefone como a API o guarda: {@code (11) 98765-4321}. */
    private static String formatado(String digitos) {
        return "(" + digitos.substring(0, 2) + ") " + digitos.substring(2, 7) + "-" + digitos.substring(7);
    }

    /** Recebe uma inscrição pelo link padrão (e-mail nulo = sem e-mail) e devolve {id, versao, whatsapp}. */
    private String[] inscricao(String email) throws Exception {
        String whatsapp = whatsappUnico();
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", "Pessoa Fictícia " + UUID.randomUUID());
        corpo.put("whatsapp", whatsapp);
        if (email != null) corpo.put("email", email);
        corpo.put("objetivo", "Objetivo fictício");
        api.post("/publico/inscricoes/" + codigo, null, corpo, 202);
        String id = api.get("/inscricoes?situacao=TODAS&busca=" + whatsapp, admin, 200).path("itens").get(0).path("id").asString();
        return new String[] {id, String.valueOf(api.get("/inscricoes/" + id, admin, 200).path("versao").asLong()), whatsapp};
    }

    private Map<String, Object> aprovar(String[] insc, String modo) {
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("versao", Long.parseLong(insc[1]));
        corpo.put("modoFinanceiro", modo);
        return corpo;
    }

    private String anamnesePublicada() throws Exception {
        String nome = "Anamnese fictícia " + UUID.randomUUID();
        JsonNode q = api.post("/questionarios", admin, Map.of("nome", nome, "origem", "VAZIO", "finalidade", "ANAMNESE"), 200);
        String id = q.path("id").asString();
        Map<String, Object> pergunta = Map.of("id", "queixa", "tipo", "TEXTO", "rotulo", "Conte sobre você.", "obrigatoria", false);
        Map<String, Object> corpo = new HashMap<>();
        corpo.put("nome", nome);
        corpo.put("conteudo", Map.of("instrucoes", List.of(),
                "secoes", List.of(Map.of("uid", "s1", "titulo", "Geral", "perguntas", List.of(pergunta)))));
        corpo.put("versao", q.path("versao").asLong());
        JsonNode salvo = api.put("/questionarios/" + id, admin, corpo, 200);
        api.post("/questionarios/" + id + "/publicar", admin,
                Map.of("versao", salvo.path("versao").asLong(), "confirmarAvisos", false), 200);
        return id;
    }

    private long alunos() {
        Long total = banco.queryForObject("select count(*) from aluno where consultoria_id = ?", Long.class, consultoria);
        return total == null ? 0 : total;
    }

    private long auditorias(String acao) {
        Long total = banco.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = ?", Long.class,
                consultoria, acao);
        return total == null ? 0 : total;
    }

    private List<Map<String, Object>> cobrancas(String alunoId) {
        return banco.queryForList("select situacao, valor_centavos, provedor, forma, pago_em from cobranca_aluno "
                + "where consultoria_id = ? and aluno_id = ?::uuid order by vencimento", consultoria, alunoId);
    }

    private long contratacoes(String alunoId) {
        Long total = banco.queryForObject("select count(*) from contratacao_aluno where consultoria_id = ? and aluno_id = ?::uuid",
                Long.class, consultoria, alunoId);
        return total == null ? 0 : total;
    }

    private JsonNode inscricaoDe(String id) throws Exception {
        return api.get("/inscricoes/" + id, admin, 200);
    }

    private void nadaMudou(String id, long alunosAntes, String situacaoEsperada) throws Exception {
        assertThat(alunos()).isEqualTo(alunosAntes);
        assertThat(inscricaoDe(id).path("situacao").asString()).isEqualTo(situacaoEsperada);
        assertThat(auditorias("INSCRICAO_APROVADA")).isZero();
        assertThat(auditorias("CONTRATACAO_CRIADA")).isZero();
        assertThat(auditorias("PAGAMENTO_MANUAL_REGISTRADO")).isZero();
    }

    private String perfilSemFinanceiro(List<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Sem financeiro " + UUID.randomUUID(),
                "permissoes", permissoes), 200).path("id").asString();
        banco.update("update usuario set perfil_id = ?::uuid where id = ?::uuid", perfil, usuarioId(admin));
        return perfil;
    }

    // ---- PAGO_AGORA ----

    @Test
    void pagoAgoraCriaAlunoAcessoContratacaoECobrancaPagaComValorEmCentavos() throws Exception {
        String email = ApiDeTeste.emailUnico("aprovado");
        String[] insc = inscricao(email);
        String anamnese = anamnesePublicada();
        Map<String, Object> corpo = aprovar(insc, "PAGO_AGORA");
        corpo.put("planoComercialId", plano);
        corpo.put("anamneseQuestionarioId", anamnese);

        JsonNode r = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, corpo, 200);
        assertThat(r.propertyNames()).containsExactlyInAnyOrder("inscricaoId", "alunoId", "whatsapp", "emailDeAcesso",
                "acessoLiberado", "emailEmUso", "contratacaoId", "anamneseId", "anamneseLink", "conviteContingencia", "treino", "acessoAte");
        String alunoId = r.path("alunoId").asString();
        assertThat(r.path("inscricaoId").asString()).isEqualTo(insc[0]);
        assertThat(r.path("whatsapp").asString()).isEqualTo(formatado(insc[2]));
        assertThat(r.path("acessoLiberado").asBoolean()).isTrue();
        assertThat(r.path("emailDeAcesso").asString()).isEqualToIgnoringCase(email);
        assertThat(r.path("emailEmUso").asBoolean()).isFalse();
        assertThat(r.path("conviteContingencia").asBoolean()).isFalse();
        assertThat(r.path("contratacaoId").asString()).isNotBlank();
        assertThat(r.path("anamneseId").asString()).isNotBlank();
        assertThat(r.path("anamneseLink").asString()).contains("/anamnese#codigo=");

        // Aluno com o WhatsApp, acesso por e-mail sem senha e anamnese pendente com o link de uso único guardado só como hash.
        assertThat(api.get("/alunos/" + alunoId, admin, 200).path("telefone").asString()).isEqualTo(formatado(insc[2]));
        assertThat(banco.queryForObject("select u.senha_hash is null from aluno a join usuario u on u.id = a.usuario_id "
                + "where a.id = ?::uuid", Boolean.class, alunoId)).isTrue();
        assertThat(banco.queryForObject("select count(*) from anamnese where aluno_id = ?::uuid and situacao = 'PENDENTE' "
                + "and codigo_publico_hash is not null", Long.class, alunoId)).isEqualTo(1L);

        // Inscrição aceita com o pagamento confirmado (não é cortesia).
        JsonNode aceita = inscricaoDe(insc[0]);
        assertThat(aceita.path("situacao").asString()).isEqualTo("ACEITA");
        assertThat(aceita.path("pagamento").asString()).isEqualTo("CONFIRMADO_MANUAL");
        assertThat(aceita.path("aceitaSemCobranca").asBoolean()).isFalse();
        assertThat(aceita.path("alunoId").asString()).isEqualTo(alunoId);

        // Contratação com o valor do plano em centavos e a primeira cobrança já paga, na hora, pelo servidor.
        JsonNode contratacao = api.get("/alunos/" + alunoId + "/contratacoes", admin, 200).get(0);
        assertThat(contratacao.path("id").asString()).isEqualTo(r.path("contratacaoId").asString());
        assertThat(contratacao.path("planoComercialId").asString()).isEqualTo(plano);
        assertThat(contratacao.path("valorCentavos").asLong()).isEqualTo(VALOR_DO_PLANO);
        List<Map<String, Object>> cobrancas = cobrancas(alunoId);
        assertThat(cobrancas).hasSize(1);
        assertThat(cobrancas.get(0)).containsEntry("situacao", "PAGA").containsEntry("provedor", "MANUAL")
                .containsEntry("valor_centavos", VALOR_DO_PLANO);
        assertThat(cobrancas.get(0).get("pago_em")).hasToString(LocalDate.now(br.com.treinos.api.web.Fuso.BRASILIA).toString());

        // Auditoria completa, uma de cada, com resumo fixo: sem valor, e-mail nem nome.
        for (String acao : List.of("INSCRICAO_APROVADA", "ALUNO_CRIADO", "CONTRATACAO_CRIADA", "PAGAMENTO_MANUAL_REGISTRADO",
                "INSCRICAO_PAGAMENTO_CONFIRMADO", "ANAMNESE_ATRIBUIDA")) {
            assertThat(auditorias(acao)).as(acao).isEqualTo(1);
        }
        String resumos = banco.queryForObject("select string_agg(resumo, ' ') from auditoria where consultoria_id = ?",
                String.class, consultoria);
        assertThat(resumos).doesNotContain("18990", "189,90", email, "Pessoa Fictícia", insc[2], "#codigo=");

        // Aprovar de novo, com a mesma versão: 409 coerente com o aceite, sem criar nada.
        JsonNode repetido = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, corpo, 409);
        assertThat(repetido.path("codigo").asString()).isEqualTo("INSCRICAO_JA_ACEITA");
        assertThat(repetido.path("fieldErrors").path(0).path("message").asString()).isEqualTo(alunoId);
        assertThat(alunos()).isEqualTo(1);
        assertThat(contratacoes(alunoId)).isEqualTo(1);
        assertThat(auditorias("INSCRICAO_APROVADA")).isEqualTo(1);
    }

    @Test
    void valorDiferenteDoPlanoExigeMotivoERecusaDesfazTudo() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("valor"));
        long antes = alunos();
        Map<String, Object> corpo = aprovar(insc, "PAGO_AGORA");
        corpo.put("planoComercialId", plano);
        corpo.put("valorCentavos", VALOR_DIFERENTE);

        JsonNode erro = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, corpo, 422);
        assertThat(erro.path("codigo").asString()).isEqualTo("CONTRATACAO_INVALIDA");
        assertThat(erro.path("fieldErrors").get(0).path("field").asString()).isEqualTo("motivoValor");
        nadaMudou(insc[0], antes, "NOVA");
        assertThat(inscricaoDe(insc[0]).path("pagamento").asString()).isNotEqualTo("CONFIRMADO_MANUAL");

        corpo.put("motivoValor", "Combinado no WhatsApp");
        String alunoId = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, corpo, 200).path("alunoId").asString();
        assertThat(cobrancas(alunoId).get(0)).containsEntry("situacao", "PAGA").containsEntry("valor_centavos", VALOR_DIFERENTE);
        assertThat(api.get("/alunos/" + alunoId + "/contratacoes", admin, 200).get(0).path("valorCentavos").asLong())
                .isEqualTo(VALOR_DIFERENTE);
    }

    @Test
    void pagoAgoraExigePlanoPlanoArquivadoOuDeOutraConsultoriaEVersaoVelhaRecusam() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("recusas"));
        long antes = alunos();

        JsonNode semPlano = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, aprovar(insc, "PAGO_AGORA"), 422);
        assertThat(semPlano.path("codigo").asString()).isEqualTo("APROVACAO_INVALIDA");
        assertThat(semPlano.path("fieldErrors").get(0).path("field").asString()).isEqualTo("planoComercialId");

        JsonNode arquivado = criarPlano(admin, 5_000L);
        api.post("/financeiro/planos/" + arquivado.path("id").asString() + "/arquivar", admin,
                Map.of("versao", arquivado.path("versao").asLong()), 200);
        Map<String, Object> comArquivado = aprovar(insc, "COBRAR_DEPOIS");
        comArquivado.put("planoComercialId", arquivado.path("id").asString());
        assertThat(api.post("/inscricoes/" + insc[0] + "/aprovar", admin, comArquivado, 409).path("codigo").asString())
                .isEqualTo("PLANO_COMERCIAL_ARQUIVADO");

        JsonNode outra = api.novoTreinador();
        Map<String, Object> deOutra = aprovar(insc, "COBRAR_DEPOIS");
        deOutra.put("planoComercialId", criarPlano(outra, 5_000L).path("id").asString());
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, deOutra, 404);

        Map<String, Object> velha = aprovar(insc, "CORTESIA");
        velha.put("versao", Long.parseLong(insc[1]) + 5);
        assertThat(api.post("/inscricoes/" + insc[0] + "/aprovar", admin, velha, 409).path("codigo").asString())
                .isEqualTo("CONFLITO_EDICAO");

        // Inscrição de outra consultoria: 404, como todo recurso dela.
        api.post("/inscricoes/" + insc[0] + "/aprovar", outra, aprovar(insc, "CORTESIA"), 404);
        nadaMudou(insc[0], antes, "NOVA");
    }

    // ---- COBRAR_DEPOIS e CORTESIA ----

    @Test
    void cobrarDepoisContrataComCobrancaEmAbertoESemBaixa() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("depois"));
        Map<String, Object> corpo = aprovar(insc, "COBRAR_DEPOIS");
        corpo.put("planoComercialId", plano);

        JsonNode r = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, corpo, 200);
        String alunoId = r.path("alunoId").asString();
        assertThat(r.path("contratacaoId").asString()).isNotBlank();
        assertThat(r.path("anamneseId").isNull()).isTrue();
        assertThat(r.path("anamneseLink").isNull()).isTrue();
        List<Map<String, Object>> cobrancas = cobrancas(alunoId);
        assertThat(cobrancas).isNotEmpty();
        assertThat(cobrancas).allSatisfy(c -> assertThat(c).containsEntry("situacao", "ABERTA")
                .containsEntry("valor_centavos", VALOR_DO_PLANO));
        JsonNode aceita = inscricaoDe(insc[0]);
        assertThat(aceita.path("situacao").asString()).isEqualTo("ACEITA");
        assertThat(aceita.path("pagamento").asString()).isNotEqualTo("CONFIRMADO_MANUAL");
        assertThat(aceita.path("aceitaSemCobranca").asBoolean()).isFalse();
        assertThat(auditorias("PAGAMENTO_MANUAL_REGISTRADO")).isZero();
        assertThat(auditorias("CONTRATACAO_CRIADA")).isEqualTo(1);
        assertThat(auditorias("INSCRICAO_APROVADA")).isEqualTo(1);
    }

    @Test
    void cobrarDepoisSemPlanoSoAceitaEOAlunoFicaSemContratacao() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("semplano"));
        JsonNode r = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, aprovar(insc, "COBRAR_DEPOIS"), 200);
        assertThat(r.path("contratacaoId").isNull()).isTrue();
        assertThat(contratacoes(r.path("alunoId").asString())).isZero();
        assertThat(cobrancas(r.path("alunoId").asString())).isEmpty();
        assertThat(inscricaoDe(insc[0]).path("situacao").asString()).isEqualTo("ACEITA");
    }

    @Test
    void cortesiaAceitaSemCobrancaEIgnoraPlanoEValor() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("cortesia"));
        Map<String, Object> corpo = aprovar(insc, "CORTESIA");
        corpo.put("planoComercialId", plano);
        corpo.put("valorCentavos", VALOR_DIFERENTE);

        JsonNode r = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, corpo, 200);
        String alunoId = r.path("alunoId").asString();
        assertThat(r.path("contratacaoId").isNull()).isTrue();
        assertThat(contratacoes(alunoId)).isZero();
        assertThat(cobrancas(alunoId)).isEmpty();
        JsonNode aceita = inscricaoDe(insc[0]);
        assertThat(aceita.path("aceitaSemCobranca").asBoolean()).isTrue();
        assertThat(aceita.path("pagamento").asString()).isNotEqualTo("CONFIRMADO_MANUAL");
        assertThat(auditorias("INSCRICAO_APROVADA")).isEqualTo(1);
    }

    @Test
    void cortesiaComPagamentoJaConfirmadoNaInscricaoEConflito() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("jaconfirmada"));
        JsonNode confirmada = api.put("/inscricoes/" + insc[0], admin,
                Map.of("situacao", "NOVA", "pagamento", "CONFIRMADO_MANUAL", "versao", Long.parseLong(insc[1])), 200);
        insc[1] = String.valueOf(confirmada.path("versao").asLong());
        long antes = alunos();
        assertThat(api.post("/inscricoes/" + insc[0] + "/aprovar", admin, aprovar(insc, "CORTESIA"), 409).path("codigo").asString())
                .isEqualTo("PAGAMENTO_JA_CONFIRMADO");
        assertThat(alunos()).isEqualTo(antes);
        // Já confirmado e "cobrar depois": aprova sem mexer no pagamento.
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, aprovar(insc, "COBRAR_DEPOIS"), 200);
        assertThat(inscricaoDe(insc[0]).path("pagamento").asString()).isEqualTo("CONFIRMADO_MANUAL");
    }

    // ---- Permissões no servidor, antes de qualquer efeito ----

    @Test
    void semFinanceiroAlterarOPagamentoEOPlanoSaoNegadosENadaMuda() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("semfin"));
        long antes = alunos();
        perfilSemFinanceiro(List.of("INSCRICAO_LER", "INSCRICAO_ALTERAR", "ALUNO_LER", "ALUNO_ALTERAR"));

        Map<String, Object> pago = aprovar(insc, "PAGO_AGORA");
        pago.put("planoComercialId", plano);
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, pago, 403);
        Map<String, Object> depois = aprovar(insc, "COBRAR_DEPOIS");
        depois.put("planoComercialId", plano);
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, depois, 403);
        // PAGO_AGORA sem plano também é 403: a permissão vem antes de conferir o corpo.
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, aprovar(insc, "PAGO_AGORA"), 403);
        nadaMudou(insc[0], antes, "NOVA");
        assertThat(inscricaoDe(insc[0]).path("pagamento").asString()).isNotEqualTo("CONFIRMADO_MANUAL");

        // Sem dinheiro no pedido, a mesma pessoa aprova: cortesia e "cobrar depois" sem plano não pedem o Financeiro.
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, aprovar(insc, "CORTESIA"), 200);
    }

    @Test
    void anamneseExigeAsTresPermissoesDaAnamneseENadaMudaSemElas() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("semanamnese"));
        String anamnese = anamnesePublicada();
        long antes = alunos();
        perfilSemFinanceiro(List.of("INSCRICAO_LER", "INSCRICAO_ALTERAR", "ALUNO_LER", "ALUNO_ALTERAR", "ALUNO_SENSIVEL_LER", "ANAMNESE_LER"));

        Map<String, Object> corpo = aprovar(insc, "CORTESIA");
        corpo.put("anamneseQuestionarioId", anamnese);
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, corpo, 403);
        nadaMudou(insc[0], antes, "NOVA");
    }

    @Test
    void semAsPermissoesDaRotaE403EQuestionarioDeOutraConsultoriaE404() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("rota"));
        JsonNode outra = api.novoTreinador();
        JsonNode deOutra = api.post("/questionarios", outra, Map.of("nome", "Anamnese alheia " + UUID.randomUUID(),
                "origem", "VAZIO", "finalidade", "ANAMNESE"), 200);
        Map<String, Object> corpo = aprovar(insc, "CORTESIA");
        corpo.put("anamneseQuestionarioId", deOutra.path("id").asString());
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, corpo, 404);
        assertThat(inscricaoDe(insc[0]).path("situacao").asString()).isEqualTo("NOVA");

        perfilSemFinanceiro(List.of("INSCRICAO_LER", "INSCRICAO_ALTERAR"));
        api.post("/inscricoes/" + insc[0] + "/aprovar", admin, aprovar(insc, "CORTESIA"), 403);
    }

    // ---- E-mail de acesso, WhatsApp e resposta ----

    @Test
    void emailEmUsoSalvaOAlunoSemAcessoEAvisaParaUsarOConvite() throws Exception {
        String emailDoTreinador = banco.queryForObject("select email from usuario where id = ?::uuid", String.class, usuarioId(admin));
        String[] insc = inscricao(emailDoTreinador);

        JsonNode r = api.post("/inscricoes/" + insc[0] + "/aprovar", admin, aprovar(insc, "CORTESIA"), 200);
        assertThat(r.path("acessoLiberado").asBoolean()).isFalse();
        assertThat(r.path("emailEmUso").asBoolean()).isTrue();
        assertThat(r.path("conviteContingencia").asBoolean()).isTrue();
        assertThat(r.path("emailDeAcesso").isNull()).isTrue();
        // A ficha não se perde: aluno criado, inscrição aceita, WhatsApp guardado.
        assertThat(inscricaoDe(insc[0]).path("alunoId").asString()).isEqualTo(r.path("alunoId").asString());
        assertThat(api.get("/alunos/" + r.path("alunoId").asString(), admin, 200).path("telefone").asString())
                .isEqualTo(formatado(insc[2]));
    }

    @Test
    void semEmailNaoLiberaAcessoMasInformarOEmailNaAprovacaoLibera() throws Exception {
        String[] sem = inscricao(null);
        JsonNode r = api.post("/inscricoes/" + sem[0] + "/aprovar", admin, aprovar(sem, "CORTESIA"), 200);
        assertThat(r.path("acessoLiberado").asBoolean()).isFalse();
        assertThat(r.path("emailEmUso").asBoolean()).as("sem e-mail informado não há e-mail em uso").isFalse();
        assertThat(r.path("conviteContingencia").asBoolean()).isTrue();
        assertThat(r.path("emailDeAcesso").isNull()).isTrue();

        String[] outra = inscricao(null);
        String email = ApiDeTeste.emailUnico("informado");
        Map<String, Object> corpo = aprovar(outra, "CORTESIA");
        corpo.put("email", email);
        JsonNode liberado = api.post("/inscricoes/" + outra[0] + "/aprovar", admin, corpo, 200);
        assertThat(liberado.path("acessoLiberado").asBoolean()).isTrue();
        assertThat(liberado.path("emailDeAcesso").asString()).isEqualToIgnoringCase(email);
        assertThat(liberado.path("conviteContingencia").asBoolean()).isFalse();
    }

    @Test
    void emailDeAlunoQueJaExisteDa409ComAFichaENadaMuda() throws Exception {
        String email = ApiDeTeste.emailUnico("duplicado");
        String[] primeira = inscricao(email);
        String alunoId = api.post("/inscricoes/" + primeira[0] + "/aprovar", admin, aprovar(primeira, "CORTESIA"), 200)
                .path("alunoId").asString();
        String[] segunda = inscricao(email);
        long antes = alunos();

        JsonNode erro = api.post("/inscricoes/" + segunda[0] + "/aprovar", admin, aprovar(segunda, "CORTESIA"), 409);
        assertThat(erro.path("codigo").asString()).isEqualTo("ALUNO_JA_EXISTE");
        assertThat(erro.path("fieldErrors").path(0).path("message").asString()).isEqualTo(alunoId);
        assertThat(alunos()).isEqualTo(antes);
        assertThat(inscricaoDe(segunda[0]).path("situacao").asString()).isEqualTo("NOVA");
    }

    @Test
    void aRespostaDaAprovacaoNaoPodeSerGuardadaEmCache() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("nostore"));
        var resposta = mvc.perform(MockMvcRequestBuilders.post("/inscricoes/" + insc[0] + "/aprovar")
                        .header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(admin))
                        .contentType("application/json").content(json.writeValueAsString(aprovar(insc, "CORTESIA"))))
                .andReturn().getResponse();
        assertThat(resposta.getStatus()).isEqualTo(200);
        assertThat(resposta.getHeader(HttpHeaders.CACHE_CONTROL)).contains("no-store");
    }

    @Test
    void oWhatsappTambemChegaAoAlunoNoAceiteNormal() throws Exception {
        String[] insc = inscricao(ApiDeTeste.emailUnico("aceite"));
        JsonNode aceite = api.post("/inscricoes/" + insc[0] + "/aceitar", admin,
                Map.of("convidar", false, "versao", Long.parseLong(insc[1]), "semCobranca", true), 200);
        assertThat(api.get("/alunos/" + aceite.path("alunoId").asString(), admin, 200).path("telefone").asString())
                .isEqualTo(formatado(insc[2]));
    }
}
