import { Children, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Uma linha de colunas iguais (os itens esticam até a mesma altura) ou, com uma coluna, um embaixo do outro. Quem chama passa
 * `colunas` = 1 ou o total de itens. Os dois arranjos têm a mesma árvore: a largura da `Tela` pode chegar depois dos dados, e
 * trocar de árvore remontava os itens (campo perdia o foco). A `ui/Grade` mede a própria largura depois da primeira pintura.
 * Local de propósito: se outra tela precisar, a `Grade` ganha uma largura de fora (sugestão para o design system).
 */
export function ColunasIguais({ colunas, gap, children }: { colunas: number; gap: number; children: ReactNode }) {
  return (
    <View style={[colunas > 1 && estilos.linha, { gap }]}>
      {Children.toArray(children).map((item, j) => (
        <View key={isValidElement(item) && item.key !== null ? item.key : j} style={colunas > 1 && estilos.celula}>{item}</View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'stretch' },
  celula: { flex: 1, minWidth: 0 },
});
