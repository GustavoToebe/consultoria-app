package br.com.treinos.api.pagamentos;

import java.util.UUID;

/**
 * O que a baixa do link pré-aceite precisa da inscrição, implementado em {@code inscricoes/} (que já depende deste pacote; o
 * contrário fecharia um ciclo). Sempre dentro da transação de quem conclui o aviso.
 */
public interface InscricaoDoPagamento {

    /** Trava a inscrição antes da cobrança dela; {@code false} = não existe mais nesta consultoria. */
    boolean travar(UUID inscricaoId);

    /** O provedor confirmou: PAGO_ONLINE, atividade e evento no histórico. Com a inscrição já travada. */
    void pagaOnline(UUID inscricaoId, long valorCentavos);
}
