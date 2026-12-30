package br.com.treinos.api.versao;

import br.com.treinos.api.versao.BloqueioDoAndroid.Nivel;
import br.com.treinos.api.versao.BloqueioDoAndroid.Regra;
import br.com.treinos.api.versao.ClienteDoApp.Tipo;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.mock.web.MockHttpServletRequest;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class BloqueioDoAndroidTest {

    private static final Instant AGORA = Instant.parse("2026-12-28T20:00:00Z");
    private static final String MINIMA = "202612281000";
    private static final String CHROME = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36";
    private static final String IPHONE = "overtraining/12 CFNetwork/1498.700.2 Darwin/23.6.0";

    private static MockHttpServletRequest pedido(String cliente, String agente, String versao) {
        var r = new MockHttpServletRequest();
        if (cliente != null) r.addHeader("X-Treinos-Cliente", cliente);
        if (agente != null) r.addHeader("User-Agent", agente);
        if (versao != null) r.addHeader(ClienteDoApp.HEADER, versao);
        return r;
    }

    private static boolean barra(Nivel nivel, MockHttpServletRequest r) {
        Regra regra = Regra.de(nivel.name(), MINIMA, "todos", "", "", AGORA);
        return ClienteDoApp.de(r).filter(c -> regra.barra(c, Nivel.BLOQUEIO, () -> "x@exemplo.test")).isPresent();
    }

    @ParameterizedTest
    @EnumSource(Nivel.class)
    void soOAndroidAntigoEBarrado(Nivel nivel) {
        boolean esperado = nivel == Nivel.BLOQUEIO || nivel == Nivel.TOTAL;
        assertThat(barra(nivel, pedido("nativo", "okhttp/4.12.0", null))).as("Android sem versão").isEqualTo(esperado);
        assertThat(barra(nivel, pedido("nativo", "Dalvik/2.1.0 (Linux; U; Android 14)", null))).as("Dalvik").isEqualTo(esperado);
        assertThat(barra(nivel, pedido("nativo", "okhttp/4.12.0", "android/202612280959/abc123"))).as("abaixo").isEqualTo(esperado);

        assertThat(barra(nivel, pedido("nativo", "okhttp/4.12.0", "android/202612281000/abc123"))).as("na mínima").isFalse();
        assertThat(barra(nivel, pedido("nativo", "okhttp/4.12.0", "android/202612281200"))).as("acima").isFalse();
        assertThat(barra(nivel, pedido("nativo", "okhttp/4.12.0", "android"))).as("Android que não leu a própria versão").isEqualTo(esperado);
        assertThat(barra(nivel, pedido("nativo", "Dalvik/2.1.0 (Linux; U; Android 14)", "lixo"))).as("Dalvik com cabeçalho ilegível").isEqualTo(esperado);
        assertThat(barra(nivel, pedido("nativo", IPHONE, "ios"))).as("iPhone com cabeçalho ilegível").isFalse();
        assertThat(barra(nivel, pedido("nativo", "OvertrainingDesktop/0.3.0", "lixo"))).as("computador com cabeçalho ilegível").isFalse();
        assertThat(barra(nivel, pedido(null, CHROME, "android"))).as("Chrome no Android com cabeçalho ilegível").isFalse();
        // A web instalada na tela inicial se identifica como o navegador.
        assertThat(barra(nivel, pedido("web", CHROME, "lixo"))).as("web da tela inicial com cabeçalho ilegível").isFalse();
        assertThat(barra(nivel, pedido("nativo", IPHONE, null))).as("iPhone sem versão").isFalse();
        assertThat(barra(nivel, pedido("nativo", IPHONE, "ios/202001010000"))).as("iPhone velho").isFalse();
        assertThat(barra(nivel, pedido("nativo", "OvertrainingDesktop/0.3.0", null))).as("computador").isFalse();
        assertThat(barra(nivel, pedido("nativo", null, null))).as("nativo sem user agent").isFalse();
        assertThat(barra(nivel, pedido("nativo", "curl/8", null))).as("nativo desconhecido").isFalse();
        assertThat(barra(nivel, pedido(null, CHROME, null))).as("Chrome no Android").isFalse();
        assertThat(barra(nivel, pedido(null, CHROME, "web/202001010000"))).as("web velha").isFalse();
        assertThat(barra(nivel, pedido(null, "okhttp/4.12.0", null))).as("okhttp que não é o app").isFalse();
    }

    @Test
    void leOTipoAVersaoEARuntime() {
        assertThat(ClienteDoApp.de(pedido("nativo", "okhttp/4", "android/202612281000/abc"))).contains(new ClienteDoApp(Tipo.ANDROID, "202612281000", "abc"));
        assertThat(ClienteDoApp.de(pedido(null, CHROME, "web/202612281000"))).contains(new ClienteDoApp(Tipo.WEB, "202612281000", null));
        assertThat(ClienteDoApp.de(pedido("nativo", "OvertrainingDesktop/0.3.0", "web/202612281000"))).contains(new ClienteDoApp(Tipo.COMPUTADOR, "0.3.0", null));
        assertThat(ClienteDoApp.de(pedido("nativo", "okhttp/4", "web/202612281000"))).as("tipo que não casa: vale o user agent")
                .contains(new ClienteDoApp(Tipo.ANDROID, null, null));
        assertThat(ClienteDoApp.de(pedido("nativo", "curl/8", "lixo"))).as("nativo desconhecido").isEmpty();
        assertThat(ClienteDoApp.de(pedido(null, CHROME, "web/" + "9".repeat(500)))).isEmpty();
    }

    /** Config ausente, vazia ou inválida: desligado. */
    @ParameterizedTest
    @CsvSource(nullValues = "-", value = {
            "-,-,-", "'','',''", "BLOQUEIO,-,todos", "BLOQUEIO,'',todos", "BLOQUEIO,abc,todos", "BLOQUEIO,202613401000,todos",
            "BLOQUEIO,202602301000,todos", "BLOQUEIO,-202612281757,todos", "BLOQUEIO,2026-12-28,todos", "BLOQUEIO,209912281000,todos", "BLOQUEIO,202612281000,-",
            "BLOQUEIO,202612281000,''", "BLOQUEIO,202612281000,nao-e-email", "BLOQUEIO,202612281000,'a@x.test,b@x.test'",
            "LIGADO,202612281000,todos", "true,202612281000,todos", "-,202612281000,todos"})
    void configInvalidaDesliga(String nivel, String minima, String para) {
        assertThat(Regra.de(nivel, minima, para, null, null, AGORA).nivel()).isEqualTo(Nivel.DESLIGADO);
    }

    @Test
    void umaContaSo() {
        Regra regra = Regra.de(" bloqueio ", MINIMA, " Teste@Exemplo.test ", null, null, AGORA);
        var antigo = new ClienteDoApp(Tipo.ANDROID, null, null);
        assertThat(regra.barra(antigo, Nivel.BLOQUEIO, () -> "teste@exemplo.test")).isTrue();
        assertThat(regra.barra(antigo, Nivel.BLOQUEIO, () -> "outra@exemplo.test")).isFalse();
        assertThat(regra.barra(antigo, Nivel.BLOQUEIO, () -> null)).isFalse();
        assertThat(regra.barra(antigo, Nivel.TOTAL, () -> "teste@exemplo.test")).as("BLOQUEIO não barra a renovação").isFalse();
    }

    @Test
    void mensagemPeloDestino() {
        assertThat(Regra.de("BLOQUEIO", MINIMA, "todos", "", "", AGORA).mensagem())
                .isEqualTo("Esta versão do app não funciona mais. Abra overtraining.app no Chrome e entre com a mesma conta.");
        assertThat(Regra.de("BLOQUEIO", MINIMA, "todos", "https://exemplo.test/app.apk", "", AGORA).mensagem())
                .isEqualTo("Tem uma versão nova do app. Baixe em https://exemplo.test/app.apk e instale por cima. "
                        + "Não desinstale, para não perder treinos ainda não enviados.");
        for (String ruim : new String[] {"http://exemplo.test/a.apk", "javascript:alert(1)", "exemplo.test/a.apk", "https://", "a b"}) {
            assertThat(Regra.de("BLOQUEIO", MINIMA, "todos", ruim, "", AGORA).apkUrl()).as(ruim).isEmpty();
        }
    }

    /** A ficha usa a mínima mesmo com o nível desligado; sem como saber, nada. */
    @Test
    void situacaoParaAFicha() {
        var semMinima = new BloqueioDoAndroid("", "", "", "", "");
        var comMinima = new BloqueioDoAndroid("", "202612010000", "", "https://exemplo.test/app.apk", "");
        var antigo = new ClienteDoApp(Tipo.ANDROID, null, null);
        var abaixo = new ClienteDoApp(Tipo.ANDROID, "202611300100", "fp");

        assertThat(semMinima.situacaoDe(antigo)).isEqualTo(new SituacaoDoApp(SituacaoDoApp.Situacao.ANDROID_ANTIGO, null, null));
        assertThat(semMinima.situacaoDe(abaixo)).as("sem mínima").isNull();
        assertThat(comMinima.situacaoDe(abaixo)).isEqualTo(new SituacaoDoApp(SituacaoDoApp.Situacao.DESATUALIZADO,
                Instant.parse("2026-11-30T01:00:00Z"), "https://exemplo.test/app.apk"));
        assertThat(comMinima.situacaoDe(new ClienteDoApp(Tipo.ANDROID, "202612010000", null)).situacao()).isEqualTo(SituacaoDoApp.Situacao.ATUALIZADO);
        assertThat(semMinima.situacaoDe(new ClienteDoApp(Tipo.WEB, "202601010000", null)).situacao()).isEqualTo(SituacaoDoApp.Situacao.ATUALIZADO);
        assertThat(comMinima.situacaoDe(new ClienteDoApp(Tipo.WEB, null, null))).as("aba web antiga").isNull();
        assertThat(comMinima.situacaoDe(new ClienteDoApp(Tipo.IOS, null, null))).isNull();
        assertThat(comMinima.situacaoDe(new ClienteDoApp(Tipo.IOS, "202601010000", null))).isNull();
        assertThat(comMinima.situacaoDe(new ClienteDoApp(Tipo.COMPUTADOR, "0.3.0", null))).isNull();
    }

    @Test
    void oPushDoAvisoExigeAsDuasChaves() {
        assertThat(new BloqueioDoAndroid("AVISO", "202612010000", "todos", "", "").avisoPorPush()).isFalse();
        assertThat(new BloqueioDoAndroid("", "202612010000", "todos", "", "true").avisoPorPush()).isFalse();
        assertThat(new BloqueioDoAndroid("AVISO", "202612010000", "todos", "", "sim").avisoPorPush()).isFalse();
        assertThat(new BloqueioDoAndroid("AVISO", "202612010000", "todos", "", "true").avisoPorPush()).isTrue();
    }
}
