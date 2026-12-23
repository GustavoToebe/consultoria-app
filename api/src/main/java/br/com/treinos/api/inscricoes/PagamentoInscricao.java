package br.com.treinos.api.inscricoes;

/**
 * Situação do pagamento: registro manual da equipe, menos {@code PAGO_ONLINE} (V212), que só o sistema grava quando o provedor
 * confirma o link e que ninguém marca nem desmarca à mão. Não decide o aceite, que é sempre um clique explícito do treinador.
 */
public enum PagamentoInscricao {
    NAO_CONTROLADO, AGUARDANDO, CONFIRMADO_MANUAL, PAGO_ONLINE;

    /** O dinheiro já entrou, à mão ou pelo link. */
    public boolean confirmado() {
        return this == CONFIRMADO_MANUAL || this == PAGO_ONLINE;
    }
}
