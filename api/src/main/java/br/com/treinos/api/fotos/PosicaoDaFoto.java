package br.com.treinos.api.fotos;

/**
 * Posição de uma foto antiga (histórica). O rótulo é o que a linha do tempo mostra em {@code posicao} e o que
 * {@link ComparacaoDeFotosService#poseDoTexto} reconhece para nomear a entrada do ZIP ({@code frente}, {@code lado-esquerdo}...).
 */
public enum PosicaoDaFoto {
    FRENTE("Frente"),
    LADO_ESQUERDO("Lado esquerdo"),
    LADO_DIREITO("Lado direito"),
    LADO("Lado"),
    COSTAS("Costas"),
    LIVRE("Livre");

    private final String rotulo;

    PosicaoDaFoto(String rotulo) {
        this.rotulo = rotulo;
    }

    public String rotulo() {
        return rotulo;
    }

    /** Id estável do grupo na comparação do app (que agrupa por {@code perguntaId}). */
    String idDoGrupo() {
        return "historica-" + name().toLowerCase(java.util.Locale.ROOT).replace('_', '-');
    }
}
