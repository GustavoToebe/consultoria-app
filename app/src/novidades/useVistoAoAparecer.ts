import type { View } from 'react-native';

/**
 * No celular a página não mede o que está à vista: o item conta como visto ao abrir o "Ler mais" ou no "Marcar todas
 * como vistas" (a versão da web observa a tela, `useVistoAoAparecer.web.ts`).
 * shortcut: sem medida de visibilidade no nativo; trocar por `onViewableItemsChanged` se a lista virar FlatList.
 */
export function useVistoAoAparecer(_id: string, _ativo: boolean, _aoVer: (id: string) => void): (no: View | null) => void {
  return () => undefined;
}
