package br.com.treinos.api.push;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.atencao.NotaNoTreinoAtencao;
import br.com.treinos.api.tenant.TenantContext;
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
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Regra "Nota no treino" (D7): {@code registrar} cria o aviso dentro do app (um por nota, independente do push) e {@code enviarPush}
 * avisa o responsável do aluno, só com a regra ligada na consultoria (nasce desligada), sem exceção do aluno, com a preferência
 * {@code push_atencao} e token. O corpo leva o primeiro nome do aluno e o exercício, nunca a nota; avisos repetidos do mesmo aluno se
 * juntam e de alunos diferentes do mesmo responsável saem num push só; depois do commit de quem chama; cada consultoria com a sua
 * regra. Fica no pacote do push por causa do {@code ExpoFalso} (Expo de mentira). Dados fictícios.
 */
@AutoConfigureMockMvc
class NotaNoTreinoAtencaoIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();
    private static final String NOME = "Iracema Sentinela Nt7";
    private static final String EXERCICIO = "Agachamento livre";
    private static final String CORPO = "Iracema escreveu uma nota em Agachamento livre";
    /** O texto das notas dos testes: nunca no push; na lista de avisos só no trecho, para quem tem ALUNO_SENSIVEL_LER. */
    private static final String SEGREDO = "Segredo-da-nota-Nt7 meu joelho doeu";

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PushDoExpo job;
    @Autowired private PushRepositorio fila;
    @Autowired private NotaNoTreinoAtencao regraDaNota;
    @Autowired private PlatformTransactionManager transacoes;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;

    /** Aluno com treino publicado (a nota precisa de uma versão do plano). */
    record AlunoComTreino(UUID id, UUID versaoId, ApiDeTeste.TreinoDeTeste treino) { }

    @BeforeEach
    void preparar() throws Exception {
        EXPO.zerar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = consultoriaDe(admin);
    }

    @AfterEach
    void limpar() {
        jdbc.update("update push_envio set situacao = 'CANCELADO', motivo = 'TESTE' where situacao = 'PENDENTE' and consultoria_id = ?",
                consultoria);
    }

    // ---- apoio ----

    private UUID consultoriaDe(JsonNode quem) {
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, idDe(quem));
    }

    private static UUID idDe(JsonNode quem) {
        return UUID.fromString(quem.path("usuario").path("id").asString());
    }

    /** Liga (ou desliga) a regra na consultoria de quem entra; devolve o id dela. */
    private String ligar(JsonNode dono, boolean ativa) throws Exception {
        long versao = api.get("/regras-de-atencao", dono, 200).path("versao").asLong();
        JsonNode salva = api.put("/regras-de-atencao", dono, Map.of("versao", versao, "regras",
                List.of(Map.of("tipo", "NOTA_NO_TREINO", "ativa", ativa))), 200);
        return salva.path("regras").get(0).path("id").asString();
    }

    private String registrar(JsonNode quem) throws Exception {
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        api.put("/eu/push-token", quem, Map.of("token", token, "plataforma", "ANDROID"), 204);
        return token;
    }

    /** Aluno do administrador (o criador vira o responsável), com treino publicado. */
    private AlunoComTreino aluno(JsonNode dono, String nome) throws Exception {
        UUID id = api.criarAluno(dono, nome);
        LocalDate fim = LocalDate.now(Fuso.BRASILIA);
        String pasta = api.post("/alunos/" + id + "/pastas", dono,
                Map.of("titulo", "Período fictício", "inicio", fim.minusDays(27), "fim", fim), 200).path("id").asString();
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        JsonNode criado = api.post("/alunos/" + id + "/planos-treino", dono, Map.of("titulo", "Treino fictício", "pastaId", pasta), 200);
        String plano = criado.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + plano + "/rascunho", dono,
                ApiDeTeste.rascunho("Treino fictício", treino.conteudo(), criado.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + plano + "/publicar", dono,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
        UUID versao = jdbc.queryForObject("select id from plano_treino_versao where plano_id = ?::uuid order by numero desc limit 1",
                UUID.class, plano);
        return new AlunoComTreino(id, versao, treino);
    }

    /** Grava uma nota com texto (SQL, como o upsert do aluno faria) no exercício do plano ou em outro uid; devolve o id. */
    private UUID nota(AlunoComTreino a, UUID exercicioUid) {
        return nota(a, exercicioUid, SEGREDO);
    }

    private UUID nota(AlunoComTreino a, UUID exercicioUid, String texto) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into nota_de_exercicio (id, consultoria_id, aluno_id, plano_versao_id, sessao_uid, exercicio_uid, data, "
                + "texto, alterado_no_aparelho_em) values (?, ?, ?, ?, ?, ?, ?, ?, now())", id, consultoria, a.id(), a.versaoId(),
                a.treino().sessaoUid(), exercicioUid, LocalDate.now(Fuso.BRASILIA), texto);
        return id;
    }

    /** Membro da equipe do administrador com um perfil só destas permissões. */
    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    /** O aviso no app, como o serviço de notas o chama: dentro da transação, com a consultoria no contexto. */
    private boolean avisoNoApp(UUID aluno, UUID nota) {
        return TenantContext.executarComo(consultoria, () -> new TransactionTemplate(transacoes).execute(
                s -> regraDaNota.registrar(consultoria, aluno, nota)));
    }

    private int avisosNoApp(UUID aluno) {
        return jdbc.queryForObject("select count(*) from aviso_nota_no_treino where consultoria_id = ? and aluno_id = ?",
                Integer.class, consultoria, aluno);
    }

    private int pendentes(JsonNode quem) {
        return jdbc.queryForObject("select count(*) from push_envio where usuario_id = ? and tipo = 'NOTA_NO_TREINO' "
                + "and situacao = 'PENDENTE'", Integer.class, idDe(quem));
    }

    private int total(JsonNode quem) {
        return jdbc.queryForObject("select count(*) from push_envio where usuario_id = ? and tipo = 'NOTA_NO_TREINO'",
                Integer.class, idDe(quem));
    }

    private int enviados(JsonNode quem) {
        return jdbc.queryForObject("select count(*) from push_envio where usuario_id = ? and tipo = 'NOTA_NO_TREINO' "
                + "and situacao = 'ENVIADO'", Integer.class, idDe(quem));
    }

    private int tokens(JsonNode quem) {
        return jdbc.queryForObject("select count(*) from push_token where usuario_id = ?", Integer.class, idDe(quem));
    }

    private JsonNode mensagemPara(String token) throws Exception {
        for (ExpoFalso.Chamada c : EXPO.chamadas()) {
            for (JsonNode m : json.readTree(c.corpo())) {
                if (token.equals(m.path("to").asString())) return m;
            }
        }
        return null;
    }

    private int mensagensPara(String token) throws Exception {
        int n = 0;
        for (ExpoFalso.Chamada c : EXPO.chamadas()) {
            for (JsonNode m : json.readTree(c.corpo())) {
                if (token.equals(m.path("to").asString())) n++;
            }
        }
        return n;
    }

    /** Simula o job no meio do envio: as linhas PENDENTES do responsável ficam reservadas (com a reserva ainda valendo). */
    private UUID reservarNaFila(JsonNode quem) {
        UUID dono = UUID.randomUUID();
        jdbc.update("update push_envio set reservado_por = ?, reserva_ate = now() + interval '5 minutes' where consultoria_id = ? "
                + "and usuario_id = ? and tipo = 'NOTA_NO_TREINO' and situacao = 'PENDENTE' and reservado_por is null",
                dono, consultoria, idDe(quem));
        return dono;
    }

    private UUID idDaReservada(JsonNode quem, UUID dono) {
        return jdbc.queryForObject("select id from push_envio where usuario_id = ? and tipo = 'NOTA_NO_TREINO' and reservado_por = ?",
                UUID.class, idDe(quem), dono);
    }

    // ---- testes ----

    @Test
    void regraAusenteOuDesligadaNaoRegistraAvisoNemMandaPush() throws Exception {
        registrar(admin);
        AlunoComTreino a = aluno(admin, NOME);
        UUID n1 = nota(a, a.treino().exercicioUid());
        // A regra nasce desligada: sem a linha, nada.
        assertThat(avisoNoApp(a.id(), n1)).isFalse();
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        assertThat(avisosNoApp(a.id())).isZero();
        assertThat(total(admin)).isZero();

        ligar(admin, false);
        UUID n2 = nota(a, UUID.randomUUID());
        assertThat(avisoNoApp(a.id(), n2)).isFalse();
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        assertThat(avisosNoApp(a.id())).isZero();
        assertThat(total(admin)).isZero();
    }

    @Test
    void registrarSoDentroDaTransacaoENuncaDuplicaOAvisoDaMesmaNota() throws Exception {
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, NOME);
        UUID n = nota(a, a.treino().exercicioUid());
        assertThatThrownBy(() -> TenantContext.executarComo(consultoria, () -> regraDaNota.registrar(consultoria, a.id(), n)))
                .isInstanceOf(IllegalTransactionStateException.class);
        assertThat(avisoNoApp(a.id(), n)).isTrue();
        assertThat(avisoNoApp(a.id(), n)).isFalse();
        assertThat(avisosNoApp(a.id())).isEqualTo(1);
        // Consultoria diferente da do contexto: nada.
        UUID outra = nota(a, UUID.randomUUID());
        Boolean deOutraConsultoria = TenantContext.executarComo(consultoria, () -> new TransactionTemplate(transacoes).execute(
                s -> regraDaNota.registrar(UUID.randomUUID(), a.id(), outra)));
        assertThat(deOutraConsultoria).isFalse();
        assertThat(avisosNoApp(a.id())).isEqualTo(1);
    }

    @Test
    void regraLigadaMandaUmPushComPrimeiroNomeEExercicioSemANotaENaoApagaOToken() throws Exception {
        String token = registrar(admin);
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, NOME);
        assertThat(avisoNoApp(a.id(), nota(a, a.treino().exercicioUid()))).isTrue();

        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        assertThat(pendentes(admin)).isEqualTo(1);
        // A frase guardada nunca leva o texto da nota.
        assertThat(jdbc.queryForObject("select corpo from push_envio where usuario_id = ? and tipo = 'NOTA_NO_TREINO'",
                String.class, idDe(admin))).isEqualTo(CORPO);
        job.rodar();

        JsonNode mensagem = mensagemPara(token);
        assertThat(mensagem).isNotNull();
        assertThat(mensagem.path("title").asString()).isEqualTo("Nota no treino");
        assertThat(mensagem.path("body").asString()).isEqualTo(CORPO);
        assertThat(mensagem.path("data").toString()).isEqualTo("{\"tipo\":\"nota\"}");
        assertThat(mensagem.toString()).doesNotContain("Sentinela").doesNotContain(a.id().toString()).doesNotContain("Segredo");
        assertThat(enviados(admin)).isEqualTo(1);
        // O corpo guardado (nome e exercício) some quando o envio sai da fila.
        assertThat(jdbc.queryForObject("select corpo from push_envio where usuario_id = ? and tipo = 'NOTA_NO_TREINO'",
                String.class, idDe(admin))).isNull();
        // O membro não é aluno: o job não apaga o token dele por isso.
        assertThat(tokens(admin)).isEqualTo(1);
    }

    @Test
    void doisAlunosDoMesmoResponsavelDaoDoisAvisosNoAppEUmPushAgrupado() throws Exception {
        String token = registrar(admin);
        ligar(admin, true);
        AlunoComTreino ana = aluno(admin, "Ana Fictícia Um");
        AlunoComTreino bia = aluno(admin, "Bia Fictícia Dois");

        assertThat(avisoNoApp(ana.id(), nota(ana, ana.treino().exercicioUid()))).isTrue();
        regraDaNota.enviarPush(consultoria, ana.id(), EXERCICIO);
        assertThat(avisoNoApp(bia.id(), nota(bia, bia.treino().exercicioUid()))).isTrue();
        regraDaNota.enviarPush(consultoria, bia.id(), "Supino reto");

        // Duas linhas na fila (uma por aluno) e dois avisos no app; o job manda um push só e conclui as duas.
        assertThat(avisosNoApp(ana.id()) + avisosNoApp(bia.id())).isEqualTo(2);
        assertThat(pendentes(admin)).isEqualTo(2);
        job.rodar();

        assertThat(mensagensPara(token)).isEqualTo(1);
        JsonNode mensagem = mensagemPara(token);
        assertThat(mensagem.path("title").asString()).isEqualTo("Nota no treino");
        assertThat(mensagem.path("body").asString()).isEqualTo("2 alunos escreveram notas no treino");
        assertThat(mensagem.path("data").toString()).isEqualTo("{\"tipo\":\"nota\"}");
        assertThat(mensagem.toString()).doesNotContain("Ana").doesNotContain("Bia").doesNotContain("Supino").doesNotContain("Segredo");
        assertThat(enviados(admin)).isEqualTo(2);
        assertThat(pendentes(admin)).isZero();
        assertThat(jdbc.queryForList("select corpo from push_envio where usuario_id = ? and tipo = 'NOTA_NO_TREINO'", String.class,
                idDe(admin))).containsOnlyNulls();
        assertThat(tokens(admin)).isEqualTo(1);
    }

    @Test
    void grupoQueFalhaVoltaJuntoParaAFilaESaiNoPushAgrupadoDepois() throws Exception {
        String token = registrar(admin);
        ligar(admin, true);
        AlunoComTreino ana = aluno(admin, "Ana Fictícia Um");
        AlunoComTreino bia = aluno(admin, "Bia Fictícia Dois");
        regraDaNota.enviarPush(consultoria, ana.id(), EXERCICIO);
        regraDaNota.enviarPush(consultoria, bia.id(), EXERCICIO);

        EXPO.modo(ExpoFalso.Modo.ERRO_500);
        job.rodar();
        assertThat(pendentes(admin)).isEqualTo(2);
        assertThat(jdbc.queryForList("select tentativas from push_envio where usuario_id = ? and tipo = 'NOTA_NO_TREINO'",
                Integer.class, idDe(admin))).containsOnly(1);

        EXPO.modo(ExpoFalso.Modo.OK);
        jdbc.update("update push_envio set proxima_tentativa = now() - interval '1 minute' where usuario_id = ? and tipo = 'NOTA_NO_TREINO'",
                idDe(admin));
        job.rodar();
        assertThat(enviados(admin)).isEqualTo(2);
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo("2 alunos escreveram notas no treino");
    }

    @Test
    void omesmoAlunoComDuasNotasDaDoisAvisosNoAppEUmPushIndividual() throws Exception {
        String token = registrar(admin);
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, NOME);

        assertThat(avisoNoApp(a.id(), nota(a, a.treino().exercicioUid()))).isTrue();
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        assertThat(avisoNoApp(a.id(), nota(a, UUID.randomUUID()))).isTrue();
        regraDaNota.enviarPush(consultoria, a.id(), "Supino reto");

        assertThat(avisosNoApp(a.id())).isEqualTo(2);
        assertThat(total(admin)).isEqualTo(1);
        job.rodar();
        assertThat(mensagensPara(token)).isEqualTo(1);
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo(CORPO);
    }

    @Test
    void semExercicioUsaUmExercicioECortaOExercicioLongo() throws Exception {
        String token = registrar(admin);
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, NOME);

        regraDaNota.enviarPush(consultoria, a.id(), "   ");
        job.rodar();
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo("Iracema escreveu uma nota em um exercício");

        EXPO.zerar();
        regraDaNota.enviarPush(consultoria, a.id(), "X".repeat(100));
        job.rodar();
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo("Iracema escreveu uma nota em " + "X".repeat(40));
    }

    @Test
    void excecaoDoAlunoQueDesligaARegraNaoRegistraAvisoNemMandaPushOsOutrosSim() throws Exception {
        registrar(admin);
        String regra = ligar(admin, true);
        AlunoComTreino comExcecao = aluno(admin, "Aluno Fictício Exceção");
        AlunoComTreino semExcecao = aluno(admin, "Aluno Fictício Regra Geral");
        api.put("/alunos/" + comExcecao.id() + "/regras-de-atencao/" + regra, admin, Map.of("ativa", false), 200);

        assertThat(avisoNoApp(comExcecao.id(), nota(comExcecao, comExcecao.treino().exercicioUid()))).isFalse();
        regraDaNota.enviarPush(consultoria, comExcecao.id(), EXERCICIO);
        assertThat(avisosNoApp(comExcecao.id())).isZero();
        assertThat(total(admin)).isZero();

        assertThat(avisoNoApp(semExcecao.id(), nota(semExcecao, semExcecao.treino().exercicioUid()))).isTrue();
        regraDaNota.enviarPush(consultoria, semExcecao.id(), EXERCICIO);
        assertThat(pendentes(admin)).isEqualTo(1);
    }

    @Test
    void semLimiteDeFrequenciaDepoisDeEnviarAvisaDeNovo() throws Exception {
        registrar(admin);
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, "Aluno Fictício Duas Sessões");

        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        job.rodar();
        assertThat(pendentes(admin)).isZero();
        // Outra sessão logo depois: não há limite por hora, quem chama é que decide uma vez por sessão.
        regraDaNota.enviarPush(consultoria, a.id(), "Supino reto");
        assertThat(total(admin)).isEqualTo(2);
        assertThat(pendentes(admin)).isEqualTo(1);
    }

    @Test
    void semPreferenciaSemTokenOuSemResponsavelNaoMandaPushMasOAvisoNoAppSegue() throws Exception {
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, "Aluno Fictício Sem Token");
        // Sem token.
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        assertThat(total(admin)).isZero();

        registrar(admin);
        // Preferência desligada.
        api.put("/eu/preferencias-de-push", admin, Map.of("atencao", false), 200);
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        assertThat(total(admin)).isZero();

        // Sem responsável.
        api.put("/eu/preferencias-de-push", admin, Map.of("atencao", true), 200);
        jdbc.update("update aluno set responsavel_id = null where id = ?", a.id());
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        assertThat(total(admin)).isZero();

        // O aviso dentro do app independe do push.
        assertThat(avisoNoApp(a.id(), nota(a, a.treino().exercicioUid()))).isTrue();

        // Religada e com responsável, volta.
        jdbc.update("update aluno set responsavel_id = ? where id = ?", idDe(admin), a.id());
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        assertThat(pendentes(admin)).isEqualTo(1);
    }

    @Test
    void cadaConsultoriaTemASuaRegraENaoAvisaOAlunoDeOutra() throws Exception {
        JsonNode outra = api.novoTreinador();
        UUID consultoriaDaOutra = consultoriaDe(outra);
        registrar(admin);
        registrar(outra);
        ligar(admin, true); // a outra consultoria não liga
        AlunoComTreino meu = aluno(admin, "Aluno Fictício Meu");
        AlunoComTreino dela = aluno(outra, "Aluno Fictício Dela");

        regraDaNota.enviarPush(consultoriaDaOutra, dela.id(), EXERCICIO);
        assertThat(total(outra)).isZero();
        // Aluno de uma consultoria com o id de outra: nada para ninguém.
        regraDaNota.enviarPush(consultoriaDaOutra, meu.id(), EXERCICIO);
        regraDaNota.enviarPush(consultoria, dela.id(), EXERCICIO);
        assertThat(total(outra)).isZero();
        assertThat(total(admin)).isZero();

        regraDaNota.enviarPush(consultoria, meu.id(), EXERCICIO);
        assertThat(pendentes(admin)).isEqualTo(1);
        assertThat(total(outra)).isZero();
        jdbc.update("update push_envio set situacao = 'CANCELADO', motivo = 'TESTE' where situacao = 'PENDENTE' and consultoria_id = ?",
                consultoriaDaOutra);
    }

    @Test
    void chamadoNoAfterCommitMandaOPushEFalhaDoPushNaoSobeParaQuemChama() throws Exception {
        registrar(admin);
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, "Aluno Fictício Depois do Commit");

        new TransactionTemplate(transacoes).executeWithoutResult(s ->
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
                    }
                }));
        assertThat(pendentes(admin)).isEqualTo(1);

        // Consultoria e aluno que não existem, ou nulos: nada acontece e nada é lançado.
        regraDaNota.enviarPush(UUID.randomUUID(), UUID.randomUUID(), EXERCICIO);
        regraDaNota.enviarPush(null, a.id(), EXERCICIO);
        regraDaNota.enviarPush(consultoria, null, EXERCICIO);
        assertThat(total(admin)).isEqualTo(1);
    }

    @Test
    void listaDeAvisosFiltraPorResponsavelEConsultoria() throws Exception {
        ligar(admin, true);
        AlunoComTreino meu = aluno(admin, "Marta Fictícia Minha");
        AlunoComTreino doColega = aluno(admin, "Nair Fictícia do Colega");
        jdbc.update("update aluno set responsavel_id = null where id = ?", doColega.id());
        assertThat(avisoNoApp(meu.id(), nota(meu, meu.treino().exercicioUid()))).isTrue();
        assertThat(avisoNoApp(doColega.id(), nota(doColega, doColega.treino().exercicioUid()))).isTrue();

        JsonNode meus = api.get("/notas-de-exercicio/avisos?meus=true", admin, 200).path("avisos");
        assertThat(meus).hasSize(1);
        assertThat(meus.get(0).path("alunoId").asString()).isEqualTo(meu.id().toString());
        assertThat(meus.get(0).path("alunoNome").asString()).isEqualTo("Marta Fictícia Minha");
        assertThat(meus.get(0).path("exercicioNome").asString()).isEqualTo("Remada baixa na polia");
        assertThat(meus.get(0).path("data").asString()).isEqualTo(LocalDate.now(Fuso.BRASILIA).toString());
        assertThat(meus.get(0).path("vistoEm").isNull()).isTrue();
        assertThat(meus.get(0).path("id").asString()).isNotBlank();
        assertThat(meus.get(0).path("criadoEm").asString()).isNotBlank();

        JsonNode todos = api.get("/notas-de-exercicio/avisos?meus=false", admin, 200);
        assertThat(todos.path("avisos")).hasSize(2);
        // O administrador tem ALUNO_SENSIVEL_LER: o trecho vem (a nota curta, inteira); sem ela, o teste abaixo.
        assertThat(todos.path("avisos").get(0).path("trecho").asString()).isEqualTo(SEGREDO);

        // Aluno inativo sai da lista; outra consultoria não vê nada. (Sem responsável, o aluno só aparece com meus=false.)
        api.patch("/alunos/" + doColega.id() + "/situacao", admin, Map.of("ativo", false), 200);
        assertThat(api.get("/notas-de-exercicio/avisos", admin, 200).path("avisos")).hasSize(1);
        assertThat(api.get("/notas-de-exercicio/avisos", api.novoTreinador(), 200).path("avisos")).isEmpty();
        // Aviso de mais de 14 dias não entra.
        jdbc.update("update aviso_nota_no_treino set criado_em = now() - interval '15 days' where aluno_id = ?", meu.id());
        assertThat(api.get("/notas-de-exercicio/avisos", admin, 200).path("avisos")).isEmpty();
    }

    @Test
    void listaDeAvisosTrazUidsETrechoCortadoSoParaQuemTemAlunoSensivelLer() throws Exception {
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, "Olga Fictícia do Trecho");
        String longa = "Senti o joelho\ndireito  na descida, parei na terceira série e troquei a carga para menos peso porque doeu";
        assertThat(avisoNoApp(a.id(), nota(a, a.treino().exercicioUid(), longa))).isTrue();

        // Com ALUNO_SENSIVEL_LER: trecho sem quebra de linha, cortado em limite de palavra até 80, com reticências.
        String esperado = "Senti o joelho direito na descida, parei na terceira série e troquei a carga…";
        for (JsonNode quem : List.of(admin, membro(Set.of("REGISTRO_LER", "ALUNO_LER", "ALUNO_SENSIVEL_LER")))) {
            JsonNode aviso = api.get("/notas-de-exercicio/avisos", quem, 200).path("avisos").get(0);
            assertThat(aviso.path("trecho").asString()).isEqualTo(esperado);
            assertThat(aviso.path("sessaoUid").asString()).isEqualTo(a.treino().sessaoUid().toString());
            assertThat(aviso.path("exercicioUid").asString()).isEqualTo(a.treino().exercicioUid().toString());
        }

        // Sem ALUNO_SENSIVEL_LER: o aviso vem, com os uids, mas o trecho é nulo e o texto não sai em campo nenhum.
        JsonNode semSensivel = api.get("/notas-de-exercicio/avisos", membro(Set.of("REGISTRO_LER", "ALUNO_LER")), 200);
        JsonNode aviso = semSensivel.path("avisos").get(0);
        assertThat(semSensivel.path("avisos")).hasSize(1);
        assertThat(aviso.has("trecho")).isTrue();
        assertThat(aviso.path("trecho").isNull()).isTrue();
        assertThat(aviso.path("sessaoUid").asString()).isEqualTo(a.treino().sessaoUid().toString());
        assertThat(aviso.path("exercicioUid").asString()).isEqualTo(a.treino().exercicioUid().toString());
        assertThat(semSensivel.toString()).doesNotContain("Senti").doesNotContain("joelho").doesNotContain("descida");

        // Outra consultoria não vê nada.
        assertThat(api.get("/notas-de-exercicio/avisos", api.novoTreinador(), 200).path("avisos")).isEmpty();
    }

    // ---- aviso novo durante a reserva da linha anterior (o índice só vale para PENDENTE sem reserva) ----

    @Test
    void avisoNovoDoMesmoAlunoDuranteAReservaNaoEEngolidoESaiNoCicloSeguinte() throws Exception {
        String token = registrar(admin);
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, NOME);
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        reservarNaFila(admin);

        regraDaNota.enviarPush(consultoria, a.id(), "Supino reto");
        assertThat(pendentes(admin)).isEqualTo(2);

        job.rodar();
        // A linha reservada (em envio) fica fora do ciclo; a nova sai sozinha.
        assertThat(mensagensPara(token)).isEqualTo(1);
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo("Iracema escreveu uma nota em Supino reto");
        assertThat(enviados(admin)).isEqualTo(1);
        assertThat(pendentes(admin)).isEqualTo(1);
    }

    @Test
    void avisoNovoDeOutroAlunoDuranteAReservaNaoEEngolidoESaiNoCicloSeguinte() throws Exception {
        String token = registrar(admin);
        ligar(admin, true);
        AlunoComTreino ana = aluno(admin, "Ana Fictícia Um");
        AlunoComTreino bia = aluno(admin, "Bia Fictícia Dois");
        regraDaNota.enviarPush(consultoria, ana.id(), EXERCICIO);
        reservarNaFila(admin);

        regraDaNota.enviarPush(consultoria, bia.id(), "Supino reto");
        assertThat(pendentes(admin)).isEqualTo(2);

        job.rodar();
        assertThat(mensagensPara(token)).isEqualTo(1);
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo("Bia escreveu uma nota em Supino reto");
        assertThat(enviados(admin)).isEqualTo(1);
    }

    @Test
    void falhaDoPrimeiroEnvioComAvisoNovoJaNaFilaNaoViolaOIndiceENaoPerdeAviso() throws Exception {
        String token = registrar(admin);
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, NOME);
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        UUID dono = reservarNaFila(admin);
        UUID reservada = idDaReservada(admin, dono);
        regraDaNota.enviarPush(consultoria, a.id(), "Supino reto");

        // A linha reservada falha e voltaria à fila, mas já há um PENDENTE sem reserva com a mesma chave: ela é cancelada, sem erro.
        assertThatCode(() -> fila.falhou(consultoria, reservada, dono, "HTTP_500", 3, 60)).doesNotThrowAnyException();
        Map<String, Object> antiga = jdbc.queryForMap("select situacao, motivo, corpo, reservado_por, tentativas from push_envio where id = ?",
                reservada);
        assertThat(antiga).containsEntry("situacao", "CANCELADO").containsEntry("motivo", "SUBSTITUIDO")
                .containsEntry("corpo", null).containsEntry("reservado_por", null).containsEntry("tentativas", 1);
        assertThat(pendentes(admin)).isEqualTo(1);

        // O aviso novo cobre o mesmo destinatário e sai.
        job.rodar();
        assertThat(mensagemPara(token).path("body").asString()).isEqualTo("Iracema escreveu uma nota em Supino reto");
        assertThat(enviados(admin)).isEqualTo(1);
    }

    @Test
    void falhaSemAvisoNovoVoltaParaAFilaComOCorpoEUltimaTentativaFalha() throws Exception {
        registrar(admin);
        ligar(admin, true);
        AlunoComTreino a = aluno(admin, NOME);
        regraDaNota.enviarPush(consultoria, a.id(), EXERCICIO);
        UUID dono = reservarNaFila(admin);
        UUID reservada = idDaReservada(admin, dono);

        fila.falhou(consultoria, reservada, dono, "HTTP_500", 3, 60);
        assertThat(jdbc.queryForMap("select situacao, corpo, reservado_por, tentativas from push_envio where id = ?", reservada))
                .containsEntry("situacao", "PENDENTE").containsEntry("corpo", CORPO).containsEntry("reservado_por", null)
                .containsEntry("tentativas", 1);

        // Na última tentativa: FALHOU e o corpo (nome e exercício) sai da fila.
        UUID outroDono = UUID.randomUUID();
        jdbc.update("update push_envio set reservado_por = ?, reserva_ate = now() + interval '5 minutes', tentativas = 2 where id = ?",
                outroDono, reservada);
        fila.falhou(consultoria, reservada, outroDono, "HTTP_500", 3, 60);
        assertThat(jdbc.queryForMap("select situacao, corpo from push_envio where id = ?", reservada))
                .containsEntry("situacao", "FALHOU").containsEntry("corpo", null);
    }
}
