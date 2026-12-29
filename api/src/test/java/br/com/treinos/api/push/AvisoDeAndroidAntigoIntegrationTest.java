package br.com.treinos.api.push;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.versao.BloqueioDoAndroid;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** O push do AVISO com o Expo de mentira: nada sai sem as duas chaves; ligado, uma vez por pessoa e só ao Android antigo. */
@AutoConfigureMockMvc
class AvisoDeAndroidAntigoIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private AvisoDeAndroidAntigo aviso;
    @Autowired private BloqueioDoAndroid bloqueio;
    private Object desligado;

    @BeforeEach
    void preparar() {
        EXPO.zerar();
        EXPO.modo(ExpoFalso.Modo.OK);
        desligado = ReflectionTestUtils.getField(bloqueio, "regra");
    }

    @AfterEach
    void desligar() {
        ReflectionTestUtils.setField(bloqueio, "regra", desligado);
    }

    private void configurar(String nivel, String push) {
        ReflectionTestUtils.setField(bloqueio, "regra", ReflectionTestUtils.getField(
                new BloqueioDoAndroid(nivel, "202612010000", "todos", "", push), "regra"));
    }

    /** Abre o app com a versão dada (nula = antigo) e registra um aparelho Android; devolve o token. */
    private String aparelho(JsonNode login, String caminho, String versao) throws Exception {
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        var req = MockMvcRequestBuilders.put(caminho).header("X-Treinos-Cliente", "nativo").header("User-Agent", "okhttp/4.12.0")
                .header("Authorization", ApiDeTeste.bearer(login)).contentType("application/json")
                .content(json.writeValueAsString(Map.of("token", token, "plataforma", "ANDROID")));
        if (versao != null) {
            req.header("X-Treinos-Versao", versao);
        }
        assertThat(mvc.perform(req).andReturn().getResponse().getStatus()).isEqualTo(204);
        return token;
    }

    @Test
    void soSaiComAsDuasChavesUmaVezEParaOAntigo() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        String doTreinador = aparelho(treinador, "/eu/push-token", null);
        String doAluno = aparelho(api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno Fictício")), "/aluno/push-token", null);
        String doAtual = aparelho(api.convidarEEntrar(treinador, api.criarAluno(treinador, "Outro Fictício")), "/aluno/push-token",
                "android/202612020000/fp");

        for (String[] c : new String[][] {{"", ""}, {"AVISO", ""}, {"", "true"}, {"BLOQUEIO", "true"}, {"TOTAL", "true"}}) {
            configurar(c[0], c[1]);
            assertThat(aviso.rodar()).isZero();
        }
        assertThat(EXPO.chamadas()).isEmpty();

        configurar("AVISO", "true");
        EXPO.modo(ExpoFalso.Modo.ERRO_500);
        aviso.rodar();
        EXPO.zerar();
        EXPO.modo(ExpoFalso.Modo.OK);
        aviso.rodar(); // a falha soltou a reserva
        assertThat(EXPO.destinatarios()).contains(doTreinador, doAluno).doesNotContain(doAtual);
        assertThat(EXPO.chamadas().getFirst().corpo()).contains("Atualize o app")
                .contains("Esta versão do app vai parar de funcionar. Abra overtraining.app no Chrome e entre com a mesma conta.");
        EXPO.zerar();
        aviso.rodar();
        assertThat(EXPO.destinatarios()).doesNotContain(doTreinador, doAluno);
    }
}
