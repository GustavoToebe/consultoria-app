package br.com.treinos.api.tags;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/**
 * A paleta fechada de 10 cores de uma tag, nesta ordem (a mesma do app): o app guarda só o código e resolve a cor pelo tema; sem cor
 * livre. Espelhada no CHECK {@code ck_tag_aluno_cor} (V119; V093 tinha 5, e INDIGO, VIOLETA e MAGENTA viraram AZUL, ROXO e ROSA).
 */
public enum CorDeTag {
    CINZA, VERMELHO, LARANJA, AMBAR, VERDE, VERDE_AGUA, CIANO, AZUL, ROXO, ROSA;

    /** O código sem diferença de caixa; vazio se não é uma das cores. */
    static Optional<CorDeTag> ler(String codigo) {
        if (codigo == null) {
            return Optional.empty();
        }
        String limpo = codigo.strip().toUpperCase(Locale.ROOT);
        return Arrays.stream(values()).filter(c -> c.name().equals(limpo)).findFirst();
    }
}
