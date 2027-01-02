package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.termos.Termos;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Tipo e aluno fixo da conversa, um turno por conversa e por pessoa, o saldo sob envios simultâneos e a proveniência da resposta, que
 * decide o que o histórico ainda mostra e reenvia. Dados fictícios.
 */
@AutoConfigureMockMvc
class AgenteTurnoEProvenienciaIntegrationTest extends AbstractIntegrationTest {

    private static final Duration PRAZO = Duration.ofMinutes(2);

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private AgenteConversaRepository conversas;
    @Autowired private AgenteMensagemRepository mensagens;
    @Autowired private AgenteEnvolvidosRepository envolvidos;
    @Autowired private TransactionTemplate transacao;
    @Autowired private CreditosDoAgente creditos;
    @Autowired private ConversasDoAgente doAgente;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;
    private UUID usuario;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        usuario = UUID.fromString(admin.path("usuario").path("id").asString());
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, usuario);
    }

    private UUID novaConversa(UUID aluno) throws Exception {
        Map<String, Object> corpo = aluno == null ? Map.of() : Map.of("alunoId", aluno);
        return UUID.fromString(api.post("/agente/conversas", admin, corpo, 200).path("id").asString());
    }

    private Optional<Instant> pegar(UUID tenant, UUID conversa, UUID quem, Instant agora) {
        return TenantContext.executarComo(tenant, () -> conversas.pegarTurno(conversa, quem, agora, PRAZO));
    }

    private void soltar(UUID tenant, UUID conversa, Instant chave) {
        TenantContext.executarComo(tenant, () -> {
            conversas.soltarTurno(conversa, chave);
            return null;
        });
    }

    @Test
    void umTurnoPorVezSoDaPropriaPessoaEConsultoria() throws Exception {
        UUID conversa = novaConversa(null);
        JsonNode outro = api.novoTreinador();
        UUID outraConsultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                outro.path("usuario").path("id").asString());
        Instant agora = Instant.now();

        assertThat(pegar(outraConsultoria, conversa, usuario, agora)).isEmpty();
        assertThat(pegar(consultoria, conversa, UUID.randomUUID(), agora)).isEmpty();
        Instant chave = pegar(consultoria, conversa, usuario, agora).orElseThrow();
        assertThat(pegar(consultoria, conversa, usuario, agora)).isEmpty();
        soltar(outraConsultoria, conversa, chave);
        assertThat(pegar(consultoria, conversa, usuario, agora)).isEmpty();
        soltar(consultoria, conversa, chave);
        Instant segunda = pegar(consultoria, conversa, usuario, agora).orElseThrow();
        // vencida, outro pedido toma; quem chegou atrasado para soltar não mexe na trava nova
        Instant depois = agora.plus(PRAZO).plusSeconds(1);
        assertThat(pegar(consultoria, conversa, usuario, depois)).isPresent();
        soltar(consultoria, conversa, segunda);
        assertThat(pegar(consultoria, conversa, usuario, depois)).isEmpty();
    }

    @Test
    void pedidosSimultaneosPegamUmTurnoSo() throws Exception {
        UUID conversa = novaConversa(null);
        Instant agora = Instant.now();
        List<Callable<Boolean>> pedidos = new ArrayList<>();
        for (int i = 0; i < 10; i++) pedidos.add(() -> pegar(consultoria, conversa, usuario, agora).isPresent());
        int pegaram = 0;
        try (var fila = Executors.newFixedThreadPool(10)) {
            for (var f : fila.invokeAll(pedidos)) if (f.get()) pegaram++;
        }
        assertThat(pegaram).isEqualTo(1);
    }

    @Test
    void tipoEAlunoFicamFixosEGravarOTurnoNaoSoltaATrava() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício");
        UUID outro = api.criarAluno(admin, "Outro Aluno Fictício");
        UUID geral = novaConversa(null);
        UUID deAluno = novaConversa(aluno);
        assertThat(pegar(consultoria, deAluno, usuario, Instant.now())).isPresent();

        // o que abrir um turno faz com a conversa, mesmo pedindo outro aluno
        TenantContext.executarComo(consultoria, () -> {
            transacao.executeWithoutResult(t -> conversas.findById(deAluno).orElseThrow().tocar(outro, Instant.now()));
            return null;
        });

        TenantContext.executarComo(consultoria, () -> {
            assertThat(conversas.findById(geral).orElseThrow().getTipo()).isEqualTo(AgenteConversa.Tipo.GERAL);
            AgenteConversa c = conversas.findById(deAluno).orElseThrow();
            assertThat(c.getTipo()).isEqualTo(AgenteConversa.Tipo.ALUNO);
            assertThat(c.getAlunoContextoId()).isEqualTo(aluno);
            return null;
        });
        // o save da conversa no turno não apagou a trava
        assertThat(pegar(consultoria, deAluno, usuario, Instant.now())).isEmpty();
    }

    @Test
    void provenienciaEMetricasFicamNaResposta() throws Exception {
        UUID conversa = novaConversa(null);
        api.post("/agente/conversas/" + conversa + "/mensagens", admin, Map.of("texto", "Oi"), 200);

        TenantContext.executarComo(consultoria, () -> {
            transacao.executeWithoutResult(t -> {
                AgenteMensagem resposta = mensagens.findByConversaIdOrderByCriadoEmAsc(conversa).get(1);
                resposta.provar("[\"AGENTE_USAR\"]", "[\"SAUDE\"]");
                resposta.medir(AgenteMensagem.Modo.CONSULTA, AgenteMensagem.Resultado.RESPONDIDA, 1234,
                        new BigDecimal("0.0012345"));
            });
            List<Object[]> linhas = envolvidos.dasConversas(List.of(conversa));
            Object[] provada = linhas.stream().filter(l -> l[4] != null).findFirst().orElseThrow();
            assertThat(provada[3]).isEqualTo(AgenteMensagem.ASSISTENTE);
            assertThat((String) provada[4]).contains("AGENTE_USAR");
            assertThat((String) provada[5]).contains("SAUDE");
            return null;
        });
        assertThat(jdbc.queryForMap("select modo, resultado, duracao_ms, custo_usd from agente_mensagem"
                + " where conversa_id = ? and papel = 'ASSISTENTE'", conversa))
                .containsEntry("modo", "CONSULTA").containsEntry("resultado", "RESPONDIDA").containsEntry("duracao_ms", 1234)
                .containsEntry("custo_usd", new BigDecimal("0.001235"));
    }

    // ---- pela API ----

    private JsonNode enviar(JsonNode login, UUID conversa, String texto, int esperado) throws Exception {
        return api.post("/agente/conversas/" + conversa + "/mensagens", login, Map.of("texto", texto), esperado);
    }

    private JsonNode administrador() throws Exception {
        return membroDoPerfil(jdbc.queryForObject("select id::text from perfil where consultoria_id = ? and nome = 'Administrador'",
                String.class, consultoria));
    }

    private JsonNode membroDoPerfil(String perfil) throws Exception {
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício",
                "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private static void usar(String ferramenta, String entradaJson, String resposta) {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), ferramenta, entradaJson),
                ProvedorDoAgenteDeTeste.texto(resposta));
    }

    private String lida(UUID conversa) throws Exception {
        return api.get("/agente/conversas/" + conversa, admin, 200).toString();
    }

    /** Sem texto, sem título, e nada da conversa na mensagem seguinte. */
    private void ocultaENaoReenvia(UUID conversa) throws Exception {
        assertThat(lida(conversa)).doesNotContain("RESERVADA").contains("\"oculta\":true");
        JsonNode lista = api.get("/agente/conversas", admin, 200);
        assertThat(lista.toString()).doesNotContain("RESERVADA");
        ProvedorDoAgenteDeTeste.limpar();
        enviar(admin, conversa, "Outra pergunta", 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst()).doesNotContain("RESERVADA");
    }

    @Test
    void trocarDeAlunoEhOutraConversaEAsFerramentasSoLeemODaConversa() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Da Conversa");
        UUID outro = api.criarAluno(admin, "Outro Fictício Alheio");
        UUID conversa = novaConversa(aluno);

        // o corpo antigo, pedindo outro aluno, é ignorado; e o modelo não troca o aluno
        usar("ler_contexto_aluno", "{\"alunoId\":\"" + outro + "\"}", "Não li.");
        api.post("/agente/conversas/" + conversa + "/mensagens", admin, Map.of("texto", "Oi", "alunoContextoId", outro), 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Só consulto o aluno desta conversa")
                .doesNotContain("Fictício Alheio");
        // sem id na entrada, o aluno é o da conversa
        usar("ler_contexto_aluno", "{}", "Li.");
        enviar(admin, conversa, "Resuma", 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Aluno Fictício Da Conversa").doesNotContain("Fictício Alheio");
        assertThat(api.get("/agente/conversas/" + conversa, admin, 200).path("alunoContextoId").asString()).isEqualTo(aluno.toString());

        usar("ler_contexto_aluno", "{}", "Geral não lê.");
        enviar(admin, novaConversa(null), "Resuma", 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Esta conversa é geral");
    }

    @Test
    void cadaRespostaGuardaOQueExigeEAsMetricas() throws Exception {
        UUID aluno = UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Métricas", "objetivo", "Objetivo fictício"), 200)
                .path("id").asString());
        api.post("/termos/aceite", api.convidarEEntrar(admin, aluno), Map.of("versao", Termos.VERSAO), 200);
        UUID conversa = novaConversa(aluno);
        usar("ler_contexto_aluno", "{}", "Li.");
        enviar(admin, conversa, "Resuma", 200);

        Map<String, Object> m = jdbc.queryForMap("select permissoes_exigidas::text as exigidas, sensibilidades::text as sensibilidades,"
                + " alunos_citados::text as alunos, modo, resultado, duracao_ms, custo_usd from agente_mensagem"
                + " where conversa_id = ? and papel = 'ASSISTENTE'", conversa);
        // as do perfil que a ferramenta leu a mais (objetivo, planos) entram junto das da política
        assertThat((String) m.get("exigidas")).contains("AGENTE_USAR", "ALUNO_LER", "ALUNO_SENSIVEL_LER", "TREINO_LER", "DIETA_LER")
                .contains("ACEITE_DO_ALUNO").doesNotContain("TODOS_OS_ALUNOS");
        assertThat((String) m.get("sensibilidades")).contains("SAUDE");
        assertThat((String) m.get("alunos")).contains(aluno.toString());
        assertThat(m).containsEntry("modo", "CONSULTA").containsEntry("resultado", "RESPONDIDA");
        assertThat(m.get("duracao_ms")).isNotNull();
        assertThat((BigDecimal) m.get("custo_usd")).isPositive();

        UUID ajuda = novaConversa(null);
        usar("buscar_ajuda", "{\"busca\":\"agenda\"}", "Fica na Agenda.");
        enviar(admin, ajuda, "Onde fica?", 200);
        assertThat(jdbc.queryForObject("select modo from agente_mensagem where conversa_id = ? and papel = 'ASSISTENTE'", String.class,
                ajuda)).isEqualTo("AJUDA");
    }

    @Test
    void consentimentoRetiradoOcultaOQueLeuSaudeEEnquantoValeERenviado() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Aceite");
        JsonNode login = api.convidarEEntrar(admin, aluno);
        api.post("/termos/aceite", login, Map.of("versao", Termos.VERSAO), 200);
        UUID conversa = novaConversa(aluno);
        usar("ver_exames_aluno", "{}", "RESPOSTA-RESERVADA");
        enviar(admin, conversa, "PERGUNTA-RESERVADA", 200);

        ProvedorDoAgenteDeTeste.limpar();
        enviar(admin, conversa, "E mais?", 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getFirst()).contains("RESPOSTA-RESERVADA");
        assertThat(lida(conversa)).contains("RESPOSTA-RESERVADA");

        assertThat(jdbc.update("delete from aceite_termo where usuario_id = (select usuario_id from aluno where id = ?)", aluno))
                .isPositive();
        ocultaENaoReenvia(conversa);
    }

    @Test
    void respostaSemProvenienciaECarteiraRestringidaDepoisDeSomarAConsultoriaOcultam() throws Exception {
        UUID antiga = novaConversa(null);
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("RESPOSTA-RESERVADA"));
        enviar(admin, antiga, "PERGUNTA-RESERVADA", 200);
        jdbc.update("update agente_mensagem set permissoes_exigidas = null where conversa_id = ?", antiga);
        ocultaENaoReenvia(antiga);

        // um total da consultoria inteira não volta a quem passou a ver só os próprios alunos
        String perfil = api.post("/perfis", admin, Map.of("nome", "Agenda fictícia", "permissoes",
                List.of("AGENTE_USAR", "AGENDA_LER", "ALUNO_LER")), 200).path("id").asString();
        JsonNode membro = membroDoPerfil(perfil);
        UUID soma = UUID.fromString(api.post("/agente/conversas", membro, Map.of(), 200).path("id").asString());
        usar("ver_agenda", "{}", "RESPOSTA-RESERVADA");
        enviar(membro, soma, "PERGUNTA-RESERVADA", 200);
        assertThat(api.get("/agente/conversas/" + soma, membro, 200).toString()).contains("RESPOSTA-RESERVADA");
        jdbc.update("update perfil set so_proprios_alunos = true where id = ?::uuid", perfil);
        api.get("/agente/conversas/" + soma, membro, 404);
    }

    @Test
    void conversaDeAlunoQueFicouSemOAlunoEstaFechada() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Fechada");
        UUID conversa = novaConversa(aluno);
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("RESPOSTA-RESERVADA"));
        enviar(admin, conversa, "PERGUNTA-RESERVADA", 200);
        jdbc.update("update agente_conversa set aluno_contexto_id = null where id = ?", conversa);

        ProvedorDoAgenteDeTeste.limpar();
        enviar(admin, conversa, "Continua", 404);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
        assertThat(lida(conversa)).doesNotContain("RESERVADA");
    }

    @Test
    void duploEnvioDa409PorConversaEPorPessoaEOTurnoEhSolto() throws Exception {
        UUID conversa = novaConversa(null);
        UUID outraDaMesmaPessoa = novaConversa(null);
        JsonNode colega = administrador();
        UUID doColega = UUID.fromString(api.post("/agente/conversas", colega, Map.of(), 200).path("id").asString());
        // o turno em andamento reserva o teto: o colega precisa de saldo além dos 5 da suíte
        TenantContext.executarComo(consultoria, () -> {
            creditos.garantirLinha();
            return null;
        });
        jdbc.update("update agente_saldo set saldo_avulso = 1000 where consultoria_id = ?", consultoria);
        CountDownLatch chegou = new CountDownLatch(1);
        CountDownLatch libera = new CountDownLatch(1);
        ProvedorDoAgenteDeTeste.ROTEIRO.addLast(p -> {
            chegou.countDown();
            esperar(libera);
            return ProvedorDoAgenteDeTeste.texto("Pronto.");
        });

        try (var fila = Executors.newSingleThreadExecutor()) {
            var primeiro = fila.submit(() -> enviar(admin, conversa, "Oi", 200));
            esperar(chegou);
            for (UUID c : List.of(conversa, outraDaMesmaPessoa)) {
                assertThat(enviar(admin, c, "Oi", 409).path("codigo").asString()).isEqualTo("AGENTE_EM_ANDAMENTO");
            }
            enviar(colega, doColega, "Oi", 200);
            libera.countDown();
            primeiro.get();
        }
        enviar(admin, outraDaMesmaPessoa, "Agora sim", 200);
        assertThat(jdbc.queryForObject("select count(*) from agente_mensagem where conversa_id = ?", Integer.class, conversa))
                .isEqualTo(2);
    }

    @Test
    void dezEnviosSimultaneosNuncaPassamDoSaldo() throws Exception {
        List<JsonNode> logins = new ArrayList<>(List.of(admin));
        for (int i = 0; i < 9; i++) logins.add(administrador());
        List<UUID> ids = new ArrayList<>();
        for (JsonNode login : logins) {
            ids.add(UUID.fromString(api.post("/agente/conversas", login, Map.of(), 200).path("id").asString()));
        }
        // cada chamada gasta muito mais que a franquia inteira (5 na suíte)
        var caro = ProvedorDoAgenteDeTeste.texto("Pronto.");
        for (int i = 0; i < 10; i++) {
            ProvedorDoAgenteDeTeste.enfileirar(new ProvedorDoAgente.Resposta(caro.conteudo(), "end_turn",
                    new UsoDoProvedor(500_000, 0, 0, 0)));
        }
        List<Callable<Integer>> pedidos = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            JsonNode login = logins.get(i);
            UUID conversa = ids.get(i);
            pedidos.add(() -> mvc.perform(MockMvcRequestBuilders.post("/agente/conversas/" + conversa + "/mensagens")
                    .header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                    .contentType("application/json").content("{\"texto\":\"Corrida\"}")).andReturn().getResponse().getStatus());
        }
        List<Integer> status = new ArrayList<>();
        try (var fila = Executors.newFixedThreadPool(10)) {
            for (var f : fila.invokeAll(pedidos)) status.add(f.get());
        }

        assertThat(status).contains(200).containsOnly(200, 409);
        assertThat(jdbc.queryForMap("select usados_no_ciclo, saldo_avulso from agente_saldo where consultoria_id = ?", consultoria))
                .containsEntry("usados_no_ciclo", 5L).containsEntry("saldo_avulso", 0L);
        assertThat(jdbc.queryForObject("select coalesce(sum(creditos_consumidos), 0) from agente_mensagem where consultoria_id = ?",
                Long.class, consultoria)).isEqualTo(5);
    }

    private long saldo(String coluna) {
        return jdbc.queryForObject("select " + coluna + " from agente_saldo where consultoria_id = ?", Long.class, consultoria);
    }

    private long cobradoNaUltima(UUID conversa) {
        return jdbc.queryForObject("select creditos_consumidos from agente_mensagem where conversa_id = ? and papel = 'ASSISTENTE'"
                + " order by criado_em desc limit 1", Long.class, conversa);
    }

    private int reservasAbertas() {
        return jdbc.queryForObject("select count(*) from agente_mensagem where consultoria_id = ? and reserva_ciclo is not null",
                Integer.class, consultoria);
    }

    /** Como o processo morto no meio do turno deixa: a franquia toda debitada e a reserva na linha da resposta vazia. */
    private void morrerNoMeio(UUID conversa) {
        jdbc.update("update agente_mensagem set reserva_mensal = 5, reserva_avulso = 0, criado_em = now() - interval '1 hour',"
                + " reserva_ciclo = (select ciclo_inicio from agente_saldo where consultoria_id = ?)"
                + " where conversa_id = ? and papel = 'ASSISTENTE'", consultoria, conversa);
        jdbc.update("update agente_saldo set usados_no_ciclo = 5 where consultoria_id = ?", consultoria);
    }

    @Test
    void reservaDeTurnoMortoVoltaUmaVezSoNoSaldoOuNoProximoTurno() throws Exception {
        UUID morta = novaConversa(null);
        enviar(admin, morta, "Oi", 200);
        assertThat(reservasAbertas()).isZero();

        morrerNoMeio(morta);
        for (int i = 0; i < 2; i++) {
            assertThat(api.get("/agente/creditos", admin, 200).path("disponivelTotal").asInt()).isEqualTo(5);
        }
        assertThat(reservasAbertas()).isZero();

        morrerNoMeio(morta);
        UUID outra = novaConversa(null);
        enviar(admin, outra, "Oi", 200); // sem a devolução seria 409
        assertThat(saldo("usados_no_ciclo")).isEqualTo(cobradoNaUltima(outra));
        assertThat(reservasAbertas()).isZero();
    }

    @Test
    void turnoQueAcabaDepoisDeAReservaVoltarCobraSemDevolverDeNovo() throws Exception {
        UUID conversa = novaConversa(null);
        enviar(admin, conversa, "Oi", 200);
        jdbc.update("update agente_saldo set usados_no_ciclo = 5, saldo_avulso = 1000 where consultoria_id = ?", consultoria);
        ProvedorDoAgenteDeTeste.ROTEIRO.addLast(p -> {
            jdbc.update("update agente_mensagem set criado_em = now() - interval '1 hour' where reserva_ciclo is not null"
                    + " and consultoria_id = ?", consultoria);
            CompletableFuture.runAsync(() -> TenantContext.executarComo(consultoria, () -> {
                doAgente.devolverReservasVencidas(PRAZO);
                return null;
            })).join();
            return ProvedorDoAgenteDeTeste.texto("Pronto.");
        });
        enviar(admin, conversa, "Demorado", 200);
        assertThat(saldo("saldo_avulso")).isEqualTo(1000 - cobradoNaUltima(conversa));
        assertThat(reservasAbertas()).isZero();
    }

    @Test
    void conversaApagadaNoMeioDoTurnoDevolveAReservaUmaVezSo() throws Exception {
        UUID conversa = novaConversa(null);
        enviar(admin, conversa, "Oi", 200);
        jdbc.update("update agente_saldo set usados_no_ciclo = 0, saldo_avulso = 1000 where consultoria_id = ?", consultoria);

        TenantContext.executarComo(consultoria, () -> {
            var turno = doAgente.abrirTurno(conversa, "Demorado", null, PRAZO, ForcaDoOver.EQUILIBRADO, 0, null);
            // passou do prazo, a reserva voltou e a conversa saiu (retenção ou anonimização)
            jdbc.update("update agente_mensagem set criado_em = now() - interval '1 hour' where id = ?", turno.mensagemDoAssistenteId());
            doAgente.devolverReservasVencidas(PRAZO);
            assertThat(saldo("saldo_avulso") + 5 - saldo("usados_no_ciclo")).isEqualTo(1005);
            jdbc.update("delete from agente_conversa where id = ?", conversa);

            long cobrado = doAgente.concluirTurno(turno.mensagemDoAssistenteId(), "Pronto.", turno.reserva(), false, 1,
                    new ContextoDoAgente(null, ""), AgenteMensagem.Resultado.RESPONDIDA,
                    PRAZO.toMillis() + 1, BigDecimal.ZERO, PRAZO,
                    new AgenteMensagem.Medidas(ForcaDoOver.EQUILIBRADO, "claude-haiku-5-5", "2", UsoDoProvedor.ZERO, null, 0));

            assertThat(cobrado).isEqualTo(1);
            assertThat(saldo("saldo_avulso") + 5 - saldo("usados_no_ciclo")).isEqualTo(1005 - cobrado);
            return null;
        });
    }

    private static void esperar(CountDownLatch trava) {
        try {
            assertThat(trava.await(30, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }
}
