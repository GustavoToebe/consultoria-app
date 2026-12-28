package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

/** A reserva do teto da mensagem é atômica no banco: chamadas simultâneas nunca somam mais que o saldo. */
@AutoConfigureMockMvc
class CreditosDoAgenteIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private CreditosDoAgente creditos;

    @Test
    void dezEnviosSimultaneosNuncaPassamDoSaldo() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode admin = api.novoTreinador();
        UUID consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
        TenantContext.executarComo(consultoria, () -> {
            creditos.garantirLinha();
            return null;
        });
        // franquia da suíte (5) + 1000 avulsos = três tetos de 300 e uma sobra de 105
        jdbc.update("update agente_saldo set saldo_avulso = 1000 where consultoria_id = ?", consultoria);

        List<CreditosDoAgente.Reserva> reservas = emParalelo(10, () -> {
            try {
                return TenantContext.executarComo(consultoria, creditos::reservarMensagem);
            } catch (ConflictException semSaldo) {
                return null;
            }
        }).stream().filter(Objects::nonNull).toList();

        assertThat(reservas).hasSize(4);
        assertThat(reservas.stream().mapToLong(CreditosDoAgente.Reserva::total).sum()).isEqualTo(1005);

        // cada uma gastou muito mais do que reservou: o acerto cobra só o que há
        var proxima = reservas.iterator();
        List<Long> cobrados = emParalelo(reservas.size(), () -> {
            CreditosDoAgente.Reserva r;
            synchronized (proxima) {
                r = proxima.next();
            }
            return TenantContext.executarComo(consultoria, () -> creditos.liquidar(r, 10_000));
        });

        assertThat(cobrados.stream().mapToLong(Long::longValue).sum()).isEqualTo(1005);
        assertThat(jdbc.queryForMap("select usados_no_ciclo, saldo_avulso from agente_saldo where consultoria_id = ?", consultoria))
                .containsEntry("usados_no_ciclo", 5L).containsEntry("saldo_avulso", 0L);
    }

    private static <T> List<T> emParalelo(int vezes, Callable<T> chamada) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(vezes);
        try {
            CountDownLatch largada = new CountDownLatch(1);
            List<Future<T>> futuros = new ArrayList<>();
            for (int i = 0; i < vezes; i++) {
                futuros.add(pool.submit(() -> {
                    largada.await();
                    return chamada.call();
                }));
            }
            largada.countDown();
            List<T> r = new ArrayList<>();
            for (Future<T> f : futuros) r.add(f.get());
            return r;
        } finally {
            pool.shutdownNow();
        }
    }
}
