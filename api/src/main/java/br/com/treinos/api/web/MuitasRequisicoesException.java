package br.com.treinos.api.web;

import br.com.plataforma.comum.web.TooManyRequestsException;

/** Limite de tentativas (cadastro, convite, refresh). O {@link TratadorDoApp} devolve o {@code Retry-After}. */
public class MuitasRequisicoesException extends TooManyRequestsException {

    private static final long serialVersionUID = 1L;

    private final long segundos;

    public MuitasRequisicoesException(long segundos) {
        this(segundos, "Muitas tentativas de acesso. Aguarde e tente novamente.", "LOGIN_LIMITADO");
    }

    /** Limite com mensagem e código próprios (a tela distingue, por exemplo, o teto do dia da espera curta). */
    public MuitasRequisicoesException(long segundos, String mensagem, String codigo) {
        super(mensagem, codigo);
        this.segundos = segundos;
    }

    public long segundos() {
        return segundos;
    }
}
