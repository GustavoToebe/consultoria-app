package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.web.ValidacaoException;

import java.util.Arrays;
import java.util.List;

/** O quanto o Over capricha: o app só conhece estas três, nunca o nome de um modelo ({@link MotoresDoOver}). */
public enum ForcaDoOver {

    RAPIDO("Rápido"), EQUILIBRADO("Equilibrado"), FORTE("Forte");

    private final String rotulo;

    ForcaDoOver(String rotulo) {
        this.rotulo = rotulo;
    }

    public String rotulo() {
        return rotulo;
    }

    /** O que veio no pedido: nulo = não escolheu; qualquer outra coisa que não seja uma das três é recusada. */
    public static ForcaDoOver ler(String valor) {
        if (valor == null) return null;
        return Arrays.stream(values()).filter(f -> f.name().equals(valor)).findFirst().orElseThrow(() -> {
            String mensagem = "Escolha Rápido, Equilibrado ou Forte.";
            return new ValidacaoException(mensagem, "AGENTE_INVALIDO", List.of(new ApiError.FieldError("forca", mensagem)));
        });
    }
}
