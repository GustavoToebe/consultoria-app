import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colunasComPrevia, type ColunasComPrevia } from '../../dominio/arranjoPrincipalComApoio';
import { espaco } from '../../tema/tokens';
import { useAreaDaTela } from '../../ui/useAreaDaTela';

/**
 * Colunas de uma página de Configurações com formulário e prévia ao lado (`colunasComPrevia`), pela largura útil que a `Tela`
 * do item mede: a área ao lado do menu e da lista de Configurações, não a janela nem a faixa (07/12). `null` = uma coluna.
 * Só vale dentro da `Tela` do item.
 */
export const useColunasComPrevia = (): ColunasComPrevia | null => colunasComPrevia(useAreaDaTela().largura);

/**
 * O bloco da página (cabeçalho e corpo na mesma largura): a largura toda da área ao lado da lista de Configurações, com uma
 * ou duas colunas (regra "sem faixa vazia", 07/12: sem teto nem alinhamento, o formulário curto não vira bloco estreito).
 * Quem desenha a prévia passa `useColunasComPrevia().previa` como `larguraDoApoio` da `PrincipalComApoio`, para as duas
 * decisões nunca discordarem.
 */
export function BlocoComPrevia({ children, testID }: { children: ReactNode; testID?: string }) {
  return <View testID={testID} style={estilos.bloco}>{children}</View>;
}

const estilos = StyleSheet.create({ bloco: { width: '100%', gap: espaco(3) } });
