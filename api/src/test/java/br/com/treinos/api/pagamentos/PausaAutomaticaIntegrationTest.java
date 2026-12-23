package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.atencao.RegrasDeAtencaoService;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.equipe.CatalogoPermissoes;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Pausa automática por atraso (opção da consultoria, desligada por padrão; plano {@code inadimplencia}, D2): a configuração em
 * {@code /financeiro/lembretes} (faixas, 422, 409, auditoria), a exceção por aluno ({@code PUT /alunos/{id}/pausa-automatica}), o
 * aviso prévio (uma vez por cobrança, e-mail ao responsável ou ao aluno mesmo com os lembretes desligados, {@code avisoDePausa} no
 * "Meu plano"), a pausa só depois do aviso gravado em dia anterior, quem fica de fora (exceção, já pausado ou desativado, inativo,
 * sem acesso), a reativação ao pagar e o isolamento entre consultorias. A rotina é chamada à mão ({@code agendada: false}) com o
 * "hoje" do cenário. Só dados fictícios; cada consulta filtra pelo id do teste.
 */
@AutoConfigureMockMvc
class PausaAutomaticaIntegrationTest extends AbstractIntegrationTest {

    private static final String ROTA = "/financeiro/lembretes";
    private static final String RESUMO_PAUSA = "Pausou o acesso do aluno automaticamente por atraso.";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PausaAutomaticaDeAcesso rotina;
    @Autowired private ContaLocalRepositorio contas;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoriaId;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoriaId = consultoriaDe(admin);
    }

    // ---- configuração ----

    @Test
    void configuracaoPadraoFaixasVersaoEAuditoria() throws Exception {
        JsonNode padrao = api.get(ROTA, admin, 200);
        assertThat(padrao.get("atrasoAvisoLigado").asBoolean()).isFalse();
        assertThat(padrao.get("atrasoAvisoDias").asInt()).isEqualTo(3);
        assertThat(padrao.get("pausaAutomaticaLigada").asBoolean()).isFalse();
        assertThat(padrao.get("pausaAutomaticaDias").asInt()).isEqualTo(10);

        JsonNode baixo = api.put(ROTA, admin, config(true, 0, true, 2, null), 422);
        assertThat(baixo.get("codigo").asString()).isEqualTo("LEMBRETES_INVALIDOS");
        assertThat(campos(baixo)).containsExactlyInAnyOrder("atrasoAvisoDias", "pausaAutomaticaDias");
        assertThat(campos(api.put(ROTA, admin, config(true, 61, true, 61, null), 422)))
                .containsExactlyInAnyOrder("atrasoAvisoDias", "pausaAutomaticaDias");
        // Sem os campos novos (app já instalado) o corpo vale e mantém o gravado: ClienteAntigoDoAppIntegrationTest.
        assertThat(auditorias("LEMBRETES_DE_COBRANCA_CONFIGURADOS")).isZero();

        JsonNode criada = api.put(ROTA, admin, config(true, 5, true, 12, null), 200);
        assertThat(criada.get("atrasoAvisoLigado").asBoolean()).isTrue();
        assertThat(criada.get("atrasoAvisoDias").asInt()).isEqualTo(5);
        assertThat(criada.get("pausaAutomaticaLigada").asBoolean()).isTrue();
        assertThat(criada.get("pausaAutomaticaDias").asInt()).isEqualTo(12);
        long versao = criada.get("versao").asLong();
        assertThat(auditorias("LEMBRETES_DE_COBRANCA_CONFIGURADOS")).isEqualTo(1);

        api.put(ROTA, admin, config(false, 5, false, 12, null), 409);
        api.put(ROTA, admin, config(false, 5, false, 12, versao + 1), 409);
        // Igual ao gravado: 200 sem auditoria; só a pausa mudou: audita, com o resumo fixo (sem números).
        api.put(ROTA, admin, config(true, 5, true, 12, versao), 200);
        assertThat(auditorias("LEMBRETES_DE_COBRANCA_CONFIGURADOS")).isEqualTo(1);
        JsonNode desligada = api.put(ROTA, admin, config(true, 5, false, 12, versao), 200);
        assertThat(desligada.get("pausaAutomaticaLigada").asBoolean()).isFalse();
        assertThat(resumos("LEMBRETES_DE_COBRANCA_CONFIGURADOS")).containsOnly("Configurou os lembretes de cobrança.");
        assertThat(api.get(ROTA, admin, 200).get("pausaAutomaticaLigada").asBoolean()).isFalse();
    }

    @Test
    void mudarOAvisoDeAtrasoExigeAPermissaoDasRegrasDeAtencao() throws Exception {
        JsonNode financeiro = membro(Set.of("FINANCEIRO_ALTERAR"));
        api.put(ROTA, financeiro, config(true, 5, false, 10, null), 403);
        // O resto do cartão segue só com o financeiro (o aviso vai igual ao gravado).
        long versao = api.put(ROTA, financeiro, config(false, 3, true, 12, null), 200).get("versao").asLong();

        JsonNode comRegras = membro(Set.of("FINANCEIRO_ALTERAR", "REGRA_ATENCAO_ALTERAR"));
        assertThat(api.put(ROTA, comRegras, config(true, 5, true, 12, versao), 200).get("atrasoAvisoLigado").asBoolean()).isTrue();
    }

    @Test
    void oAvisoDeAtrasoNaoPassaDoTetoDeRegras() throws Exception {
        for (int i = 0; i < RegrasDeAtencaoService.TETO; i++) {
            jdbc.update("insert into regra_de_atencao (id, consultoria_id, tipo, pergunta_id) values (gen_random_uuid(), ?, 'SIM', ?)",
                    consultoriaId, "pergunta-" + i);
        }

        JsonNode erro = api.put(ROTA, admin, config(true, 3, false, 10, null), 422);
        assertThat(erro.get("codigo").asString()).isEqualTo("REGRA_INVALIDA");
        assertThat(erro.get("message").asString()).contains("50 regras");
        assertThat(campos(erro)).containsExactly("atrasoAvisoDias");
        assertThat(api.get(ROTA, admin, 200).get("atrasoAvisoLigado").asBoolean()).isFalse();
    }

    // ---- exceção por aluno ----

    @Test
    void excecaoPorAlunoPermissaoIsolamentoAnonimizadoEAuditoria() throws Exception {
        UUID alunoId = api.criarAluno(admin, "Aluno Exceção Fictício");
        long versao = api.get("/alunos/" + alunoId, admin, 200).get("versao").asLong();
        assertThat(api.get("/alunos/" + alunoId, admin, 200).get("pausaAutomaticaNunca").asBoolean()).isFalse();

        JsonNode leitor = membro(Set.of("ALUNO_LER", "FINANCEIRO_LER"));
        api.put("/alunos/" + alunoId + "/pausa-automatica", leitor, Map.of("nunca", true), 403);
        api.put("/alunos/" + alunoId + "/pausa-automatica", api.novoTreinador(), Map.of("nunca", true), 404);
        api.put("/alunos/" + alunoId + "/pausa-automatica", admin, Map.of(), 400);

        JsonNode marcado = api.put("/alunos/" + alunoId + "/pausa-automatica", admin, Map.of("nunca", true), 200);
        assertThat(marcado.get("pausaAutomaticaNunca").asBoolean()).isTrue();
        assertThat(marcado.get("versao").asLong()).isEqualTo(versao); // update dirigido: a versão do cadastro não sobe
        assertThat(api.get("/alunos/" + alunoId, leitor, 200).get("pausaAutomaticaNunca").asBoolean()).isTrue();
        // Sem FINANCEIRO_LER o campo nem vem (como o ATRASO, mascarado para quem não vê o Financeiro).
        assertThat(api.get("/alunos/" + alunoId, membro(Set.of("ALUNO_LER")), 200).has("pausaAutomaticaNunca")).isFalse();

        api.put("/alunos/" + alunoId + "/pausa-automatica", admin, Map.of("nunca", true), 200);
        assertThat(auditorias("ALUNO_PAUSA_AUTOMATICA_ALTERADA", alunoId)).isEqualTo(1);
        assertThat(api.put("/alunos/" + alunoId + "/pausa-automatica", admin, Map.of("nunca", false), 200)
                .get("pausaAutomaticaNunca").asBoolean()).isFalse();
        assertThat(resumos("ALUNO_PAUSA_AUTOMATICA_ALTERADA", alunoId))
                .containsExactly("Alterou a pausa automática por atraso do aluno.", "Alterou a pausa automática por atraso do aluno.");

        api.patch("/alunos/" + alunoId + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", admin, Map.of("nomeConfirmado", "Aluno Exceção Fictício"), 200);
        assertThat(api.put("/alunos/" + alunoId + "/pausa-automatica", admin, Map.of("nunca", true), 409)
                .get("codigo").asString()).isEqualTo("ALUNO_ANONIMIZADO");
    }

    // ---- a rotina ----

    @Test
    void desligadaNadaMudaMesmoComAtrasoLongo() throws Exception {
        UUID alunoId = alunoComAcesso("Aluno Desligada Fictício", null);
        UUID cobranca = cobranca(alunoId, hoje.minusDays(40), 10_000);
        avisoNaMao(cobranca, alunoId, hoje.minusDays(5));

        rotina.rodarNa(consultoriaId, hoje); // sem linha de configuração
        api.put(ROTA, admin, config(true, 3, false, 3, null), 200);
        rotina.rodarNa(consultoriaId, hoje); // linha com a pausa desligada

        assertThat(motivo(alunoId)).isNull();
        assertThat(marcos(cobranca)).containsExactly("PAUSA_AVISO_PREVIO");
    }

    @Test
    void avisaUmaVezEPausaNoLimiteEReativaAoPagar() throws Exception {
        ligar(10);
        String email = ApiDeTeste.emailUnico("aluno-pausa");
        UUID alunoId = alunoComAcesso("Aluno Pausa Fictício", email);
        JsonNode sessao = sessaoDoAluno;
        UUID cobranca = cobranca(alunoId, hoje.minusDays(7), 15_000); // caso normal: limite em hoje + 3, aviso hoje

        // Antes da janela do aviso (faltam 4 dias): nada.
        rotina.rodarNa(consultoriaId, hoje.minusDays(1));
        assertThat(marcos(cobranca)).isEmpty();

        rotina.rodarNa(consultoriaId, hoje);
        rotina.rodarNa(consultoriaId, hoje);
        rotina.rodarNa(consultoriaId, hoje.plusDays(1));
        rotina.rodarNa(consultoriaId, hoje.plusDays(2));
        assertThat(marcos(cobranca)).containsExactly("PAUSA_AVISO_PREVIO");
        List<EnviadorDeEmail.Mensagem> enviados = EmailDeTeste.para(email);
        assertThat(enviados).hasSize(1);
        assertThat(enviados.get(0).texto()).contains("Seu acesso será pausado em 3 dias se a cobrança de R$ 150,00 não for paga.")
                .doesNotContain("token");
        assertThat(motivo(alunoId)).isNull();

        JsonNode aviso = api.get("/aluno/financeiro", sessao, 200).get("avisoDePausa");
        assertThat(aviso.get("pausaEm").asString()).isEqualTo(hoje.plusDays(3).toString());
        assertThat(aviso.get("diasRestantes").asInt()).isEqualTo(3);
        assertThat(aviso.get("valorCentavos").asLong()).isEqualTo(15_000);

        // No limite: pausa pelo mesmo caminho da manual (ATRASO), grava o marco e audita como o Sistema.
        rotina.rodarNa(consultoriaId, hoje.plusDays(3));
        assertThat(motivo(alunoId)).isEqualTo("ATRASO");
        assertThat(marcos(cobranca)).containsExactlyInAnyOrder("PAUSA_AVISO_PREVIO", "PAUSA_APLICADA");
        assertThat(resumos("ALUNO_ACESSO_PAUSADO_AUTOMATICAMENTE", alunoId)).containsExactly(RESUMO_PAUSA);
        assertThat(jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and entidade_id = ? "
                + "and acao = 'ALUNO_ACESSO_PAUSADO_AUTOMATICAMENTE' and usuario_id is null", Integer.class, consultoriaId, alunoId))
                .isEqualTo(1);
        assertThat(api.get("/aluno/painel", sessao, 403).get("codigo").asString()).isEqualTo("ACESSO_PAUSADO_POR_ATRASO");
        assertThat(api.get("/aluno/financeiro", sessao, 200).get("avisoDePausa").isNull()).isTrue();
        assertThat(EmailDeTeste.para(email)).hasSize(1);

        // Pagar reativa sozinho (a reativação de PagamentosDoAluno vale também para a pausa automática).
        JsonNode lida = api.get("/alunos/" + alunoId + "/cobrancas", admin, 200).get(0);
        api.post("/cobrancas/" + cobranca + "/baixa-manual", admin,
                Map.of("data", hoje.toString(), "forma", "PIX_DIRETO", "versao", lida.get("versao").asLong()), 200);
        assertThat(motivo(alunoId)).isNull();
        assertThat(auditorias("ALUNO_ACESSO_REATIVADO_AUTOMATICAMENTE", alunoId)).isEqualTo(1);
        api.get("/aluno/painel", sessao, 200);
        rotina.rodarNa(consultoriaId, hoje.plusDays(4));
        assertThat(motivo(alunoId)).isNull();
    }

    @Test
    void ligadaComAtrasoJaAcimaDoLimiteAvisaEPausaTresDiasDepoisSemRepausar() throws Exception {
        ligar(10);
        String email = ApiDeTeste.emailUnico("aluno-tarde");
        UUID alunoId = alunoComAcesso("Aluno Tarde Fictício", email);
        JsonNode sessao = sessaoDoAluno;
        UUID cobranca = cobranca(alunoId, hoje.minusDays(12), 10_000); // o limite foi há 2 dias

        // Antes da rodada, o "Meu plano" já conta de hoje: "em 3 dias".
        JsonNode antes = api.get("/aluno/financeiro", sessao, 200).get("avisoDePausa");
        assertThat(antes.get("pausaEm").asString()).isEqualTo(hoje.plusDays(3).toString());
        assertThat(antes.get("diasRestantes").asInt()).isEqualTo(3);

        // Dia 0: avisa (nunca pausa sem aviso em dia anterior).
        rotina.rodarNa(consultoriaId, hoje);
        assertThat(motivo(alunoId)).isNull();
        assertThat(marcos(cobranca)).containsExactly("PAUSA_AVISO_PREVIO");
        assertThat(EmailDeTeste.para(email)).singleElement()
                .satisfies(m -> assertThat(m.texto()).contains("Seu acesso será pausado em 3 dias"));
        JsonNode depois = api.get("/aluno/financeiro", sessao, 200).get("avisoDePausa");
        assertThat(depois.get("pausaEm").asString()).isEqualTo(hoje.plusDays(3).toString());
        assertThat(depois.get("diasRestantes").asInt()).isEqualTo(3);

        // Dias 1 e 2: ainda não; dia 3: pausa.
        rotina.rodarNa(consultoriaId, hoje.plusDays(1));
        rotina.rodarNa(consultoriaId, hoje.plusDays(2));
        assertThat(motivo(alunoId)).isNull();
        rotina.rodarNa(consultoriaId, hoje.plusDays(3));
        assertThat(motivo(alunoId)).isEqualTo("ATRASO");
        assertThat(EmailDeTeste.para(email)).hasSize(1);

        // O treinador reativa à mão: a rotina não desfaz no dia seguinte pela mesma cobrança.
        api.post("/alunos/" + alunoId + "/reativar-acesso", admin, null, 200);
        rotina.rodarNa(consultoriaId, hoje.plusDays(4));
        assertThat(motivo(alunoId)).isNull();
        assertThat(auditorias("ALUNO_ACESSO_PAUSADO_AUTOMATICAMENTE", alunoId)).isEqualTo(1);
    }

    @Test
    void avisoDeHojeNuncaPausaHoje() throws Exception {
        ligar(10);
        UUID alunoId = alunoComAcesso("Aluno Aviso Hoje Fictício", null);
        UUID cobranca = cobranca(alunoId, hoje.minusDays(20), 10_000);
        avisoNaMao(cobranca, alunoId, hoje);
        rotina.rodarNa(consultoriaId, hoje);
        assertThat(motivo(alunoId)).isNull();
        jdbc.update("update aviso_de_atraso set criado_em = now() - interval '3 days' where cobranca_id = ?", cobranca);
        rotina.rodarNa(consultoriaId, hoje);
        assertThat(motivo(alunoId)).isEqualTo("ATRASO");
    }

    @Test
    void excecaoJaDesativadoInativoESemAcessoFicamDeFora() throws Exception {
        ligar(3);
        UUID nunca = alunoComAcesso("Aluno Nunca Fictício", null);
        api.put("/alunos/" + nunca + "/pausa-automatica", admin, Map.of("nunca", true), 200);
        UUID manual = alunoComAcesso("Aluno Manual Fictício", null);
        api.post("/alunos/" + manual + "/acesso/desativar", admin, null, 200);
        UUID inativo = alunoComAcesso("Aluno Inativo Fictício", null);
        UUID semAcesso = api.criarAluno(admin, "Aluno Sem Acesso Fictício");
        UUID controle = alunoComAcesso("Aluno Controle Fictício", null);
        List<UUID> cobrancas = new ArrayList<>();
        for (UUID aluno : List.of(nunca, manual, inativo, semAcesso, controle)) {
            UUID c = cobranca(aluno, hoje.minusDays(10), 10_000);
            avisoNaMao(c, aluno, hoje.minusDays(3));
            cobrancas.add(c);
        }
        api.patch("/alunos/" + inativo + "/situacao", admin, Map.of("ativo", false), 200);
        // Na janela do aviso prévio a exceção também não ganha aviso (nem marco, nem e-mail).
        String emailDaExcecao = ApiDeTeste.emailUnico("nunca");
        UUID nuncaNaJanela = alunoComAcesso("Aluno Nunca Janela Fictício", emailDaExcecao);
        api.put("/alunos/" + nuncaNaJanela + "/pausa-automatica", admin, Map.of("nunca", true), 200);
        UUID cobrancaNaJanela = cobranca(nuncaNaJanela, hoje.minusDays(1), 10_000);

        rotina.rodarNa(consultoriaId, hoje);

        assertThat(motivo(nunca)).isNull();
        assertThat(motivo(manual)).isEqualTo("MANUAL");
        assertThat(motivo(inativo)).isNull();
        assertThat(motivo(semAcesso)).isNull();
        assertThat(motivo(controle)).isEqualTo("ATRASO");
        for (int i = 0; i < 4; i++) {
            assertThat(marcos(cobrancas.get(i))).containsExactly("PAUSA_AVISO_PREVIO");
        }
        assertThat(marcos(cobrancaNaJanela)).isEmpty();
        assertThat(EmailDeTeste.para(emailDaExcecao)).isEmpty();
        assertThat(motivo(nuncaNaJanela)).isNull();
    }

    @Test
    void responsavelRecebeOAvisoMesmoComLembretesDesligados() throws Exception {
        ligar(5);
        String doAluno = ApiDeTeste.emailUnico("aluno-resp");
        String doResponsavel = ApiDeTeste.emailUnico("responsavel");
        UUID alunoId = alunoComAcesso("Aluno Responsável Fictício", doAluno);
        api.put("/aluno/lembretes-de-cobranca", sessaoDoAluno, Map.of("receber", false), 200);
        api.put("/alunos/" + alunoId + "/responsavel-financeiro", admin,
                Map.of("nome", "Responsável Fictício", "email", doResponsavel), 200);
        UUID cobranca = cobranca(alunoId, hoje.minusDays(3), 9_990); // limite em hoje + 2, pausa efetiva em hoje + 3

        rotina.rodarNa(consultoriaId, hoje);

        assertThat(marcos(cobranca)).containsExactly("PAUSA_AVISO_PREVIO");
        assertThat(EmailDeTeste.para(doAluno)).isEmpty();
        assertThat(EmailDeTeste.para(doResponsavel)).singleElement()
                .satisfies(m -> assertThat(m.texto()).contains("pausado em 3 dias").contains("R$ 99,90"));
    }

    @Test
    void semEmailNoCadastroOAvisoVaiAoDeLoginComoOLembrete() throws Exception {
        ligar(5);
        UUID alunoId = alunoComAcesso("Aluno Só Login Fictício", null);
        String deLogin = jdbc.queryForObject("select u.email from usuario u join aluno a on a.usuario_id = u.id where a.id = ?",
                String.class, alunoId);
        UUID cobranca = cobranca(alunoId, hoje.minusDays(3), 5_000);

        rotina.rodarNa(consultoriaId, hoje);

        assertThat(marcos(cobranca)).containsExactly("PAUSA_AVISO_PREVIO");
        assertThat(EmailDeTeste.para(deLogin)).singleElement()
                .satisfies(m -> assertThat(m.texto()).contains("pausado em 3 dias"));
    }

    @Test
    void cadaConsultoriaComASuaOpcao() throws Exception {
        ligar(3);
        UUID daqui = alunoComAcesso("Aluno Daqui Fictício", null);
        UUID cobrancaDaqui = cobranca(daqui, hoje.minusDays(5), 10_000);
        avisoNaMao(cobrancaDaqui, daqui, hoje.minusDays(3));

        JsonNode outroAdmin = api.novoTreinador();
        UUID outraConsultoria = consultoriaDe(outroAdmin);
        JsonNode meu = admin;
        UUID minhaConsultoria = consultoriaId;
        admin = outroAdmin;
        consultoriaId = outraConsultoria;
        UUID dali = alunoComAcesso("Aluno Dali Fictício", null);
        UUID cobrancaDali = cobranca(dali, hoje.minusDays(5), 10_000);
        avisoNaMao(cobrancaDali, dali, hoje.minusDays(3));
        admin = meu;
        consultoriaId = minhaConsultoria;

        rotina.rodarNa(minhaConsultoria, hoje);
        rotina.rodarNa(outraConsultoria, hoje); // a outra não ligou a opção

        assertThat(motivo(daqui)).isEqualTo("ATRASO");
        assertThat(motivo(dali)).isNull();
        assertThat(marcos(cobrancaDali)).containsExactly("PAUSA_AVISO_PREVIO");
    }

    @Test
    void testeGratisEncerradoNaoAvisaNemPausa() throws Exception {
        ligar(5);
        String email = ApiDeTeste.emailUnico("aluno-teste-encerrado");
        UUID alunoId = alunoComAcesso("Aluno Teste Encerrado Fictício", email);
        UUID cobranca = cobranca(alunoId, hoje.minusDays(3), 10_000);
        contas.gravarDireitos(new DireitosLocais(consultoriaId, null, 1, "TRIAL", true, null, hoje.minusDays(1),
                "TESTE", "Teste", Map.of(), List.of(), Instant.now()));

        rotina.rodarNa(consultoriaId, hoje);

        assertThat(marcos(cobranca)).isEmpty();
        assertThat(EmailDeTeste.para(email)).isEmpty();
        assertThat(motivo(alunoId)).isNull();
    }

    // ---- aviso vencido e vencimento empurrado ----

    @Test
    void vencimentoEmpurradoDepoisDoAvisoAvisaDeNovoAntesDePausar() throws Exception {
        ligar(10);
        String email = ApiDeTeste.emailUnico("aluno-empurrado");
        UUID alunoId = alunoComAcesso("Aluno Empurrado Fictício", email);
        UUID cobranca = cobranca(alunoId, hoje.minusDays(7), 10_000); // limite em hoje + 3: aviso hoje
        rotina.rodarNa(consultoriaId, hoje);
        assertThat(EmailDeTeste.para(email)).hasSize(1);

        // O treinador empurra o vencimento para hoje + 5: o limite novo é hoje + 15 e o aviso de hoje não vale para ele.
        JsonNode lida = api.get("/alunos/" + alunoId + "/cobrancas", admin, 200).get(0);
        api.post("/cobrancas/" + cobranca + "/vencimento", admin,
                Map.of("vencimento", hoje.plusDays(5).toString(), "versao", lida.get("versao").asLong()), 200);
        rotina.rodarNa(consultoriaId, hoje.plusDays(3)); // o limite antigo: nem vencida está
        assertThat(motivo(alunoId)).isNull();

        // No limite novo, sem aviso que valha: avisa de novo (marco refeito, e-mail) e não pausa.
        rotina.rodarNa(consultoriaId, hoje.plusDays(15));
        assertThat(motivo(alunoId)).isNull();
        assertThat(marcos(cobranca)).containsExactly("PAUSA_AVISO_PREVIO");
        assertThat(EmailDeTeste.para(email)).hasSize(2);
        marcarAvisoEm(cobranca, hoje.plusDays(15)); // o marco nasce com o relógio real; o cenário anda no "hoje" da rodada

        rotina.rodarNa(consultoriaId, hoje.plusDays(17));
        assertThat(motivo(alunoId)).isNull();
        rotina.rodarNa(consultoriaId, hoje.plusDays(18));
        assertThat(motivo(alunoId)).isEqualTo("ATRASO");
        assertThat(EmailDeTeste.para(email)).hasSize(2);
    }

    @Test
    void avisoAntigoDeUmaPausaQueFicouParadaVenceEAvisaDeNovo() throws Exception {
        ligar(10);
        String email = ApiDeTeste.emailUnico("aluno-parado");
        UUID alunoId = alunoComAcesso("Aluno Parado Fictício", email);
        JsonNode sessao = sessaoDoAluno;
        UUID cobranca = cobranca(alunoId, hoje.minusDays(20), 12_000);
        // Avisado no prazo (limite em hoje - 10), mas a opção ficou desligada até hoje: a pausa efetiva passou há dias.
        avisoNaMao(cobranca, alunoId, hoje.minusDays(13));

        JsonNode antes = api.get("/aluno/financeiro", sessao, 200).get("avisoDePausa");
        assertThat(antes.get("pausaEm").asString()).isEqualTo(hoje.plusDays(3).toString());

        rotina.rodarNa(consultoriaId, hoje);
        assertThat(motivo(alunoId)).as("nunca pausa por um aviso vencido").isNull();
        assertThat(marcos(cobranca)).containsExactly("PAUSA_AVISO_PREVIO");
        assertThat(jdbc.queryForObject("select (criado_em at time zone 'America/Sao_Paulo')::date from aviso_de_atraso "
                + "where cobranca_id = ?", LocalDate.class, cobranca)).isEqualTo(hoje);
        assertThat(EmailDeTeste.para(email)).singleElement()
                .satisfies(m -> assertThat(m.texto()).contains("Seu acesso será pausado em 3 dias"));

        rotina.rodarNa(consultoriaId, hoje.plusDays(2));
        assertThat(motivo(alunoId)).isNull();
        rotina.rodarNa(consultoriaId, hoje.plusDays(3));
        assertThat(motivo(alunoId)).isEqualTo("ATRASO");

        // Reativado à mão: esta cobrança não pausa nem avisa de novo, mesmo com o aviso vencido.
        api.post("/alunos/" + alunoId + "/reativar-acesso", admin, null, 200);
        marcarAvisoEm(cobranca, hoje.minusDays(10));
        assertThat(api.get("/aluno/financeiro", sessao, 200).get("avisoDePausa").isNull()).isTrue();
        rotina.rodarNa(consultoriaId, hoje.plusDays(10));
        assertThat(motivo(alunoId)).isNull();
        assertThat(marcos(cobranca)).containsExactlyInAnyOrder("PAUSA_AVISO_PREVIO", "PAUSA_APLICADA");
        assertThat(EmailDeTeste.para(email)).hasSize(1);
    }

    @Test
    void empurrarOVencimentoDaUnicaVencidaTiraAPausaPorAtraso() throws Exception {
        ligar(3);
        UUID alunoId = alunoComAcesso("Aluno Empurra Pausado Fictício", null);
        JsonNode sessao = sessaoDoAluno;
        UUID cobranca = cobranca(alunoId, hoje.minusDays(10), 10_000);
        avisoNaMao(cobranca, alunoId, hoje.minusDays(3));
        rotina.rodarNa(consultoriaId, hoje);
        assertThat(motivo(alunoId)).isEqualTo("ATRASO");

        JsonNode lida = api.get("/alunos/" + alunoId + "/cobrancas", admin, 200).get(0);
        api.post("/cobrancas/" + cobranca + "/vencimento", admin,
                Map.of("vencimento", hoje.plusDays(5).toString(), "versao", lida.get("versao").asLong()), 200);

        assertThat(motivo(alunoId)).isNull();
        assertThat(auditorias("ALUNO_ACESSO_REATIVADO_AUTOMATICAMENTE", alunoId)).isEqualTo(1);
        api.get("/aluno/painel", sessao, 200);
    }

    // ---- ajudantes ----

    private void marcarAvisoEm(UUID cobranca, LocalDate dia) {
        jdbc.update("update aviso_de_atraso set criado_em = (?::date + time '12:00') at time zone 'America/Sao_Paulo' "
                + "where consultoria_id = ? and cobranca_id = ? and marco = 'PAUSA_AVISO_PREVIO'", dia.toString(), consultoriaId, cobranca);
    }

    private JsonNode sessaoDoAluno;

    private UUID consultoriaDe(JsonNode login) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.get("usuario").get("id").asString());
    }

    private static Map<String, Object> config(boolean atrasoLigado, int atrasoDias, boolean pausaLigada, int pausaDias, Long versao) {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("ligado", false);
        corpo.put("diasAntes", 3);
        corpo.put("noDia", true);
        corpo.put("diasDepois", 3);
        corpo.put("atrasoAvisoLigado", atrasoLigado);
        corpo.put("atrasoAvisoDias", atrasoDias);
        corpo.put("pausaAutomaticaLigada", pausaLigada);
        corpo.put("pausaAutomaticaDias", pausaDias);
        if (versao != null) {
            corpo.put("versao", versao);
        }
        return corpo;
    }

    private void ligar(int dias) throws Exception {
        api.put(ROTA, admin, config(false, 3, true, dias, null), 200);
    }

    /** Aluno com acesso ao app (o login fica em {@link #sessaoDoAluno}); {@code email} é o do cadastro (nulo = só o de login). */
    private UUID alunoComAcesso(String nome, String email) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", nome);
        if (email != null) {
            corpo.put("email", email);
        }
        UUID alunoId = UUID.fromString(api.post("/alunos", admin, corpo, 200).get("id").asString());
        sessaoDoAluno = api.convidarEEntrar(admin, alunoId);
        return alunoId;
    }

    private UUID cobranca(UUID alunoId, LocalDate vencimento, long valorCentavos) throws Exception {
        api.post("/financeiro/cobrancas-avulsas", admin, Map.of(
                "pedidoId", UUID.randomUUID().toString(),
                "alunoIds", List.of(alunoId.toString()),
                "descricao", "Cobrança fictícia",
                "valorCentavos", valorCentavos,
                "primeiroVencimento", vencimento.toString(),
                "parcelas", 1), 201);
        return jdbc.queryForObject("select id from cobranca_aluno where consultoria_id = ? and aluno_id = ? and vencimento = ? "
                + "order by criado_em desc limit 1", UUID.class, consultoriaId, alunoId, vencimento);
    }

    private void avisoNaMao(UUID cobranca, UUID alunoId, LocalDate dia) {
        jdbc.update("insert into aviso_de_atraso (id, consultoria_id, cobranca_id, aluno_id, marco, criado_em) "
                + "values (?, ?, ?, ?, 'PAUSA_AVISO_PREVIO', (?::date + time '12:00') at time zone 'America/Sao_Paulo')",
                UUID.randomUUID(), consultoriaId, cobranca, alunoId, dia.toString());
    }

    private String motivo(UUID alunoId) {
        return jdbc.queryForObject("select acesso_desativado_motivo from aluno where id = ?", String.class, alunoId);
    }

    private List<String> marcos(UUID cobranca) {
        return jdbc.queryForList("select marco from aviso_de_atraso where cobranca_id = ? order by criado_em",
                String.class, cobranca);
    }

    private int auditorias(String acao) {
        Integer n = jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = ?", Integer.class,
                consultoriaId, acao);
        return n == null ? 0 : n;
    }

    private int auditorias(String acao, UUID alunoId) {
        Integer n = jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = ? and entidade_id = ?",
                Integer.class, consultoriaId, acao, alunoId);
        return n == null ? 0 : n;
    }

    private List<String> resumos(String acao) {
        return jdbc.queryForList("select resumo from auditoria where consultoria_id = ? and acao = ?", String.class, consultoriaId, acao);
    }

    private List<String> resumos(String acao, UUID alunoId) {
        return jdbc.queryForList("select resumo from auditoria where consultoria_id = ? and acao = ? and entidade_id = ? order by criado_em",
                String.class, consultoriaId, acao, alunoId);
    }

    private static List<String> campos(JsonNode erro) {
        List<String> campos = new ArrayList<>();
        erro.path("fieldErrors").forEach(f -> campos.add(f.get("field").asString()));
        return campos;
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
}
