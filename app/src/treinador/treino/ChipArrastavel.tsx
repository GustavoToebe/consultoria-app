import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { type ArrasteDoItem, ItemArrastavel } from '../../ui/ArrasteDaLista';

/**
 * Um chip de aba que se arrasta para reordenar (sessões do treino e seções da mobilidade, 21/12): o chip inteiro é a alça,
 * sem ⋮⋮. Quem usa ignora o clique que sobra ao soltar (`arrastouHaPouco`) e mantém o "Mover" do ⋯ para o teclado.
 */
export function ChipArrastavel({ arraste, indice, children }: { arraste: ArrasteDoItem<number>; indice: number; children: ReactNode }) {
  return (
    <ItemArrastavel arraste={arraste} indice={indice} style={estilos.item}>
      {arraste.ativo ? (
        // `manipulation`: na web por toque, o dedo sobre os chips ainda rola a faixa e a página.
        <GestureDetector gesture={arraste.gesto(indice)} touchAction="manipulation">
          <View collapsable={false} style={Platform.OS === 'web' ? estilos.agarrar : null}>{children}</View>
        </GestureDetector>
      ) : children}
    </ItemArrastavel>
  );
}

const estilos = StyleSheet.create({
  item: { maxWidth: '100%' },
  agarrar: { userSelect: 'none', cursor: 'grab' } as never,
});
