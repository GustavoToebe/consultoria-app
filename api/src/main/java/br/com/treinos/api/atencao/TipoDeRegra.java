package br.com.treinos.api.atencao;

import java.util.Optional;

/**
 * Os modelos de regra de atenção (R1 de {@code docs/planos/regras-de-atencao.md}, mais {@link #NOTA_NO_TREINO}, D7 de
 * {@code docs/planos/execucao-e-fim-do-treino-30-11.md}); o mesmo CHECK da V112 e da V199. Operador sempre inclusivo (C4: "sono 5
 * ou menos", "caiu 2 pontos ou mais"), fixado só em {@link AvaliadorDeAtencao}.
 */
public enum TipoDeRegra {
    /** Nota de uma pergunta NOTA igual ou abaixo do limite. */
    NOTA_ABAIXO("NOTA", true),
    /** Qualquer nota caiu o limite ou mais desde a atualização anterior (um fato por pergunta). */
    NOTA_CAIU(null, true),
    /** "Sim" numa pergunta SIM_NAO. */
    SIM("SIM_NAO", false),
    /** O peso mudou o limite (kg) ou mais desde a anterior, para cima ou para baixo. */
    PESO_MUDOU(null, true),
    /** Dias com treino registrado no período, no envio, iguais ou abaixo do limite. */
    POUCOS_TREINOS(null, true),
    /** Marcou ao menos um item numa pergunta ITENS_DO_PLANO. */
    ITEM_MARCADO("ITENS_DO_PLANO", false),
    /**
     * O aluno escreveu uma nota num treino. Sem pergunta e sem número, e fora da atualização: o {@link AvaliadorDeAtencao} nunca o
     * avalia nem grava fato (o CHECK de {@code atualizacao_atencao.tipo} não o aceita); o aviso é de {@link NotaNoTreinoAtencao}.
     */
    NOTA_NO_TREINO(null, false),
    /**
     * Pagamento atrasado (V141, onda final de {@code docs/planos/inadimplencia.md}): a cobrança vencida chegou ao número de dias
     * ({@code limite}, de 1 a 60) ou passou do último lembrete por e-mail sem pagamento. Fora da atualização, como a
     * {@link #NOTA_NO_TREINO}: o {@link AvaliadorDeAtencao} nunca o avalia; o aviso é o push {@code COBRANCA_ATRASADA} da rotina
     * {@code pagamentos.AvisoDeCobrancaAtrasada}, que lê a regra por {@link PagamentoAtrasadoAtencao}.
     */
    PAGAMENTO_ATRASADO(null, true),
    /**
     * "Avaliação baixa" da pesquisa de satisfação (nota 0 a 6 ou "teve problema"): sem pergunta, sem número e fora da atualização, como a
     * {@link #NOTA_NO_TREINO}. Nome com 10 caracteres (a coluna é varchar(24) desde a V141). Quem a usa é {@code satisfacao/}, via {@link AvaliacaoBaixaAtencao}.
     */
    NOTA_BAIXA(null, false);

    private final String tipoDaPergunta;
    private final boolean temLimite;

    TipoDeRegra(String tipoDaPergunta, boolean temLimite) {
        this.tipoDaPergunta = tipoDaPergunta;
        this.temLimite = temLimite;
    }

    /** Tipo da pergunta escolhida ({@code NOTA}, {@code SIM_NAO}, {@code ITENS_DO_PLANO}); nulo = o modelo não tem pergunta. */
    public String tipoDaPergunta() {
        return tipoDaPergunta;
    }

    public boolean temPergunta() {
        return tipoDaPergunta != null;
    }

    /** Modelos que não vêm de atualização: o avaliador nunca os avalia nem grava fato. */
    public boolean foraDaAtualizacao() {
        return this == NOTA_NO_TREINO || this == PAGAMENTO_ATRASADO || this == NOTA_BAIXA;
    }

    public boolean temLimite() {
        return temLimite;
    }

    public static Optional<TipoDeRegra> ler(String valor) {
        for (TipoDeRegra t : values()) {
            if (t.name().equals(valor)) {
                return Optional.of(t);
            }
        }
        return Optional.empty();
    }
}
