import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colunasComPrevia, type ColunasComPrevia } from '../../dominio/arranjoPrincipalComApoio';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { useAlinhamentoDoBloco } from '../../ui/Tela';
import { useAreaDaTela } from '../../ui/useAreaDaTela';

/**
 * Colunas de uma página de Configurações com formulário e prévia ao lado (`colunasComPrevia`), pela largura útil que a `Tela`
 * do item mede: a área ao lado do menu e da lista de Configurações, não a janela nem a faixa (07/12). `null` = uma coluna.
 * Só vale dentro da `Tela` do item.
 */
export const useColunasComPrevia = (): ColunasComPrevia | null => colunasComPrevia(useAreaDaTela().largura);

/**
 * O bloco da página (cabeçalho e corpo na mesma largura): com duas colunas, a soma delas (até 1212: formulário até 760, vão
 * e prévia de 360 a 420); numa coluna, o formulário curto (`LARGURA_FORMULARIO`). Colado à lista de Configurações quando ela
 * está ao lado, centralizado sem ela (`useAlinhamentoDoBloco`). Quem desenha a prévia passa `useColunasComPrevia().previa`
 * como `larguraDoApoio` da `PrincipalComApoio`, para as duas decisões nunca discordarem.
 */
export function BlocoComPrevia({ children, testID }: { children: ReactNode; testID?: string }) {
  const colunas = useColunasComPrevia();
  const alinhamento = useAlinhamentoDoBloco();
  return <View testID={testID} style={[estilos.bloco, { maxWidth: colunas?.bloco ?? LARGURA_FORMULARIO, alignSelf: alinhamento }]}>{children}</View>;
}

const estilos = StyleSheet.create({ bloco: { width: '100%', gap: espaco(3) } });
