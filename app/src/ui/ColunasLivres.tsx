import { Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colunasDaAlvenaria } from '../dominio/alvenaria';

/**
 * Cartões em colunas independentes (22/12): cada um vai, na ordem, para a coluna mais baixa pelo `peso` estimado
 * (`colunasDaAlvenaria`) e tem SEMPRE a altura do próprio conteúdo, sem esticar até o vizinho. Entre um e o de baixo, só o
 * `vao`; a diferença entre as colunas fica no fim da mais curta (`colunasLivres`, para o guarda de faixa vazia). Nada é medido:
 * a coluna de cada item sai dos dados, e itens novos no fim da lista não mudam a dos anteriores. O Tab e o leitor de tela
 * seguem as colunas, de cima para baixo e da esquerda para a direita. As colunas existem mesmo vazias.
 */
export function ColunasLivres<T>({ itens, chave, peso, colunas, vao, children }: {
  itens: readonly T[];
  chave: (item: T) => string;
  peso: (item: T) => number;
  colunas: number;
  vao: number;
  children: (item: T) => ReactNode;
}) {
  const coluna = colunasDaAlvenaria(itens.map(peso), colunas);
  return (
    <View style={[estilos.linha, { gap: vao }]} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
      {Array.from({ length: Math.max(1, colunas) }, (_, k) => (
        <View key={k} testID={`coluna-livre-${k}`} style={[estilos.coluna, { gap: vao }]}>
          {itens.map((item, i) => (coluna[i] === k ? <Fragment key={chave(item)}>{children(item)}</Fragment> : null))}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'flex-start' },
  coluna: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
