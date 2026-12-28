import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { SimboloDoOver } from './SimboloDoOver';

/** O pedido da pessoa, à direita (na conversa e no exemplo das Configurações). */
export function Pedido({ texto }: { texto: string }) {
  const { cores } = useTema();
  return (
    <View role="group" aria-label="Seu pedido" style={[estilos.balao, estilos.pedido, { backgroundColor: cores.superficie3 }]}><Texto>{texto}</Texto></View>
  );
}

/** Uma fala dele: o símbolo ao lado e o texto num balão. */
export function Fala({ children }: { children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.fala}>
      <View style={estilos.simboloDaFala}><SimboloDoOver tamanho={20} /></View>
      <View style={[estilos.balao, { backgroundColor: cores.superficie2 }]}>{children}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  balao: { flexShrink: 1, minWidth: 0, borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.25), gap: espaco(1.5) },
  pedido: { alignSelf: 'flex-end', maxWidth: '85%' },
  fala: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), maxWidth: '85%' },
  // O centro do símbolo na primeira linha do texto.
  simboloDaFala: { paddingTop: espaco(1.25) },
});
