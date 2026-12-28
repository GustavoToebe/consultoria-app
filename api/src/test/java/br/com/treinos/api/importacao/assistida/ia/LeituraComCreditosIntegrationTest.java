package br.com.treinos.api.importacao.assistida.ia;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.agente.CreditosDoAgente;
import br.com.treinos.api.exames.LeitorDeExameIa;
import br.com.treinos.api.tenant.TenantContext;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * A leitura com IA gasta os créditos do assistente (franquia 5 na suíte): custo real, devolução na falha, sem saldo nada sai,
 * corrida e isolamento. O provedor é um servidor local de mentira. Só dados fictícios.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {"treinos.importacao.ia.provedor=claude", "treinos.importacao.ia.claude-api-key=chave-ficticia-de-teste",
        "treinos.importacao.ia.enviar-dados-ao-provedor=true", "treinos.importacao.ia.enviar-arquivo-ao-provedor=true",
        "treinos.exames.leitura-ia=true"})
class LeituraComCreditosIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private RoteadorInterpretadorIa roteador;
    @Autowired private InterpretadorClaude claude;
    @Autowired private LeitorDeExameIa exames;
    @Autowired private CreditosDoAgente creditos;
    @Autowired private CreditosDaLeitura leitura;

    private HttpServer servidor;
    private final AtomicInteger chamadas = new AtomicInteger();
    private volatile int status = 200;
    private volatile CountDownLatch segurar;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        servidor.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        servidor.createContext("/v1/messages", troca -> {
            chamadas.incrementAndGet();
            String pedido = new String(troca.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            if (segurar != null) {
                try {
                    segurar.await(10, TimeUnit.SECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
            byte[] bytes = (pedido.contains("\"stream\":true") ? STREAM : LAUDO).getBytes(StandardCharsets.UTF_8);
            troca.sendResponseHeaders(status, bytes.length);
            try (OutputStream saida = troca.getResponseBody()) {
                saida.write(bytes);
            }
        });
        servidor.start();
        URI endereco = URI.create("http://127.0.0.1:" + servidor.getAddress().getPort() + "/v1/messages");
        claude.endereco = endereco;
        ReflectionTestUtils.setField(exames, "endereco", endereco);
        ReflectionTestUtils.setField(exames, "espera", Duration.ZERO);
        roteador.espera = Duration.ZERO;
        consultoria = novaConsultoria();
    }

    @AfterEach
    void descer() {
        servidor.stop(0);
    }

    // 2.000 de entrada e 6.000 de saída no Haiku = US$ 0,0032 = 4 créditos de US$ 0,001.
    private static final String STREAM = "data: {\"type\":\"message_start\",\"message\":{\"model\":\"modelo-ficticio\",\"usage\":{\"input_tokens\":2000,\"output_tokens\":1}}}\n\n"
            + "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"{\\\"grupos\\\": [{\\\"treino\\\": "
            + "{\\\"sessoes\\\": [{\\\"nome\\\": \\\"Treino A\\\", \\\"exercicios\\\": [{\\\"nome\\\": \\\"Supino reto\\\", "
            + "\\\"series\\\": [{\\\"quantidade\\\": 3, \\\"repsMin\\\": 8}]}]}]}}]}\"}}\n\n"
            + "data: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":6000}}\n\n"
            + "data: {\"type\":\"message_stop\"}\n\n";
    private static final String LAUDO = "{\"content\":[{\"type\":\"text\",\"text\":\"{\\\"coletas\\\":[]}\"}],"
            + "\"usage\":{\"input_tokens\":2000,\"output_tokens\":6000}}";

    private UUID novaConsultoria() throws Exception {
        var login = new ApiDeTeste(mvc, json).semBibliotecaAutomatica().novoTreinador();
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
    }

    private RoteadorInterpretadorIa.ExecucaoInterpretacao ler(UUID id) {
        return TenantContext.executarComo(id, () -> roteador.interpretarComModo(
                new ContextoIa("texto", "TEXTO_LIVRE", List.of(), "supino 3x8", List.of(), Map.of())));
    }

    private long usados(UUID id) {
        return jdbc.queryForList("select usados_no_ciclo from agente_saldo where consultoria_id = ?", Long.class, id)
                .stream().findFirst().orElse(0L);
    }

    private long cobrancasNaAuditoria(UUID id) {
        return jdbc.queryForObject("select count(*) from auditoria where consultoria_id = ? and acao = 'LEITURA_IA_COBRADA'",
                Long.class, id);
    }

    @Test
    void cobraOCustoRealSoDaConsultoriaQueLeu() throws Exception {
        UUID outra = novaConsultoria();

        assertThat(ler(consultoria).modoEfetivo()).isEqualTo("IA");

        assertThat(usados(consultoria)).isEqualTo(4);
        assertThat(reservas(consultoria)).isZero();
        assertThat(usados(outra)).isZero();
        assertThat(cobrancasNaAuditoria(consultoria)).isEqualTo(1);
        assertThat(cobrancasNaAuditoria(outra)).isZero();
    }

    private long reservas(UUID id) {
        return jdbc.queryForObject("select count(*) from agente_reserva_leitura where consultoria_id = ?", Long.class, id);
    }

    private void envelhecer(UUID id) {
        jdbc.update("update agente_reserva_leitura set criado_em = now() - interval '2 hours' where consultoria_id = ?", id);
    }

    @Test
    void reservaDeLeituraMortaVoltaDepoisDoPrazoENaoVoltaDuasVezes() throws Exception {
        UUID outra = novaConsultoria();
        TenantContext.executarComo(outra, () -> leitura.reservar());
        envelhecer(outra);
        // franquia 5 toda presa em leituras cujo processo "morreu" antes do acerto
        var mortas = new java.util.ArrayList<CreditosDoAgente.Reserva>();
        for (int i = 0; i < 5; i++) mortas.add(TenantContext.executarComo(consultoria, () -> leitura.reservar()));
        assertThat(usados(consultoria)).isEqualTo(5);
        TenantContext.executarComo(consultoria, () -> {
            creditos.devolverLeiturasVencidas(); // no prazo: fica
            return null;
        });
        assertThat(usados(consultoria)).isEqualTo(5);
        envelhecer(consultoria);

        assertThat(ler(consultoria).modoEfetivo()).isEqualTo("IA"); // a própria leitura devolve antes de reservar

        assertThat(usados(consultoria)).isEqualTo(4);
        assertThat(reservas(consultoria)).isZero();
        assertThat(usados(outra)).isEqualTo(1); // cada consultoria só mexe no que é dela
        assertThat(reservas(outra)).isEqualTo(1);

        // a que acaba depois de vencida cobra o custo sem devolver de novo o que já voltou
        TenantContext.executarComo(consultoria, () -> creditos.liquidar(mortas.getFirst(), 1));
        assertThat(usados(consultoria)).isEqualTo(5);
    }

    @Test
    void consultarOSaldoDevolveAReservaDeLeituraMorta() throws Exception {
        var api = new ApiDeTeste(mvc, json).semBibliotecaAutomatica();
        var login = api.novoTreinador();
        UUID id = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                login.path("usuario").path("id").asString());
        TenantContext.executarComo(id, () -> leitura.reservar());
        envelhecer(id);

        assertThat(api.get("/agente/creditos", login, 200).path("usadosNoCiclo").asLong()).isZero();
        assertThat(reservas(id)).isZero();
    }

    @Test
    void falhaDoProvedorDevolveAReserva() {
        status = 500;

        assertThat(ler(consultoria).motivoFallback()).isEqualTo("ERRO_PROVEDOR");

        assertThat(usados(consultoria)).isZero();
        assertThat(cobrancasNaAuditoria(consultoria)).isZero();
    }

    @Test
    void comUmCreditoSobrandoDuasLeiturasAoMesmoTempoDeixamPassarUmaSoESemSaldoNadaSai() throws Exception {
        TenantContext.executarComo(consultoria, () -> {
            creditos.garantirLinha();
            return null;
        });
        jdbc.update("update agente_saldo set usados_no_ciclo = 4 where consultoria_id = ?", consultoria);
        segurar = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var a = pool.submit(() -> ler(consultoria));
            var b = pool.submit(() -> ler(consultoria));
            // a que ficou sem saldo termina sem esperar o provedor
            for (int i = 0; i < 100 && !a.isDone() && !b.isDone(); i++) {
                Thread.sleep(50);
            }
            segurar.countDown();
            assertThat(List.of(a.get().modoEfetivo(), b.get().modoEfetivo())).containsExactlyInAnyOrder("IA", "REGRAS");
        }
        assertThat(chamadas).hasValue(1);
        assertThat(usados(consultoria)).isEqualTo(5);

        assertThat(ler(consultoria).motivoFallback()).isEqualTo(CreditosDaLeitura.SEM_SALDO);
        assertThat(chamadas).hasValue(1);
    }

    @Test
    void oLaudoLidoPelaIaTambemGastaESemSaldoRecusaAntesDeEnviar() {
        var texto = List.of("Glicose 92 mg/dL");
        TenantContext.executarComo(consultoria, () -> exames.ler(texto, List.of()));
        assertThat(usados(consultoria)).isEqualTo(4);

        jdbc.update("update agente_saldo set usados_no_ciclo = 5 where consultoria_id = ?", consultoria);
        assertThatThrownBy(() -> TenantContext.executarComo(consultoria, () -> exames.ler(texto, List.of())))
                .isInstanceOf(ConflictException.class).hasMessage("Seus créditos de IA acabaram.");
        assertThat(chamadas).hasValue(1);
    }
}
