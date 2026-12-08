import { useCallback, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { BlocoDoPainelId } from '../../dominio/painelBlocos';
import { espaco } from '../../tema/tokens';
import { LinhaDeBlocos } from './FaixaDoPainel';
import type { SegmentoDoInicio } from './grade';

/**
 * O Início em colunas independentes (`empilharEmColunas`): cada coluna é uma pilha de blocos com a altura do conteúdo, e o
 * bloco de baixo sobe quando o de cima é baixo. Cada segmento tem a sua `LinhaDeBlocos`, que só iguala as faixas de título
 * dos blocos que dividem a largura (os mini-cartões começam na mesma altura nas colunas); o bloco de faixa toda e a coluna
 * única ficam com a faixa natural. `aoMedir` leva a altura de cada bloco ao pai, que rebalanceia as colunas.
 */
export function ColunasDoInicio({ segmentos, ordem, renderBloco, aoMedir }: {
  segmentos: readonly SegmentoDoInicio[];
  /** A ordem de prioridade dos blocos (a da lista, de cima para baixo): vira `data-posicao`, a ordem de leitura que as colunas desfazem. */
  ordem: readonly BlocoDoPainelId[];
  renderBloco: (id: BlocoDoPainelId) => ReactNode;
  aoMedir: (id: BlocoDoPainelId, altura: number) => void;
}) {
  const envolver = (id: BlocoDoPainelId) => <BlocoMedido key={id} id={id} posicao={ordem.indexOf(id)} aoMedir={aoMedir}>{renderBloco(id)}</BlocoMedido>;
  return (
    <View testID="inicio-colunas" style={estilos.raiz}>
      {segmentos.map((s, i) => {
        if (s.tipo === 'largo') return <LinhaDeBlocos key={`largo:${s.id}`}>{envolver(s.id)}</LinhaDeBlocos>;
        // Chaves pela posição (08/12): trocar a arrumação não recria o segmento nem a coluna, só o bloco que muda de coluna.
        const chave = `colunas:${i}`;
        if (s.colunas.length === 1) {
          return <View key={chave} style={estilos.coluna}>{s.colunas[0].map((id) => <LinhaDeBlocos key={id}>{envolver(id)}</LinhaDeBlocos>)}</View>;
        }
        return (
          <LinhaDeBlocos key={chave} style={estilos.segmento}>
            {s.colunas.map((ids, c) => <View key={c} testID="inicio-coluna" style={estilos.coluna}>{ids.map(envolver)}</View>)}
          </LinhaDeBlocos>
        );
      })}
    </View>
  );
}

function BlocoMedido({ id, posicao, aoMedir, children }: { id: BlocoDoPainelId; posicao: number; aoMedir: (id: BlocoDoPainelId, altura: number) => void; children: ReactNode }) {
  const medir = useCallback((e: LayoutChangeEvent) => aoMedir(id, Math.ceil(e.nativeEvent.layout.height)), [aoMedir, id]);
  // `dataSet` não está nos tipos do React Native: vira `data-posicao` na web (os testes leem a prioridade, não a geometria).
  return <View testID={`bloco-do-inicio-${id}`} {...({ dataSet: { posicao } } as object)} onLayout={medir} style={estilos.bloco}>{children}</View>;
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(2) },
  // As colunas dividem a largura por igual (`flex: 1`, sem teto) e cada uma empilha os blocos com o espaço padrão.
  segmento: { flexDirection: 'row', gap: espaco(2), alignItems: 'flex-start' },
  coluna: { flex: 1, minWidth: 0, gap: espaco(2) },
  bloco: { alignSelf: 'stretch', minWidth: 0 },
});
