package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Cadastro aberto, mas sem envio de e-mail "de verdade" (o provedor {@code log} só finge o envio e a suíte não o aceita aqui):
 * ninguém receberia o link, então o pedido responde 503 {@code CADASTRO_INDISPONIVEL} sem gravar e a configuração pública esconde
 * o cadastro.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.cadastro.aceita-provedor-log=false")
class CadastroSemEmailDeVerdadeIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    @Test
    void pedidoResponde503SemGravar() throws Exception {
        String email = ApiDeTeste.emailUnico("sem-email");
        mvc.perform(post("/auth/cadastro-treinador").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("nomeConsultoria", "Consultoria Fictícia", "nome", "Pessoa Fictícia",
                                "email", email))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.codigo").value("CADASTRO_INDISPONIVEL"));
        assertThat(banco.queryForObject("select count(*) from cadastro_pendente where email = ?", Integer.class, email)).isZero();
    }

    @Test
    void configuracaoPublicaDizQueOCadastroEstaFechado() throws Exception {
        mvc.perform(get("/publico/configuracao"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cadastroAberto").value(false));
    }
}
