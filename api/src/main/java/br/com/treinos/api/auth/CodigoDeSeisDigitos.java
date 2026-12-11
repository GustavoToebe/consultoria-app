package br.com.treinos.api.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;

/**
 * O código de 6 dígitos por e-mail, comum ao aluno ({@link OtpAlunoService}) e ao aceite do convite de equipe: geração, validade,
 * erros por código e comparação em tempo constante. Onde o hash fica e com que sal é de quem usa. Nunca vai a log.
 */
public final class CodigoDeSeisDigitos {

    /** Validade de cada código. */
    public static final Duration VALIDADE = Duration.ofMinutes(10);
    /** Erros que um código aguenta: no último ele é apagado e é preciso pedir outro. */
    public static final int TENTATIVAS_POR_CODIGO = 5;
    private static final SecureRandom RANDOM = new SecureRandom();

    private CodigoDeSeisDigitos() { }

    public static String gerar() {
        return "%06d".formatted(RANDOM.nextInt(1_000_000));
    }

    /** O que a pessoa digitou, sem espaços ("123 456" vale). */
    public static String limpar(String codigo) {
        return codigo == null ? "" : codigo.replaceAll("\\s+", "");
    }

    /** Compara dois hashes em tempo constante. */
    public static boolean confere(String hashInformado, String hashGuardado) {
        return hashGuardado != null && MessageDigest.isEqual(hashInformado.getBytes(StandardCharsets.UTF_8),
                hashGuardado.getBytes(StandardCharsets.UTF_8));
    }
}
