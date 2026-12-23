package br.com.treinos.api.dominioemail;

import java.net.URI;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** A regra pura do domínio e do endereço do remetente próprio. O app a espelha em {@code dominio/dominioDeEmail.ts}. */
final class NomeDeDominio {

    private static final int MAXIMO = 253;
    /** Rótulos de 1 a 63 (letras, números e hífen no meio) e a terminação só de letras (ou punycode): barra IP e endereço. */
    private static final Pattern DOMINIO = Pattern.compile(
            "^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$");
    private static final Pattern ENDERECO = Pattern.compile("^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$");
    /** shortcut: sem a lista de sufixos públicos; só o "com.br" e parentes. Trocar se aparecer outro caso. */
    private static final Pattern SO_SUFIXO = Pattern.compile("^(com|net|org|gov|edu|co)\\.[a-z]{2}$");
    /** Provedores de e-mail de uso geral: ninguém os verifica, e tentar só gastaria uma vaga de domínio no provedor. */
    private static final Set<String> PUBLICOS = Set.of("gmail.com", "googlemail.com", "hotmail.com", "hotmail.com.br",
            "outlook.com", "outlook.com.br", "live.com", "yahoo.com", "yahoo.com.br", "icloud.com", "uol.com.br", "bol.com.br",
            "terra.com.br", "proton.me", "protonmail.com");
    private static final List<String> DA_PLATAFORMA = List.of("overtraining.app", "resend.com", "resend.dev");

    private NomeDeDominio() {
    }

    /** Sem espaços nas pontas, sem o ponto final e em minúsculas. */
    static String normalizar(String texto) {
        String limpo = texto == null ? "" : texto.strip().toLowerCase(Locale.ROOT);
        return limpo.endsWith(".") ? limpo.substring(0, limpo.length() - 1) : limpo;
    }

    static boolean valido(String dominio) {
        return dominio.length() <= MAXIMO && DOMINIO.matcher(dominio).matches() && !SO_SUFIXO.matcher(dominio).matches()
                && !PUBLICOS.contains(dominio);
    }

    static boolean enderecoValido(String endereco) {
        return ENDERECO.matcher(endereco).matches() && !endereco.contains("..");
    }

    /**
     * Os domínios que nenhuma consultoria pode usar: os fixos e os do remetente e do endereço do app configurados.
     * {@code remetente} aceita {@code "Nome <a@b.com>"}.
     */
    static Set<String> daPlataforma(String remetente, String urlDoApp) {
        String doRemetente = null;
        if (remetente != null && remetente.contains("@")) {
            doRemetente = remetente.substring(remetente.lastIndexOf('@') + 1).replace(">", "");
        }
        String doApp = null;
        if (urlDoApp != null && !urlDoApp.isBlank()) {
            doApp = URI.create(urlDoApp.strip()).getHost();
        }
        return Stream.concat(DA_PLATAFORMA.stream(), Stream.of(doRemetente, doApp))
                .filter(Objects::nonNull).map(NomeDeDominio::normalizar).filter(d -> d.contains("."))
                .collect(Collectors.toUnmodifiableSet());
    }

    /** É da plataforma, um subdomínio dela ou o domínio acima de um dela. */
    static boolean reservado(String dominio, Collection<String> daPlataforma) {
        return daPlataforma.stream()
                .anyMatch(p -> dominio.equals(p) || dominio.endsWith("." + p) || p.endsWith("." + dominio));
    }
}
