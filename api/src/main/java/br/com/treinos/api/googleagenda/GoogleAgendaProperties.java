package br.com.treinos.api.googleagenda;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.net.URI;

/**
 * Sincronização de ida e volta com o Google Agenda ({@code TREINOS_GOOGLE_AGENDA_HABILITADO}). Desligada por padrão: as rotas
 * {@link ExigeGoogleAgenda} respondem 503 {@code GOOGLE_AGENDA_INDISPONIVEL}, o job não faz nada e a API sobe sem nenhuma
 * variável do Google. Ligada, a subida exige o client id, o client secret e as chaves de cifra (sem valor padrão).
 *
 * @param chaves          chaves AES-256 que cifram o token de renovação de cada membro ({@code id:base64 de 32 bytes})
 * @param chaveAtiva      id da chave de {@code chaves} que cifra o que é gravado agora
 * @param autorizacaoUrl  tela de consentimento do Google (os quatro endereços só mudam nos testes, para o servidor de mentira)
 * @param envioAgendado   liga o job; os testes o desligam e chamam {@link GoogleAgendaSincronizacao#rodar()} à mão
 * @param timeoutSegundos tempo máximo de cada chamada ao Google
 */
@ConfigurationProperties("treinos.google-agenda")
public record GoogleAgendaProperties(boolean habilitado, String clientId, String clientSecret, String chaves, String chaveAtiva,
                                     String autorizacaoUrl, String tokenUrl, String revogacaoUrl, String apiUrl,
                                     Boolean envioAgendado, Integer timeoutSegundos) {

    public GoogleAgendaProperties {
        clientId = limpo(clientId);
        clientSecret = limpo(clientSecret);
        chaves = limpo(chaves);
        chaveAtiva = limpo(chaveAtiva);
        autorizacaoUrl = endereco(autorizacaoUrl, "https://accounts.google.com/o/oauth2/v2/auth");
        tokenUrl = endereco(tokenUrl, "https://oauth2.googleapis.com/token");
        revogacaoUrl = endereco(revogacaoUrl, "https://oauth2.googleapis.com/revoke");
        apiUrl = endereco(apiUrl, "https://www.googleapis.com/calendar/v3");
        envioAgendado = envioAgendado == null || envioAgendado;
        timeoutSegundos = timeoutSegundos == null || timeoutSegundos < 1 ? 5 : timeoutSegundos;
        if (habilitado) {
            exigir(clientId, "TREINOS_GOOGLE_AGENDA_CLIENT_ID");
            exigir(clientSecret, "TREINOS_GOOGLE_AGENDA_CLIENT_SECRET");
            exigir(chaves, "TREINOS_GOOGLE_AGENDA_CHAVES");
            exigir(chaveAtiva, "TREINOS_GOOGLE_AGENDA_CHAVE_ATIVA");
            exigirHttps(autorizacaoUrl);
            exigirHttps(tokenUrl);
            exigirHttps(revogacaoUrl);
            exigirHttps(apiUrl);
        }
    }

    private static String limpo(String valor) {
        return valor == null ? "" : valor.strip();
    }

    private static String endereco(String valor, String padrao) {
        return valor == null || valor.isBlank() ? padrao : valor.strip().replaceAll("/+$", "");
    }

    /** A mensagem só diz o nome da variável, nunca um valor. */
    private static void exigir(String valor, String variavel) {
        if (valor.isEmpty()) {
            throw new IllegalStateException("O Google Agenda está ligado, mas falta " + variavel + ".");
        }
    }

    /** Segredo e token vão nesses endereços: só https (o servidor de mentira local dos testes é a exceção). */
    private static void exigirHttps(String url) {
        URI uri = URI.create(url);
        boolean local = "localhost".equalsIgnoreCase(uri.getHost()) || "127.0.0.1".equals(uri.getHost());
        if (uri.getHost() == null || !(local || "https".equalsIgnoreCase(uri.getScheme()))) {
            throw new IllegalStateException("Os endereços de treinos.google-agenda precisam ser https.");
        }
    }

    @Override
    public String toString() {
        return "GoogleAgendaProperties[habilitado=" + habilitado + "]";
    }
}
