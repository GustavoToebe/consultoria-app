package br.com.treinos.api.web;

import java.util.Locale;

/** E-mail comparado sempre depois de {@code trim()} e minúsculas (único por consultoria, índice em {@code (lower(email), consultoria_id)}, V146). */
public final class Emails {

    private Emails() { }

    public static String normalizar(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
