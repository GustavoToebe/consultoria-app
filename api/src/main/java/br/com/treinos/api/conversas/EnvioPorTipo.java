package br.com.treinos.api.conversas;

import br.com.treinos.api.whatsapp.MetaCliente;

import java.util.Optional;
import java.util.function.Supplier;

/**
 * Como a fila manda o que não é texto (mídia, modelo aprovado): um bean por tipo, sem editar {@link ConversasDaFila}. Só o
 * {@link ConversasDtos.Tipo#MODELO} sai fora da janela de 24 horas.
 */
interface EnvioPorTipo {

    ConversasDtos.Tipo tipo();

    /** Na transação da consultoria. Devolve a chamada à Meta, feita depois e fora dela; vazio se não há o que enviar. */
    Optional<Supplier<MetaCliente.EnvioDeTexto>> preparar(Mensagem mensagem, String token, String numero, String para);
}
