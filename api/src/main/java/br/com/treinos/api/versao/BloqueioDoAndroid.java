package br.com.treinos.api.versao;

import br.com.treinos.api.integracao.AcessoBloqueadoException;
import br.com.treinos.api.integracao.AcessoPorDireitos;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.Locale;
import java.util.function.Supplier;

/**
 * Aposentadoria do APK antigo, ligada só pelo ambiente ({@code TREINOS_ANDROID_*}). Tudo desligado por padrão; valor vazio ou
 * inválido desliga e avisa no log, sem impedir a subida. Só atinge Android nativo sem versão ou abaixo da mínima. Não é controle de
 * segurança: não abre nada que a autenticação recusaria.
 */
@Component
public class BloqueioDoAndroid {

    /** AVISO: tudo funciona. BLOQUEIO: recusa entrar e ler, aceita renovar e enviar. TOTAL: recusa também renovar. */
    public enum Nivel { DESLIGADO, AVISO, BLOQUEIO, TOTAL }

    static final String NAVEGADOR = "Esta versão do app não funciona mais. Abra overtraining.app no Chrome e entre com a mesma conta.";
    static final String AVISO_NAVEGADOR =
            "Esta versão do app vai parar de funcionar. Abra overtraining.app no Chrome e entre com a mesma conta.";
    static final String TODOS = "todos";

    private static final Logger LOG = LoggerFactory.getLogger(BloqueioDoAndroid.class);

    /** {@code para}: {@value #TODOS}, o e-mail da conta de teste ou vazio (ninguém). {@code apkUrl} vazia = o destino é o navegador. */
    record Regra(Nivel nivel, String minima, String para, String apkUrl, boolean avisoPush) {

        private static final DateTimeFormatter VERSAO =
                DateTimeFormatter.ofPattern("uuuuMMddHHmm").withResolverStyle(ResolverStyle.STRICT);

        static Regra de(String nivel, String minima, String para, String apkUrl, String avisoPush, Instant agora) {
            String versao = versaoValida(limpo(minima), agora);
            String alvo = limpo(para).toLowerCase(Locale.ROOT);
            alvo = TODOS.equals(alvo) || alvo.matches("[^\\s@,;]+@[^\\s@,;]+") ? alvo : "";
            Nivel lido = Nivel.DESLIGADO;
            for (Nivel n : Nivel.values()) {
                if (n.name().equalsIgnoreCase(limpo(nivel))) {
                    lido = n;
                }
            }
            return new Regra(versao.isEmpty() || alvo.isEmpty() ? Nivel.DESLIGADO : lido, versao, alvo, urlValida(limpo(apkUrl)),
                    "true".equalsIgnoreCase(limpo(avisoPush)));
        }

        /** Mínima no futuro barraria também o app mais novo: vale como inválida. */
        private static String versaoValida(String valor, Instant agora) {
            // Sem isto, "-202612281757" (hífen a mais) seria um ano negativo válido e ligaria o bloqueio.
            if (!valor.matches("\\d{12}")) {
                return "";
            }
            try {
                return LocalDateTime.parse(valor, VERSAO).toInstant(ZoneOffset.UTC).isAfter(agora) ? "" : valor;
            } catch (DateTimeParseException e) {
                return "";
            }
        }

        private static String urlValida(String valor) {
            try {
                URI uri = URI.create(valor);
                return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null
                        && valor.length() <= 200 ? valor : "";
            } catch (IllegalArgumentException e) {
                return "";
            }
        }

        private static String limpo(String valor) {
            return valor == null ? "" : valor.strip();
        }

        String mensagem() {
            return apkUrl.isEmpty() ? NAVEGADOR : mensagemDoApk();
        }

        String mensagemDoAviso() {
            return apkUrl.isEmpty() ? AVISO_NAVEGADOR : mensagemDoApk();
        }

        private String mensagemDoApk() {
            return "Tem uma versão nova do app. Baixe em " + apkUrl
                    + " e instale por cima. Não desinstale, para não perder treinos ainda não enviados.";
        }

