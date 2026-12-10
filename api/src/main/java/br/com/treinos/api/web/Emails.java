package br.com.treinos.api.web;

import java.util.Locale;

/** E-mail comparado sempre depois de {@code trim()} e minúsculas (único por consultoria, índice em {@code (lower(email), consultoria_id)}, V146). */
public final class Emails {

    private Emails() { }

    public static String normalizar(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    /** "m***@exemplo.com": a primeira letra e o domínio, para a pessoa reconhecer o próprio e-mail sem que a tela o entregue. */
    public static String mascarar(String email) {
        String e = normalizar(email);
        int arroba = e.lastIndexOf('@');
        return arroba < 1 ? "***" : e.charAt(0) + "***" + e.substring(arroba);
    }
}
