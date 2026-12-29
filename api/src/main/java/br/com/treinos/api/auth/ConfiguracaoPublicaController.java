package br.com.treinos.api.auth;

import br.com.treinos.api.versao.BloqueioDoAndroid;
import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/**
 * O que o app precisa saber antes do login: se há verificação humana e qual a chave pública do widget (trocar a chave não
 * exige novo build) e se o cadastro público de treinador está aberto (fechado, o app esconde o link). Só a chave
 * pública sai daqui; o segredo nunca. A landing ({@code www}) também lê esta rota, por GET sem credencial ({@code SecurityConfig}).
 * {@code androidApkUrl} só aparece com {@code TREINOS_ANDROID_APK_URL}: sem ela o app não oferece APK e o aluno no Android recebe o PWA.
 * O Overtraining Desktop lê {@code desktopVersaoMinima} (só presente quando configurada) para avisar quem precisa atualizar.
 */
@RestController
@RequestMapping(ConfiguracaoPublicaController.CAMINHO)
public class ConfiguracaoPublicaController {

    public static final String CAMINHO = "/publico/configuracao";

    public record Configuracao(boolean verificacaoHumana, String siteKey, boolean cadastroAberto, int cadastroValidadeHoras,
                               boolean otpEmailDisponivel,
                               @JsonInclude(JsonInclude.Include.NON_EMPTY) String desktopVersaoMinima,
                               @JsonInclude(JsonInclude.Include.NON_EMPTY) String androidApkUrl) {
    }

    private final VerificacaoHumana verificacao;
    private final CadastroTreinadorService cadastro;
    private final OtpAlunoService otp;
    private final String desktopVersaoMinima;
    private final BloqueioDoAndroid bloqueioDoAndroid;

    public ConfiguracaoPublicaController(VerificacaoHumana verificacao, CadastroTreinadorService cadastro, OtpAlunoService otp,
                                         @Value("${treinos.desktop.versao-minima:}") String desktopVersaoMinima,
                                         BloqueioDoAndroid bloqueioDoAndroid) {
        this.verificacao = verificacao;
        this.cadastro = cadastro;
        this.otp = otp;
        this.desktopVersaoMinima = desktopVersaoMinima.trim();
        this.bloqueioDoAndroid = bloqueioDoAndroid;
    }

    /**
     * {@code cadastroAberto} segue a mesma regra do pedido: aberto pela variável e com envio de e-mail de verdade (senão 503).
     * {@code cadastroValidadeHoras}: o prazo do link do cadastro.
     * {@code otpEmailDisponivel}: há envio de e-mail de verdade para o código do aluno; sem ele a entrada do aluno fica na senha.
     */
    @GetMapping
    public ResponseEntity<Configuracao> configuracao() {
        boolean ligada = verificacao.habilitada();
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(Duration.ofMinutes(5)).cachePublic())
                .body(new Configuracao(ligada, ligada ? verificacao.siteKey() : "", cadastro.aberto() && cadastro.emailDisponivel(),
                        cadastro.validadeHoras(), otp.disponivel(), desktopVersaoMinima, bloqueioDoAndroid.apkUrl()));
    }
}