        /** O e-mail só é lido quando o cliente é antigo e o alcance é uma conta. */
        boolean barra(ClienteDoApp cliente, Nivel aPartirDe, Supplier<String> email) {
            return nivel.compareTo(aPartirDe) >= 0 && cliente.androidAbaixoDe(minima)
                    && (TODOS.equals(para) || para.equalsIgnoreCase(email.get()));
        }
    }

    private final Regra regra;

    public BloqueioDoAndroid(@Value("${treinos.android.bloqueio:}") String nivel,
                             @Value("${treinos.android.versao-minima:}") String minima,
                             @Value("${treinos.android.bloqueio-para:}") String para,
                             @Value("${treinos.android.apk-url:}") String apkUrl,
                             @Value("${treinos.android.aviso-push:}") String avisoPush) {
        this.regra = Regra.de(nivel, minima, para, apkUrl, avisoPush, Instant.now());
        if (!Regra.limpo(nivel).isEmpty() || regra.nivel() != Nivel.DESLIGADO) {
            // Nunca o e-mail: só se é uma conta ou todos.
            LOG.info("APK antigo: nível {}, versão mínima {}, alcance {}, destino {}, push do aviso {}.", regra.nivel(),
                    regra.minima().isEmpty() ? "inválida ou vazia" : regra.minima(),
                    regra.para().isEmpty() ? "ninguém" : TODOS.equals(regra.para()) ? "todos" : "uma conta",
                    regra.apkUrl().isEmpty() ? "navegador" : "APK novo", regra.avisoPush() ? "ligado" : "desligado");
        }
    }

    Regra regra() {
        return regra;
    }

    /** Endereço do APK atual, para a web oferecer; vazio = não oferecer. */
    public String apkUrl() {
        return regra().apkUrl();
    }

    /** O texto do push do aviso, para a versão mínima e o destino configurados. */
    public String mensagemDoAviso() {
        return regra().mensagemDoAviso();
    }

    /** O push do aviso só sai no nível AVISO e com a segunda chave ligada. */
    public boolean avisoPorPush() {
        return regra().nivel() == Nivel.AVISO && regra().avisoPush();
    }

    /**
     * Situação do app para a ficha, com a versão mínima como régua (vale com o nível desligado). A web se atualiza sozinha;
     * sem mínima, ou em app sem régua (iPhone, computador, aba web de antes da versão), nulo: não se afirma o que não se sabe.
     */
    public SituacaoDoApp situacaoDe(ClienteDoApp cliente) {
        String destino = apkUrl().isEmpty() ? null : apkUrl();
        if (cliente.versao() == null) {
            return cliente.tipo() == ClienteDoApp.Tipo.ANDROID
                    ? new SituacaoDoApp(SituacaoDoApp.Situacao.ANDROID_ANTIGO, null, destino) : null;
        }
        if (cliente.tipo() == ClienteDoApp.Tipo.WEB) {
            return new SituacaoDoApp(SituacaoDoApp.Situacao.ATUALIZADO, null, null);
        }
        if (cliente.tipo() != ClienteDoApp.Tipo.ANDROID || regra.minima().isEmpty()) {
            return null;
        }
        return cliente.androidAbaixoDe(regra.minima())
                ? new SituacaoDoApp(SituacaoDoApp.Situacao.DESATUALIZADO, cliente.publicadaEm(), destino)
                : new SituacaoDoApp(SituacaoDoApp.Situacao.ATUALIZADO, null, null);
    }

    /**
     * Porta de toda sessão (login, código, escolha, convite, cadastro; e a renovação, só no TOTAL). 403 {@code ACESSO_BLOQUEADO}, que o
     * app antigo já sabe mostrar sem apagar o que está no aparelho como faria com um 401.
     */
    public void exigirParaSessao(String email, boolean renovacao) {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes atributos)) {
            return;
        }
        HttpServletRequest requisicao = atributos.getRequest();
        Nivel aPartirDe = renovacao ? Nivel.TOTAL : Nivel.BLOQUEIO;
        if (ClienteDoApp.de(requisicao).filter(c -> regra().barra(c, aPartirDe, () -> email)).isPresent()) {
            throw new AcessoBloqueadoException(new AcessoPorDireitos.Decisao(false, regra().mensagem(), null, false));
        }
    }
}
