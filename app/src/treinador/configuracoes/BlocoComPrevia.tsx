import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { espaco } from '../../tema/tokens';

/**
 * O bloco da página (cabeçalho e corpo na mesma largura): a largura toda da área ao lado da lista de Configurações (regra
 * "sem faixa vazia", 07/12: sem teto nem alinhamento, o formulário curto não vira bloco estreito). Quem desenha os cartões
 * decide o arranjo deles pela largura útil que a `Tela` do item mede (`useAreaDaTela`), como o Aviso para quem sumiu
 * (`dominio/arranjoDoAviso`).
 */
export function BlocoComPrevia({ children, testID }: { children: ReactNode; testID?: string }) {
  return <View testID={testID} style={estilos.bloco}>{children}</View>;
}

const estilos = StyleSheet.create({ bloco: { width: '100%', gap: espaco(3) } });
