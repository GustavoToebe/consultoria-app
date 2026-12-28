package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.termos.Termos;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Limites do cadastro com confirmação, baixos só aqui: por e-mail (o pedido acima do limite responde o mesmo 202 sem gravar nem
 * enviar, para não dizer se o e-mail existe) e a confirmação por IP (429 com {@code Retry-After}). A suíte toda confirma de
 * 127.0.0.1 no mesmo banco, então a confirmação usa IPs próprios; o teto do dia tem a sua classe
 * ({@link CadastroTetoDiarioIntegrationTest}), porque o contador dele é um só para o banco inteiro.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = {"treinos.limites.cadastro-email-hora=2", "treinos.limites.cadastro-confirmar-ip=2"})
class CadastroComConfirmacaoLimitesIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    @Test
    void acimaDoLimitePorEmailRespondeOMesmo202SemGravarNemEnviar() throws Exception {
        String email = ApiDeTeste.emailUnico("limite-email");
        String primeiro = pedir(email);
        ApiDeTeste.aguardarMensagemDeCadastro(email, 0);
        pedir(email);
        ApiDeTeste.aguardarMensagemDeCadastro(email, 1);
        String hashDoSegundo = hash(email);

        String terceiro = pedir(email);

        assertThat(terceiro).isEqualTo(primeiro);
        // prova síncrona: o pedido é gravado antes de o envio sair; sem gravação, nada sai
        assertThat(hash(email)).as("o terceiro não trocou o código").isEqualTo(hashDoSegundo);
        assertThat(ApiDeTeste.mensagensDeCadastro(email)).hasSize(2);
    }

    @Test
    void confirmacaoTemLimitePorIpMesmoComCodigoValido() throws Exception {
        String email = ApiDeTeste.emailUnico("limite-ip");
        pedir(email);
        String codigo = ApiDeTeste.codigoDoCadastro(ApiDeTeste.aguardarMensagemDeCadastro(email, 0));
        String ip = "198.51.100.41";

        assertThat(confirmar(OpaqueTokenGenerator.gerar(), ip).getResponse().getStatus()).isEqualTo(404);
        assertThat(confirmar(OpaqueTokenGenerator.gerar(), ip).getResponse().getStatus()).isEqualTo(404);
        MvcResult limitada = confirmar(codigo, ip);

        assertThat(limitada.getResponse().getStatus()).isEqualTo(429);
        assertThat(limitada.getResponse().getHeader("Retry-After")).isNotBlank();
        assertThat(banco.queryForObject("select count(*) from usuario where lower(email) = ?", Integer.class, email)).isZero();
        // outro IP ainda confirma com o mesmo código: o limite não gastou o link
        assertThat(confirmar(codigo, "198.51.100.42").getResponse().getStatus()).isEqualTo(200);
    }

    private String pedir(String email) throws Exception {
        MvcResult r = mvc.perform(post("/auth/cadastro-treinador").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(ApiDeTeste.pedidoDeCadastro("Consultoria " + email, "Pessoa Fictícia", email)))).andReturn();
        assertThat(r.getResponse().getStatus()).isEqualTo(202);
        return r.getResponse().getContentAsString();
    }

    private MvcResult confirmar(String codigo, String ip) throws Exception {
        return mvc.perform(post("/auth/cadastro-treinador/confirmar").header("X-Treinos-Cliente", "nativo").with(req -> {
            req.setRemoteAddr(ip);
            return req;
        }).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("codigo", codigo, "senha", ApiDeTeste.SENHA, "aceitouTermos", true, "versaoTermos", Termos.VERSAO)))).andReturn();
    }

    private String hash(String email) {
        return banco.queryForObject("select codigo_hash from cadastro_pendente where email = ?", String.class, email);
    }
}
