import type { LancamentoResponse, TipoDeLancamento } from '../../api/financeiroTipos';
import { centavosParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { corDaEntradaAvulsa } from '../../tema/tokens';
import { useAparenciaDoNumero } from '../../ui/NumeroDeDestaque';

export const rotuloDoTipo = (t: TipoDeLancamento) => (t === 'SAIDA' ? 'Saída' : 'Entrada');
/** Valor com o sinal do tipo ("+R$ 350,00", "−R$ 350,00"): o sinal e o texto do tipo seguem junto da cor, que nunca é o único sinal. */
export const valorComSinal = (l: LancamentoResponse) => `${l.tipo === 'SAIDA' ? '−' : '+'}${centavosParaTela(l.valorCentavos)}`;

/**
 * Verde mais claro para entrada (`corDaEntradaAvulsa`) e vermelho de destaque (`perigo`) para saída, os mesmos do Resultado
 * do mês, só como sinal de direção (uma saída válida não é erro nem status). `marca` é a seta e o texto sobre o campo
 * (4,5:1 nas claras); `texto` é o texto solto da linha, que também passa pelo hover (`sobre`): lá o verde claro das claras
 * fica abaixo de 4,5:1, então a entrada leva `texto` e o sinal "+" e a seta dizem a direção.
 */
export function useCoresDoTipo(): { marca: (tipo: TipoDeLancamento) => string; texto: (tipo: TipoDeLancamento) => string } {
  const { cores, variante } = useTema();
  const saida = useAparenciaDoNumero('vermelho').numero;
  return {
    marca: (tipo) => (tipo === 'SAIDA' ? saida : corDaEntradaAvulsa(variante)),
    texto: (tipo) => (tipo === 'SAIDA' ? saida : cores.texto),
  };
}
