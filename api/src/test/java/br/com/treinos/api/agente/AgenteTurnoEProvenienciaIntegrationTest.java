package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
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
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;

/** O que a V237 guarda: tipo e aluno fixo da conversa, a trava de um turno e a proveniência da resposta. Dados fictícios. */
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
        Map<String, Object> corpo = aluno == null ? Map.of() : Map.of("alunoContextoId", aluno);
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
        pegar(consultoria, deAluno, usuario, Instant.now()).orElseThrow();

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
}
