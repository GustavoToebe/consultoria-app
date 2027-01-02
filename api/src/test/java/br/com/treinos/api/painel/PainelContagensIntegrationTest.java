package br.com.treinos.api.painel;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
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
 * Contagens novas do {@code GET /painel} (30/10): pastas a renovar (com a lista), alunos sem pasta com período, "sem
 * registro" sem o teto de 20 e alunos sem acesso. Cada uma isolada por consultoria, com o filtro {@code meus} e com
 * {@code null} (nunca zero) para quem não pode ver. Dados fictícios.
 */
@AutoConfigureMockMvc
class PainelContagensIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private org.springframework.jdbc.core.JdbcTemplate jdbc;
    private ApiDeTeste api;
    private JsonNode admin;
    private JsonNode membro;
    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        membro = membroCom(Set.of("PAINEL_VER", "ALUNO_LER", "REGISTRO_LER", "TREINO_LER"));
    }

    private JsonNode membroCom(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200)
                .path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static String idDe(JsonNode login) {
        return login.path("usuario").path("id").asString();
    }

    private UUID aluno(JsonNode responsavel, String nome) throws Exception {
        return UUID.fromString(api.post("/alunos", admin, Map.of("nome", nome, "responsavelId", idDe(responsavel)), 200)
                .path("id").asString());
    }

    /** Aluno que já entrou no app: só ele entra nas contagens de acompanhamento (sem registro, sem pasta, a renovar). */
    private UUID alunoComAcesso(JsonNode responsavel, String nome) throws Exception {
        UUID id = aluno(responsavel, nome);
        api.convidarEEntrar(admin, id);
        return id;
    }

    private String pasta(UUID aluno, LocalDate inicio, LocalDate fim) throws Exception {
        return api.post("/alunos/" + aluno + "/pastas", admin,
                Map.of("titulo", "Pasta fictícia", "inicio", inicio, "fim", fim), 200).path("id").asString();
    }

    /** Publica um treino na pasta: ela passa a ser a vigente do aluno. */
    private void publicarNaPasta(UUID aluno, String pasta) throws Exception {
        JsonNode plano = api.post("/alunos/" + aluno + "/planos-treino", admin,
                Map.of("titulo", "Treino fictício", "pastaId", pasta), 200);
        String id = plano.path("plano").path("id").asString();
        JsonNode salvo = api.put("/planos-treino/" + id + "/rascunho", admin,
                ApiDeTeste.rascunho("Treino fictício", ApiDeTeste.treino().conteudo(), plano.path("plano").path("versao").asLong()), 200);
        api.post("/planos-treino/" + id + "/publicar", admin,
                Map.of("versao", salvo.path("plano").path("versao").asLong(), "confirmarAvisos", true), 200);
    }

    private JsonNode painel(JsonNode quem, boolean meus) throws Exception {
        return api.get("/painel?meus=" + meus, quem, 200);
    }

    private static List<String> nomesDaLista(JsonNode lista) {
        List<String> nomes = new ArrayList<>();
        lista.forEach(i -> nomes.add(i.path("aluno").path("nome").asString()));
        return nomes;
    }

    @Test
    void pastasARenovarESemPastaComPeriodoSeguemARegraDoApp() throws Exception {
        // Do administrador: A tem pasta vigente que termina em 3 dias (renova); B não tem pasta.
        UUID a = alunoComAcesso(admin, "Aluno A vigente a renovar");
        publicarNaPasta(a, pasta(a, hoje.minusDays(20), hoje.plusDays(3)));
        alunoComAcesso(admin, "Aluno B sem pasta");
        // Do membro: C já terminou, sem plano (renova, mas não é vigente); D termina em 10 dias (não renova).
        UUID c = alunoComAcesso(membro, "Aluno C terminou");
        pasta(c, hoje.minusDays(30), hoje.minusDays(2));
        UUID d = alunoComAcesso(membro, "Aluno D longe do fim");
        pasta(d, hoje, hoje.plusDays(10));
        // E: a pasta que termina em 2 dias já tem a seguinte (começa depois do fim): não renova nenhuma.
        UUID e = alunoComAcesso(membro, "Aluno E com a seguinte");
        pasta(e, hoje.minusDays(25), hoje.plusDays(2));
        pasta(e, hoje.plusDays(3), hoje.plusDays(30));
        // F: pasta finalizada não renova. H: pasta arquivada (excluída) não renova.
        UUID f = alunoComAcesso(membro, "Aluno F finalizada");
        api.post("/pastas/" + pasta(f, hoje.minusDays(25), hoje.plusDays(1)) + "/finalizar", admin, Map.of(), 200);
        UUID h = alunoComAcesso(membro, "Aluno H arquivada");
        api.delete("/pastas/" + pasta(h, hoje.minusDays(25), hoje.plusDays(1)), admin, 204);
        // G: aluno inativo com pasta a renovar não entra.
        UUID g = alunoComAcesso(membro, "Aluno G inativo");
        pasta(g, hoje.minusDays(25), hoje.plusDays(1));
        api.patch("/alunos/" + g + "/situacao", admin, Map.of("ativo", false), 200);

        // Sem acesso ao app: tem pasta a renovar e nenhum plano, mas não conta em nada do acompanhamento (renovar, sem pasta, sem registro).
        UUID semAcesso = aluno(membro, "Aluno J sem acesso");
        publicarNaPasta(semAcesso, pasta(semAcesso, hoje.minusDays(30), hoje.plusDays(2)));
        aluno(membro, "Aluno K sem acesso e sem pasta");

        // Outra consultoria, com um aluno e uma pasta que também pediriam renovação: nada disso entra nas contas de cima.
        JsonNode outro = api.novoTreinador();
        UUID deFora = api.criarAluno(outro, "Aluno de outra consultoria");
        api.convidarEEntrar(outro, deFora);
        api.post("/alunos/" + deFora + "/pastas", outro,
                Map.of("titulo", "Pasta de fora", "inicio", hoje.minusDays(20), "fim", hoje.plusDays(1)), 200);

        JsonNode todos = painel(admin, false);
        assertThat(todos.path("pastasARenovar").asLong()).isEqualTo(2);
        // Mesma consulta da contagem: C (fim há 2 dias) antes de A (fim em 3), com o aluno e o fim.
        assertThat(nomesDaLista(todos.path("pastasParaRenovar"))).containsExactly("Aluno C terminou", "Aluno A vigente a renovar");
        JsonNode primeiro = todos.path("pastasParaRenovar").get(0);
        assertThat(primeiro.path("fim").asString()).isEqualTo(hoje.minusDays(2).toString());
        assertThat(primeiro.path("aluno").path("id").asString()).isEqualTo(c.toString());
        assertThat(primeiro.path("pasta").path("titulo").asString()).isEqualTo("Pasta fictícia");
        assertThat(primeiro.path("pasta").path("id").asString()).isNotEmpty();
        // Sem pasta vigente com período: todos os ativos menos A (B, C, D, E, F e H; G é inativo).
        assertThat(todos.path("alunosSemPastaComPeriodo").asLong()).isEqualTo(6);
        // O plano do aluno sem acesso termina em 2 dias, mas só o do Aluno A (com acesso) aparece; os dois sem acesso contam só em alunosSemAcesso.
        assertThat(todos.path("planosTerminando")).hasSize(1);
        assertThat(todos.path("planosTerminando").get(0).path("aluno").path("nome").asString()).isEqualTo("Aluno A vigente a renovar");
        assertThat(todos.path("alunosSemAcesso").asLong()).isEqualTo(2);
        assertThat(todos.path("alunosAtivos").asLong()).isEqualTo(9);

        // meus=true: cada um só vê os seus.
        JsonNode meusDoAdmin = painel(admin, true);
        assertThat(meusDoAdmin.path("pastasARenovar").asLong()).isEqualTo(1);
        assertThat(nomesDaLista(meusDoAdmin.path("pastasParaRenovar"))).containsExactly("Aluno A vigente a renovar");
        assertThat(meusDoAdmin.path("alunosSemPastaComPeriodo").asLong()).isEqualTo(1);
        JsonNode meusDoMembro = painel(membro, true);
        assertThat(meusDoMembro.path("pastasARenovar").asLong()).isEqualTo(1);
        assertThat(nomesDaLista(meusDoMembro.path("pastasParaRenovar"))).containsExactly("Aluno C terminou");
        assertThat(meusDoMembro.path("alunosSemPastaComPeriodo").asLong()).isEqualTo(5);
        // "Meus" não restringe quem não pede.
        assertThat(painel(membro, false).path("pastasARenovar").asLong()).isEqualTo(2);
        // A outra consultoria só vê a dela.
        JsonNode deles = painel(outro, false);
        assertThat(deles.path("pastasARenovar").asLong()).isEqualTo(1);
        assertThat(nomesDaLista(deles.path("pastasParaRenovar"))).containsExactly("Aluno de outra consultoria");
        assertThat(deles.path("alunosSemPastaComPeriodo").asLong()).isEqualTo(1);
    }

    @Test
    void listaDePastasARenovarTemTetoDeVinteMasAContagemPassa() throws Exception {
        for (int i = 0; i < 21; i++) {
            UUID aluno = alunoComAcesso(admin, "Aluno com pasta " + i);
            pasta(aluno, hoje.minusDays(40), hoje.minusDays(i));
        }
        JsonNode p = painel(admin, false);
        assertThat(p.path("pastasARenovar").asLong()).isEqualTo(21);
        assertThat(p.path("pastasParaRenovar")).hasSize(20);
        // Do fim mais antigo ao mais novo: o primeiro terminou há 20 dias.
        assertThat(p.path("pastasParaRenovar").get(0).path("fim").asString()).isEqualTo(hoje.minusDays(20).toString());
        assertThat(p.path("pastasParaRenovar").get(19).path("fim").asString()).isEqualTo(hoje.minusDays(1).toString());
    }

    @Test
    void semRegistroContaAlemDoTetoDaListaEOutraConsultoriaNaoEntra() throws Exception {
        // Nunca registraram, com treino publicado há 30 dias: contam (os dias vêm do primeiro treino publicado, 14/12).
        for (int i = 0; i < 21; i++) {
            api.publicarTreinoHa(admin, alunoComAcesso(admin, "Aluno sem registro " + i), 30, jdbc);
        }
        for (int i = 0; i < 3; i++) {
            api.publicarTreinoHa(admin, alunoComAcesso(membro, "Aluno sem registro do membro " + i), 30, jdbc);
        }
        // Sem treino publicado não tem como treinar: não entra (decisão do Gustavo, 14/12).
        alunoComAcesso(admin, "Aluno com acesso e sem treino publicado");
        // Sem acesso ao app: não registra, então não é "sem registro" (a contagem e a lista o deixam de fora).
        aluno(admin, "Aluno sem acesso e sem registro");
        // Um aluno do administrador que registrou hoje fica de fora.
        UUID registrou = aluno(admin, "Aluno que registrou hoje");
        registrarHoje(registrou);

        JsonNode todos = painel(admin, false);
        assertThat(todos.path("alunosSemRegistroTotal").asLong()).isEqualTo(24);
        assertThat(todos.path("alunosSemRegistro")).hasSize(20);
        todos.path("alunosSemRegistro").forEach(i -> assertThat(i.path("nome").asString()).isNotEqualTo("Aluno sem acesso e sem registro"));
        // Os ativos seguem todos (com e sem acesso): 21 + 3 + 1 que registrou + 1 sem acesso + 1 sem treino publicado.
        assertThat(todos.path("alunosAtivos").asLong()).isEqualTo(27);
        assertThat(todos.path("alunosSemAcesso").asLong()).isEqualTo(1);
        JsonNode meusDoAdmin = painel(admin, true);
        assertThat(meusDoAdmin.path("alunosSemRegistroTotal").asLong()).isEqualTo(21);
        assertThat(meusDoAdmin.path("alunosSemRegistro")).hasSize(20);
        assertThat(painel(membro, true).path("alunosSemRegistroTotal").asLong()).isEqualTo(3);
        // O N também vale para a contagem: com 1 dia o aluno que registrou hoje continua de fora.
        assertThat(api.get("/painel?dias=1", admin, 200).path("alunosSemRegistroTotal").asLong()).isEqualTo(24);

        // Outra consultoria: nada disto aparece, e as contagens são zero de verdade (não null).
        JsonNode outro = api.novoTreinador();
        JsonNode p = painel(outro, false);
        for (String campo : List.of("alunosSemRegistroTotal", "pastasARenovar", "alunosSemPastaComPeriodo", "alunosSemAcesso")) {
            assertThat(p.path(campo).isNull()).as(campo).isFalse();
            assertThat(p.path(campo).asLong()).as(campo).isZero();
        }
        assertThat(p.path("pastasParaRenovar")).isEmpty();
        assertThat(p.path("alunosSemRegistro")).isEmpty();
    }

    @Test
    void alunosSemAcessoSaoSubconjuntoDosAtivosEFiltramPorMeus() throws Exception {
        aluno(admin, "Aluno X sem acesso");
        UUID y = aluno(admin, "Aluno Y com acesso");
        api.convidarEEntrar(admin, y);
        UUID z = aluno(admin, "Aluno Z inativo sem acesso");
        api.patch("/alunos/" + z + "/situacao", admin, Map.of("ativo", false), 200);
        aluno(membro, "Aluno W sem acesso do membro");

        JsonNode todos = painel(admin, false);
        assertThat(todos.path("alunosAtivos").asLong()).isEqualTo(3);
        assertThat(todos.path("alunosSemAcesso").asLong()).isEqualTo(2);
        assertThat(todos.path("alunosSemAcesso").asLong()).isLessThanOrEqualTo(todos.path("alunosAtivos").asLong());
        assertThat(painel(admin, true).path("alunosSemAcesso").asLong()).isEqualTo(1);
        assertThat(painel(membro, true).path("alunosSemAcesso").asLong()).isEqualTo(1);

        JsonNode outro = api.novoTreinador();
        assertThat(painel(outro, false).path("alunosSemAcesso").asLong()).isZero();
    }

    @Test
    void alunosInativosContaSoInativosNaoAnonimizadosDoEscopoESemPermissaoExtra() throws Exception {
        UUID inativoDoAdmin = aluno(admin, "Aluno inativo do admin");
        api.patch("/alunos/" + inativoDoAdmin + "/situacao", admin, Map.of("ativo", false), 200);
        UUID inativoDoMembro = aluno(membro, "Aluno inativo do membro");
        api.patch("/alunos/" + inativoDoMembro + "/situacao", admin, Map.of("ativo", false), 200);
        // Ativo e anonimizado não contam.
        aluno(admin, "Aluno ativo do admin");
        String nomeAnonimizado = "Aluno anonimizado fictício";
        UUID anonimizado = aluno(admin, nomeAnonimizado);
        api.patch("/alunos/" + anonimizado + "/situacao", admin, Map.of("ativo", false), 200);
        api.post("/alunos/" + anonimizado + "/anonimizar", admin, Map.of("nomeConfirmado", nomeAnonimizado), 200);

        // Outra consultoria, com um aluno inativo: não entra na conta da primeira.
        JsonNode outro = api.novoTreinador();
        UUID inativoDeFora = api.criarAluno(outro, "Aluno inativo de outra consultoria");
        api.patch("/alunos/" + inativoDeFora + "/situacao", outro, Map.of("ativo", false), 200);

        JsonNode todos = painel(admin, false);
        assertThat(todos.path("alunosInativos").isNumber()).isTrue();
        assertThat(todos.path("alunosInativos").asLong()).isEqualTo(2);
        assertThat(todos.path("alunosAtivos").asLong()).isEqualTo(1);
        // "Meus": cada um só conta os inativos pelos quais é responsável.
        assertThat(painel(admin, true).path("alunosInativos").asLong()).isEqualTo(1);
        assertThat(painel(membro, true).path("alunosInativos").asLong()).isEqualTo(1);
        // Segue o alunosAtivos: sem permissão além da PAINEL_VER da rota, o número vem (não é null, nem zero escondido).
        JsonNode soPainel = membroCom(Set.of("PAINEL_VER"));
        assertThat(painel(soPainel, false).path("alunosInativos").isNull()).isFalse();
        assertThat(painel(soPainel, false).path("alunosInativos").asLong()).isEqualTo(2);
        // A outra consultoria só vê o dela.
        assertThat(painel(outro, false).path("alunosInativos").asLong()).isEqualTo(1);
    }

    @Test
    void consultoriaSemInativosTemZeroENaoNull() throws Exception {
        aluno(admin, "Aluno ativo qualquer");
        JsonNode p = painel(admin, false);
        assertThat(p.path("alunosInativos").isNull()).isFalse();
        assertThat(p.path("alunosInativos").asLong()).isZero();
    }

    @Test
    void semPermissaoAsContagensDePastaERegistroSaoNullNuncaZero() throws Exception {
        UUID a = alunoComAcesso(admin, "Aluno com pasta e sem registro");
        pasta(a, hoje.minusDays(20), hoje.plusDays(1));
        api.publicarTreinoHa(admin, a, 20, jdbc);
        JsonNode soPainel = membroCom(Set.of("PAINEL_VER", "ALUNO_LER"));

        JsonNode p = painel(soPainel, false);
        assertThat(p.path("pastasARenovar").isNull()).isTrue();
        assertThat(p.path("alunosSemPastaComPeriodo").isNull()).isTrue();
        assertThat(p.path("alunosSemRegistroTotal").isNull()).isTrue();
        assertThat(p.path("pastasParaRenovar")).isEmpty();
        assertThat(p.path("alunosSemRegistro")).isEmpty();
        // Sem acesso segue o alunosAtivos: sem permissão extra (o aluno do teste já tem acesso: zero de verdade, nunca null).
        assertThat(p.path("alunosSemAcesso").isNull()).isFalse();
        assertThat(p.path("alunosSemAcesso").asLong()).isZero();

        JsonNode completo = painel(admin, false);
        assertThat(completo.path("pastasARenovar").asLong()).isEqualTo(1);
        assertThat(completo.path("alunosSemRegistroTotal").asLong()).isEqualTo(1);
    }

    private static final List<String> CONTAGENS_DE_ATUALIZACAO = List.of("atualizacoesParaRevisar", "atualizacoesAtrasadas",
            "atualizacoesAvisaramAtraso", "atualizacoesProximas");

    @Test
    void contagensDeAtualizacaoSaoNullSemAsDuasPermissoesEZeroComElasESemNada() throws Exception {
        aluno(admin, "Aluno sem pasta e sem envio");

        // Sem as duas, ou só com ALUNO_SENSIVEL_LER (ATUALIZACAO_LER sozinha não existe: depende dela), o servidor não pode afirmar: null, nunca 0.
        for (Set<String> permissoes : List.of(Set.of("PAINEL_VER", "ALUNO_LER"),
                Set.of("PAINEL_VER", "ALUNO_LER", "ALUNO_SENSIVEL_LER"))) {
            JsonNode p = painel(membroCom(permissoes), false);
            for (String campo : CONTAGENS_DE_ATUALIZACAO) {
                assertThat(p.has(campo)).as(campo).isTrue();
                assertThat(p.path(campo).isNull()).as("%s com %s", campo, permissoes).isTrue();
            }
        }

        // Com as duas e nenhuma atualização para contar: zero de verdade (número, não null).
        for (JsonNode quem : List.of(admin, membroCom(Set.of("PAINEL_VER", "ALUNO_LER", "ALUNO_SENSIVEL_LER", "ATUALIZACAO_LER")))) {
            JsonNode p = painel(quem, false);
            for (String campo : CONTAGENS_DE_ATUALIZACAO) {
                assertThat(p.path(campo).isNumber()).as(campo).isTrue();
                assertThat(p.path(campo).asLong()).as(campo).isZero();
            }
        }
    }

    // ---- treinos concluídos nos últimos 7 dias (30/10) ----

    /** Um aluno com treino publicado e login, para enviar "Concluir treino" como ele. */
    private record AlunoLogado(JsonNode login, String versaoId, ApiDeTeste.TreinoDeTeste treino) { }

    private AlunoLogado logado(ApiDeTeste apiDoTreinador, JsonNode treinador, UUID aluno) throws Exception {
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        apiDoTreinador.publicarTreino(treinador, aluno, treino.conteudo());
        JsonNode login = apiDoTreinador.convidarEEntrar(treinador, aluno);
        String versaoId = apiDoTreinador.get("/aluno/painel", login, 200).path("treino").path("versaoId").asString();
        return new AlunoLogado(login, versaoId, treino);
    }

    /** Conclui (ou, com {@code resultado} nulo, reabre) a sessão do treino no dia. */
    private void concluir(AlunoLogado a, LocalDate dia, String resultado) throws Exception {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("id", UUID.randomUUID().toString());
        r.put("planoVersaoId", a.versaoId());
        r.put("sessaoUid", a.treino().sessaoUid().toString());
        r.put("data", dia.toString());
        r.put("concluida", resultado != null);
        r.put("resultado", resultado);
        r.put("duracaoSegundos", null);
        r.put("comentario", null);
        r.put("alteradoNoAparelhoEm", Instant.now().toString());
        if (resultado != null) {
            api.marcarSerie(a.login(), a.versaoId(), a.treino(), dia);
        }
        JsonNode resposta = api.post("/aluno/sessoes-concluidas", a.login(), Map.of("registros", List.of(r)), 200);
        assertThat(resposta.path("resultados").get(0).path("situacao").asString()).isEqualTo("ACEITO");
    }

    @Test
    void sessoesConcluidasDosSeteDiasContamCompletasEParciaisSoDoEscopo() throws Exception {
        AlunoLogado doAdmin = logado(api, admin, aluno(admin, "Aluno do admin"));
        AlunoLogado doMembro = logado(api, admin, aluno(membro, "Aluno do membro"));
        concluir(doAdmin, hoje, "COMPLETA");
        concluir(doAdmin, hoje.minusDays(6), "PARCIAL");       // o 7º dia da janela: entra
        concluir(doAdmin, hoje.minusDays(7), "COMPLETA");      // fora da janela
        concluir(doAdmin, hoje.minusDays(3), null);            // reaberta: não conta
        concluir(doMembro, hoje, "COMPLETA");

        // Outra consultoria, com sessão concluída hoje, não entra em conta nenhuma.
        JsonNode outro = api.novoTreinador();
        UUID alunoDeFora = api.criarAluno(outro, "Aluno de outra consultoria");
        concluir(logado(api, outro, alunoDeFora), hoje, "COMPLETA");

        assertThat(painel(admin, false).path("sessoesConcluidas7Dias").asLong()).isEqualTo(3);
        assertThat(painel(admin, true).path("sessoesConcluidas7Dias").asLong()).isEqualTo(2);
        assertThat(painel(membro, true).path("sessoesConcluidas7Dias").asLong()).isEqualTo(1);
        assertThat(painel(outro, false).path("sessoesConcluidas7Dias").asLong()).isEqualTo(1);
        // só número: nada de nome nem id junto
        assertThat(painel(admin, false).path("sessoesConcluidas7Dias").isNumber()).isTrue();
    }

    @Test
    void comRetornoLigadoENenhumaSessaoEZeroESemRegistroLerENull() throws Exception {
        aluno(admin, "Aluno sem treino concluído");
        assertThat(painel(admin, false).path("sessoesConcluidas7Dias").isNull()).isFalse();
        assertThat(painel(admin, false).path("sessoesConcluidas7Dias").asLong()).isZero();

        JsonNode soPainel = membroCom(Set.of("PAINEL_VER", "ALUNO_LER"));
        assertThat(painel(soPainel, false).path("sessoesConcluidas7Dias").isNull()).isTrue();
    }

    @Test
    void semRegistroVemPorDiasContandoDoPrimeiroTreinoPublicadoParaQuemNuncaRegistrou() throws Exception {
        UUID nunca = alunoComAcesso(admin, "Aluno A nunca registrou");
        api.publicarTreinoHa(admin, nunca, 30, jdbc);
        // Treino publicado há 2 dias, sem registro: ainda não passou de 7 dias.
        api.publicarTreinoHa(admin, alunoComAcesso(admin, "Aluno D com treino novo"), 2, jdbc);
        UUID dez = aluno(admin, "Aluno B parado há dez dias");
        registrarEm(dez, hoje.minusDays(10));
        UUID vinte = aluno(admin, "Aluno C parado há vinte dias");
        registrarEm(vinte, hoje.minusDays(20));

        JsonNode p = painel(admin, false);
        assertThat(p.path("alunosSemRegistroTotal").asLong()).isEqualTo(3);
        List<String> ordem = new ArrayList<>();
        p.path("alunosSemRegistro").forEach(i -> ordem.add(i.path("id").asString()));
        // Os dias de quem nunca registrou contam do primeiro treino publicado (30) e entram na mesma ordem.
        assertThat(ordem).containsExactly(nunca.toString(), vinte.toString(), dez.toString());
        JsonNode primeiro = p.path("alunosSemRegistro").get(0);
        assertThat(primeiro.path("dias").asInt()).isEqualTo(30);
        assertThat(primeiro.path("planoDesde").asString()).isEqualTo(hoje.minusDays(30).toString());
        assertThat(p.path("alunosSemRegistro").get(1).path("planoDesde").isNull()).isTrue();
        // A tela própria e o selo do menu usam a mesma regra: os números batem.
        JsonNode tela = api.get("/painel/sem-registro?dias=7", admin, 200);
        assertThat(tela.path("total").asLong()).isEqualTo(3);
        assertThat(tela.path("itens").get(0).path("id").asString()).isEqualTo(nunca.toString());
        assertThat(api.get("/painel/contadores-menu?dias=7", admin, 200).path("semRegistro").asLong()).isEqualTo(3);
    }

    @Test
    void telaSemRegistroTrazAListaInteiraOsQueVoltaramEPedeAsPermissoesDoCartao() throws Exception {
        for (int i = 0; i < 22; i++) {
            api.publicarTreinoHa(admin, alunoComAcesso(admin, "Aluno parado " + i), 15, jdbc);
        }
        UUID parado = aluno(admin, "Aluno com sessão");
        registrarEm(parado, hoje.minusDays(40));
        // Ficou 20 dias sem registro e voltou hoje: sai da lista e entra em "Voltaram a registrar".
        UUID voltou = aluno(admin, "Aluno que voltou");
        registrarEm(voltou, hoje.minusDays(20), hoje);

        JsonNode tela = api.get("/painel/sem-registro?dias=7", admin, 200);
        assertThat(tela.path("total").asLong()).isEqualTo(23);
        assertThat(tela.path("itens")).hasSize(23); // sem o teto de 20 do /painel
        JsonNode primeiro = tela.path("itens").get(0);
        assertThat(primeiro.path("id").asString()).isEqualTo(parado.toString());
        assertThat(primeiro.path("dias").asInt()).isEqualTo(40);
        assertThat(primeiro.path("ultimaSessao").asString()).isNotBlank();
        assertThat(tela.path("voltaram")).hasSize(1);
        assertThat(tela.path("voltaram").get(0).path("id").asString()).isEqualTo(voltou.toString());
        assertThat(tela.path("voltaram").get(0).path("voltouEm").asString()).isEqualTo(hoje.toString());
        assertThat(tela.path("voltaram").get(0).path("diasParado").asInt()).isEqualTo(20);
        assertThat(tela.path("avisosEnviados7Dias").asLong()).isZero();
        assertThat(tela.path("mensagem").asString()).contains("{primeiro_nome}").doesNotContain("{consultoria}");
        assertThat(api.get("/painel/sem-registro?dias=7", admin, 200).path("total").asLong())
                .isEqualTo(painel(admin, false).path("alunosSemRegistroTotal").asLong());

        // Outra consultoria não vê ninguém daqui; sem REGISTRO_LER, 403; dias fora da faixa, 400.
        assertThat(api.get("/painel/sem-registro?dias=7", api.novoTreinador(), 200).path("itens")).isEmpty();
        api.get("/painel/sem-registro", membroCom(Set.of("PAINEL_VER", "ALUNO_LER")), 403);
        api.get("/painel/sem-registro?dias=0", admin, 400);
        assertThat(api.get("/painel/contadores-menu", membroCom(Set.of("PAINEL_VER", "ALUNO_LER")), 200).path("semRegistro").isNull()).isTrue();
    }

    @Test
    void telaSemRegistroSeparaPorMotivoNoEscopoDeQuemPede() throws Exception {
        JsonNode membro = membroCom(Set.of("PAINEL_VER", "REGISTRO_LER", "ALUNO_LER"));
        // Tem acesso (foi convidado e criou a senha), mas nunca abriu uma sessão: o login do convite é desfeito à mão.
        UUID nuncaEntrou = alunoComAcesso(membro, "Aluno que nunca entrou");
        api.publicarTreinoHa(admin, nuncaEntrou, 30, jdbc);
        assertThat(jdbc.update("update usuario set ultimo_login_em = null where id = (select usuario_id from aluno where id = ?)",
                nuncaEntrou)).isEqualTo(1);
        UUID semRegistrar = alunoComAcesso(membro, "Aluno que entrou e não registrou");
        api.publicarTreinoHa(admin, semRegistrar, 20, jdbc);
        UUID parou = aluno(admin, "Aluno que parou");
        registrarEm(parou, hoje.minusDays(10));

        Map<String, JsonNode> itens = porId(api.get("/painel/sem-registro?dias=7", admin, 200).path("itens"));
        assertThat(itens.get(nuncaEntrou.toString()).path("motivo").asString()).isEqualTo("NUNCA_ENTROU");
        assertThat(itens.get(semRegistrar.toString()).path("motivo").asString()).isEqualTo("NAO_REGISTROU");
        assertThat(itens.get(parou.toString()).path("motivo").asString()).isEqualTo("PAROU");
        // "Meus alunos" continua valendo e outra consultoria não vê ninguém.
        assertThat(porId(api.get("/painel/sem-registro?dias=7&meus=true", membro, 200).path("itens")).keySet())
                .containsExactlyInAnyOrder(nuncaEntrou.toString(), semRegistrar.toString());
        assertThat(api.get("/painel/sem-registro?dias=7", api.novoTreinador(), 200).path("itens")).isEmpty();
    }

    /** Aluno com acesso que só lança cardio por conta própria, se tanto. */
    private record Cardista(UUID id, JsonNode login) {
    }

    private Cardista cardista(String nome, Integer treinoHaDias) throws Exception {
        UUID id = aluno(admin, nome);
        if (treinoHaDias != null) {
            api.publicarTreinoHa(admin, id, treinoHaDias, jdbc);
        }
        return new Cardista(id, api.convidarEEntrar(admin, id));
    }

    private void avulso(JsonNode login, UUID registro, LocalDate data, boolean removido) throws Exception {
        Map<String, Object> r = new LinkedHashMap<>(Map.of("id", registro.toString(), "data", data.toString(), "tipo", "ESTEIRA",
                "duracaoSeg", 1200, "removido", removido, "alteradoNoAparelhoEm", Instant.now().toString()));
        assertThat(api.post("/aluno/cardios", login, Map.of("registros", List.of(r)), 200)
                .path("resultados").get(0).path("situacao").asString()).isEqualTo("ACEITO");
    }

    private Map<String, JsonNode> porId(JsonNode lista) {
        Map<String, JsonNode> mapa = new LinkedHashMap<>();
        lista.forEach(i -> mapa.put(i.path("id").asString(), i));
        return mapa;
    }

    @Test
    void cardioAvulsoContaComoRegistroSemNuncaPorNinguemNaLista() throws Exception {
        Cardista soCardio = cardista("Aluno só com avulso recente", 30);
        avulso(soCardio.login(), UUID.randomUUID(), hoje.minusDays(1), false);
        Cardista apagou = cardista("Aluno que apagou o avulso", 30);
        UUID registro = UUID.randomUUID();
        avulso(apagou.login(), registro, hoje.minusDays(1), false);
        avulso(apagou.login(), registro, hoje.minusDays(1), true);
        Cardista semTreino = cardista("Aluno sem treino publicado", null);
        avulso(semTreino.login(), UUID.randomUUID(), hoje.minusDays(20), false);
        Cardista treinoNovo = cardista("Aluno com avulso antigo e treino novo", 2);
        avulso(treinoNovo.login(), UUID.randomUUID(), hoje.minusDays(30), false);
        UUID serieEAvulso = aluno(admin, "Aluno com série antiga e avulso depois");
        avulso(registrarEm(serieEAvulso, hoje.minusDays(20)), UUID.randomUUID(), hoje.minusDays(10), false);

        JsonNode tela = api.get("/painel/sem-registro?dias=7", admin, 200);
        Map<String, JsonNode> itens = porId(tela.path("itens"));
        assertThat(itens.keySet()).containsExactlyInAnyOrder(apagou.id().toString(), serieEAvulso.toString());
        JsonNode parado = itens.get(serieEAvulso.toString());
        assertThat(parado.path("ultimoRegistro").asString()).isEqualTo(hoje.minusDays(10).toString());
        assertThat(parado.path("dias").asInt()).isEqualTo(10);
        assertThat(parado.path("ultimaSessao").asString()).isEqualTo("Cardio avulso");
        assertThat(painel(admin, false).path("alunosSemRegistroTotal").asLong()).isEqualTo(2);
        assertThat(api.get("/painel/contadores-menu?dias=7", admin, 200).path("semRegistro").asLong()).isEqualTo(2);

        // Quem estava parado e fez um cardio voltou a registrar.
        avulso(apagou.login(), UUID.randomUUID(), hoje, false);
        JsonNode depois = api.get("/painel/sem-registro?dias=7", admin, 200);
        assertThat(porId(depois.path("itens")).keySet()).containsExactly(serieEAvulso.toString());
        Map<String, JsonNode> voltaram = porId(depois.path("voltaram"));
        assertThat(voltaram.keySet()).contains(apagou.id().toString()).doesNotContain(semTreino.id().toString());
        assertThat(voltaram.get(apagou.id().toString()).path("diasParado").asInt()).isEqualTo(30);

        // Na lista de alunos, quem só fez avulso deixa de ser "nunca registrou".
        assertThat(porId(api.get("/alunos?registro=NUNCA&tamanho=100", admin, 200).path("itens")).keySet())
                .doesNotContain(soCardio.id().toString(), semTreino.id().toString(), treinoNovo.id().toString());
    }

    private void registrarHoje(UUID aluno) throws Exception {
        registrarEm(aluno, hoje);
    }

    private JsonNode registrarEm(UUID aluno, LocalDate... datas) throws Exception {
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        api.publicarTreino(admin, aluno, treino.conteudo());
        JsonNode login = api.convidarEEntrar(admin, aluno);
        String versaoId = api.get("/aluno/painel", login, 200).path("treino").path("versaoId").asString();
        List<Map<String, Object>> registros = new ArrayList<>();
        for (LocalDate data : datas) {
            Map<String, Object> r = new LinkedHashMap<>();
            r.put("id", UUID.randomUUID().toString());
            r.put("planoVersaoId", versaoId);
            r.put("sessaoUid", treino.sessaoUid().toString());
            r.put("exercicioUid", treino.exercicioUid().toString());
            r.put("serieUid", treino.wsUid().toString());
            r.put("data", data.toString());
            r.put("carga", "50");
            r.put("repeticoes", 8);
            r.put("concluida", true);
            r.put("alteradoNoAparelhoEm", Instant.now().toString());
            registros.add(r);
        }
        JsonNode resposta = api.post("/aluno/execucoes/lote", login, Map.of("registros", registros), 200);
        resposta.path("resultados").forEach(x -> assertThat(x.path("situacao").asString()).isEqualTo("ACEITO"));
        return login;
    }
}
