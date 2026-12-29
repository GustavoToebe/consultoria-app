import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { LancamentoResponse, TipoDeLancamento } from '../../api/financeiroTipos';
import { centavosParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { corDaEntradaAvulsa, espaco } from '../../tema/tokens';
import { useAparenciaDoNumero } from '../../ui/NumeroDeDestaque';
import { Texto } from '../../ui/Texto';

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

/** Valor da linha na cor do tipo. */
export function ValorDoLancamento({ lancamento }: { lancamento: LancamentoResponse }) {
  const { texto } = useCoresDoTipo();
  return <Texto numerico cor={texto(lancamento.tipo)}>{valorComSinal(lancamento)}</Texto>;
}

/**
 * Marcador do tipo: seta e o texto "Entrada"/"Saída", sempre juntos (a cor nunca é o único sinal), sem selo.
 */
export function TipoDoLancamento({ tipo }: { tipo: TipoDeLancamento }) {
  const { marca, texto } = useCoresDoTipo();
  const saida = tipo === 'SAIDA';
  const Icone = saida ? ArrowUpRight : ArrowDownLeft;
  return (
    <View style={estilos.tipo}>
      <Icone size={16} color={marca(tipo)} strokeWidth={2.5} aria-hidden />
      <Texto variante="rotulo" cor={texto(tipo)}>{rotuloDoTipo(tipo)}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({ tipo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) } });
