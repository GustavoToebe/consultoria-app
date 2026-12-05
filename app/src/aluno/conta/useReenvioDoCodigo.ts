import { useEffect, useState } from 'react';

import { rotuloDoPedirOutro, segundosParaPedirOutro } from '../../dominio/otpAluno';

/**
 * Espera do "Pedir outro código" nas folhas da Conta que confirmam por código do e-mail (Criar senha, Excluir minha conta):
 * `marcarPedido` depois do 202, e o relógio só anda enquanto falta tempo. `limpar` ao fechar a folha.
 */
export function useReenvioDoCodigo() {
  const [pedidoEm, setPedidoEm] = useState<number | null>(null);
  const [agora, setAgora] = useState(0);
  const segundos = segundosParaPedirOutro(pedidoEm, agora);
  const esperando = segundos > 0;
  useEffect(() => {
    if (!esperando) return undefined;
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(relogio);
  }, [esperando]);
  const marcarPedido = () => {
    const instante = Date.now();
    setPedidoEm(instante);
    setAgora(instante);
  };
  const limpar = () => setPedidoEm(null);
  return { pedido: pedidoEm !== null, esperando, rotulo: rotuloDoPedirOutro(segundos), marcarPedido, limpar };
}

export const MOTIVO_AGUARDAR_REENVIO = 'Aguarde um pouco para pedir outro código.';
