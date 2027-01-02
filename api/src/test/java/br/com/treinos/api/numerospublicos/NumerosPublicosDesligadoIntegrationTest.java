package br.com.treinos.api.numerospublicos;

import br.com.treinos.api.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.numeros-publicos.habilitado=false")
class NumerosPublicosDesligadoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;

    @Test
    void desligadoDa404() throws Exception {
        mvc.perform(get("/publico/numeros")).andExpect(status().isNotFound());
    }
}
