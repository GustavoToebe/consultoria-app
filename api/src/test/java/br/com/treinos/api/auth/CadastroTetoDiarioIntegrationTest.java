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
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Teto diário dos pedidos de cadastro (protege a cota de e-mails): acima dele o pedido responde o mesmo 202 sem gravar nem
 * enviar. O contador do dia é um só para o banco da suíte inteira (que já pode ter passado de 1 antes desta classe), então o teste
 * só afirma sobre o segundo de dois e-mails novos: com teto 1, ele com certeza ficou de fora.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.limites.cadastro-dia-total=1")
class CadastroTetoDiarioIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    @Test
    void acimaDoTetoDoDiaRespondeOMesmo202SemGravarNemEnviar() throws Exception {
        String primeiro = ApiDeTeste.emailUnico("teto-a");
        String segundo = ApiDeTeste.emailUnico("teto-b");

        String respostaDoPrimeiro = pedir(primeiro);
        String respostaDoSegundo = pedir(segundo);

        assertThat(respostaDoSegundo).isEqualTo(respostaDoPrimeiro);
        // prova síncrona: o pedido é gravado antes de o envio sair; sem gravação, nada sai
        assertThat(banco.queryForObject("select count(*) from cadastro_pendente where email = ?", Integer.class, segundo)).isZero();
        assertThat(ApiDeTeste.mensagensDeCadastro(segundo)).isEmpty();
    }

    private String pedir(String email) throws Exception {
        MvcResult r = mvc.perform(post("/auth/cadastro-treinador").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("nomeConsultoria", "Consultoria " + email, "nome", "Pessoa Fictícia",
                        "email", email)))).andReturn();
        assertThat(r.getResponse().getStatus()).isEqualTo(202);
        return r.getResponse().getContentAsString();
    }
}
