package br.com.treinos.api.numerospublicos;

import br.com.treinos.api.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/** O teto é o da logo, em balde próprio; baixo só aqui. */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.limites.logo-ip=3")
class NumerosPublicosLimiteIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;

    @Test
    void limitePorIpDa429ComRetryAfterSemTravarOutroIp() throws Exception {
        for (int i = 0; i < 3; i++) {
            assertThat(consultar("198.51.100.91").getResponse().getStatus()).isEqualTo(200);
        }
        MvcResult limitada = consultar("198.51.100.91");
        assertThat(limitada.getResponse().getStatus()).isEqualTo(429);
        assertThat(limitada.getResponse().getHeader("Retry-After")).isNotBlank();
        assertThat(consultar("198.51.100.92").getResponse().getStatus()).isEqualTo(200);
    }

    private MvcResult consultar(String ip) throws Exception {
        return mvc.perform(get("/publico/numeros").with(req -> {
            req.setRemoteAddr(ip);
            return req;
        })).andReturn();
    }
}
