package br.com.treinos.api.pagamentos;

/** De onde vem cada linha do extrato. A taxa é a diferença entre o que o aluno pagou e o que entrou na conta. */
public enum OrigemDoExtrato {
    COBRANCA, TAXA, LANCAMENTO, TRANSFERENCIA
}
