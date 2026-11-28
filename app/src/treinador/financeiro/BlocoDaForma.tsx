import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';

/**
 * Peças da linha de cada forma na aba Recebimento: a configuração que abre logo embaixo da linha (`ConfiguracaoDaForma`, um
 * poço `superficie2` dentro do cartão, P5 e 4.3) e o campo que falta em destaque (`CampoEmDestaque`, a superfície pintada de
 * atenção da 4.5, sem faixa lateral). Locais: só a aba Recebimento usa.
 */
export function ConfiguracaoDaForma({ children }: { children: ReactNode }) {
  const { cores, bordas } = useTema();
  return (
    <View style={[estilos.poco, { backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.item }]}>
      {children}
    </View>
  );
}

/** O campo que falta preencher para o aluno ver a forma: fundo pintado de atenção e borda neutra. */
export function CampoEmDestaque({ children }: { children: ReactNode }) {
  const { cores, variante } = useTema();
  const pintada = superficiePintada(cores.atencao, cores.superficie2, variante, cores);
  return <View style={[estilos.destaque, fundoPintado(pintada), { borderColor: pintada.borda }]}>{children}</View>;
}

const estilos = StyleSheet.create({
  poco: { borderRadius: RAIO, padding: espaco(2), gap: espaco(2) },
  destaque: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
});
