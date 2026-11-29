package br.com.treinos.api.importacao.assistida.ia;

/**
 * Falha que repetir não conserta: HTTP 4xx (pedido recusado, chave, saldo), recusa do modelo ou evento de erro que não é
 * de sobrecarga. O roteador não tenta de novo e cai nas regras com o motivo {@code ERRO_DEFINITIVO}.
 */
final class FalhaDefinitivaDoProvedor extends FalhaDoProvedor {

    private static final long serialVersionUID = 1L;

    FalhaDefinitivaDoProvedor(String mensagem, Detalhe detalhe) {
        super(mensagem, detalhe);
    }
}
