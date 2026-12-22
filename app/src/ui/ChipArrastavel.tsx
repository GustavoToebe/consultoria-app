import { type ReactNode, useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { AlcaDeArraste, type ArrasteDoItem, ItemArrastavel } from './ArrasteDaLista';
import { segurarRolagem } from './arrasteNaWeb';

/**
 * Um chip ou aba que se arrasta para reordenar (sessões do treino, seções da mobilidade, opções e variações da dieta): a
 * alça ⠿ sempre à vista no começo dele (22/12) e o chip inteiro também arrasta: com o mouse, depois de 4 px; com o dedo,
 * depois de segurar (a faixa continua rolando). A alça é irmã do chip, por cima do recuo que ele deixa (`RECUO_DA_ALCA`): um
 * botão dentro de uma aba é aninhamento inválido. No Tab só entra a alça da aba `aberta`, como as próprias abas. Quem usa ignora o clique que sobra ao soltar (`arrastouHaPouco`).
 */
export function ChipArrastavel({ arraste, indice, aberta, children }: { arraste: ArrasteDoItem<number>; indice: number; aberta: boolean; children: ReactNode }) {
  const chip = useRef<View>(null);
  const agora = useRef(arraste.arrastando);
  useEffect(() => { agora.current = arraste.arrastando; });
  useEffect(() => segurarRolagem(chip.current, () => agora.current()), [arraste.ativo]);
  return (
    <ItemArrastavel arraste={arraste} indice={indice} style={estilos.item}>
      {arraste.ativo ? <>
        <View style={estilos.alca}><AlcaDeArraste arraste={arraste} indice={indice} noTab={aberta} /></View>
        <GestureDetector gesture={arraste.gestoDoCorpo(indice)} touchAction="manipulation">
          <View ref={chip} collapsable={false} style={Platform.OS === 'web' ? estilos.semSelecao : null}>{children}</View>
        </GestureDetector>
      </> : children}
    </ItemArrastavel>
  );
}

const estilos = StyleSheet.create({
  item: { maxWidth: '100%' },
  semSelecao: { userSelect: 'none' } as never,
  alca: { position: 'absolute', left: 1, top: 0, bottom: 0, zIndex: 1 },
});
