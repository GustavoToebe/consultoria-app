package br.com.treinos.api.dominioemail;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.net.URI;

/**
 * Domínio de e-mail próprio ({@code TREINOS_EMAIL_DOMINIO_PROPRIO_HABILITADO}), desligado por padrão: as rotas respondem 503 e
 * todo e-mail sai pelo remetente da plataforma.
 *
 * @param resendApiKey chave do Resend com acesso total ({@code TREINOS_EMAIL_DOMINIOS_RESEND_API_KEY}), só para a API de
 *                     domínios; sem valor padrão e nunca em log
 * @param resendUrl    base da API; só muda em teste (servidor de mentira local), e fora dele precisa ser https
 */
@ConfigurationProperties("treinos.email-dominio")
public record DominioDeEmailProperties(boolean habilitado, String resendApiKey, String resendUrl, Integer timeoutSegundos) {

    public DominioDeEmailProperties {
        resendApiKey = resendApiKey == null ? "" : resendApiKey.strip();
        resendUrl = resendUrl == null || resendUrl.isBlank() ? "https://api.resend.com" : resendUrl.strip().replaceAll("/+$", "");
        timeoutSegundos = timeoutSegundos == null || timeoutSegundos < 1 ? 8 : timeoutSegundos;
        if (habilitado) {
            if (resendApiKey.isBlank()) {
                throw new IllegalStateException(
                        "O domínio de e-mail próprio está ligado, mas falta TREINOS_EMAIL_DOMINIOS_RESEND_API_KEY.");
            }
            URI uri = URI.create(resendUrl);
            boolean local = "localhost".equalsIgnoreCase(uri.getHost()) || "127.0.0.1".equals(uri.getHost());
            if (uri.getHost() == null || !(local || "https".equalsIgnoreCase(uri.getScheme()))) {
                throw new IllegalStateException("treinos.email-dominio.resend-url precisa ser https.");
            }
        }
    }

    @Override
    public String toString() {
        return "DominioDeEmailProperties[habilitado=" + habilitado + "]";
    }
}
