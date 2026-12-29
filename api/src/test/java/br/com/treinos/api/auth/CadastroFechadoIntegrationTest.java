package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.EmailDeTeste;
import br.com.treinos.api.termos.Termos;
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
 * Cadastro público de treinador fechado ({@code TREINOS_CADASTRO_ABERTO=false}, o padrão; abre pelo ambiente depois do Turnstile). O
 * pedido responde 404 para qualquer e-mail, antes de tudo (sem gravar pedido nem mandar e-mail, sem dizer se ele já tem conta), e a
 * configuração pública avisa o app para esconder o link.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.cadastro.aberto=false")
class CadastroFechadoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    @Test
    void cadastroFechadoResponde404SemCriarContaNemRevelarOEmail() throws Exception {
        String email = ApiDeTeste.emailUnico("fechado");
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/auth/cadastro-treinador").contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(ApiDeTeste.pedidoDeCadastro("Consultoria Fictícia", "Pessoa Fictícia", email))))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.codigo").value("NAO_ENCONTRADO"));
        }
        // nem a conta nasceu (o login falha como com qualquer e-mail desconhecido) nem o pedido (nada a confirmar)
        mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", email, "senha", ApiDeTeste.SENHA))))
                .andExpect(status().isUnauthorized());
        assertThat(banco.queryForObject("select count(*) from cadastro_pendente where email = ?", Integer.class, email)).isZero();
        assertThat(EmailDeTeste.para(email)).isEmpty();
    }

    @Test
    void cepDoCadastroFechadoResponde404() throws Exception {
        // Sem o cadastro, a rota pública do CEP não existe: não vira repasse público do serviço de CEP.
        mvc.perform(post("/publico/cadastro-treinador/cep").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("cep", "85807-677"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("NAO_ENCONTRADO"));
    }

    @Test
    void confirmacaoFechadaResponde404() throws Exception {
        mvc.perform(post("/auth/cadastro-treinador/confirmar").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("codigo", "codigo-ficticio", "senha", ApiDeTeste.SENHA, "aceitouTermos", true, "versaoTermos", Termos.VERSAO))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("NAO_ENCONTRADO"));
    }

    @Test
    void consultaDoLinkFechadaResponde404() throws Exception {
        mvc.perform(post("/auth/cadastro-treinador/consultar").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("codigo", "codigo-ficticio"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("NAO_ENCONTRADO"));
    }

    @Test
    void configuracaoPublicaDizQueOCadastroEstaFechado() throws Exception {
        mvc.perform(get("/publico/configuracao"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cadastroAberto").value(false));
    }
}
