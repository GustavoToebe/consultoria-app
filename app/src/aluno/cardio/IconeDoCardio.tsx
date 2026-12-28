import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { TipoDeRegistroDeCardio } from '../../api/tipos';
import { useTema } from '../../tema/TemaProvider';
import { RAIO } from '../../tema/tokens';
import { ICONES_DO_CARDIO } from '../cartao/iconesDoCardio';

/** O ícone do tipo, o mesmo da imagem para compartilhar. Decorativo: o nome está sempre ao lado. */
export function IconeDoCardio({ tipo, tamanho = 22, cor }: { tipo: TipoDeRegistroDeCardio | null | undefined; tamanho?: number; cor?: string }) {
  const { cores } = useTema();
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" aria-hidden>
      <Path d={ICONES_DO_CARDIO[tipo ?? 'OUTRO']} fill="none" stroke={cor ?? cores.texto} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** O ícone num quadrado, como o da mobilidade e o das divisões. */
export function QuadroDoCardio({ tipo }: { tipo: TipoDeRegistroDeCardio | null | undefined }) {
  const { cores } = useTema();
  return (
    <View aria-hidden style={[estilos.quadro, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}><IconeDoCardio tipo={tipo} /></View>
  );
}

const estilos = StyleSheet.create({
  quadro: { width: 40, height: 40, borderRadius: RAIO, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
});
