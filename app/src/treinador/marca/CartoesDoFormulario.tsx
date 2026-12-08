import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { colunasDaAlvenaria, posicoesDaAlvenaria } from '../../dominio/alvenaria';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

export interface CartaoDoFormulario {
  chave: string;
  /** Altura estimada (decide a coluna antes de qualquer medida, sempre a mesma: o cartão não troca de coluna depois). */
  peso: number;
  conteudo: ReactNode;
  /** O cartão tem um balão aberto que passa da borda dele: a caixa sobe de camada (cada `View` da web empilha à parte). */
  porCima?: boolean;
}

/**
 * Os cartões do formulário das telas da consultoria (Marca e Contato) em colunas empilhadas (08/12): a mesma conta da
 * `ui/Alvenaria` (`dominio/alvenaria`: cada cartão vai para a coluna mais baixa e fica logo abaixo do de cima), com o número
 * de colunas mandado por quem usa (a regra da tela decide junto com a largura da prévia, `colunasDaMarca`) e a camada do
 * cartão com balão aberto. Os cartões ficam no DOM na ordem dada, só posicionados por cima: o Tab e o leitor de tela seguem
 * a ordem lógica, e passar de uma para duas colunas não remonta campo nenhum (a mesma árvore). Com uma coluna é uma pilha
 * comum, visível desde o primeiro quadro; em duas, só aparece depois de medir todos (nenhum quadro de cartões sobrepostos).
 */
export function CartoesDoFormulario({ colunas, vao, cartoes }: { colunas: number; vao: number; cartoes: readonly CartaoDoFormulario[] }) {
  const { largura, aoMedir } = useFaixaDeLargura();
  const [medidas, setMedidas] = useState<Readonly<Record<string, { largura: number; altura: number }>>>({});
  const emColunas = colunas > 1 && largura > 0;
  const coluna = colunasDaAlvenaria(cartoes.map((c) => c.peso), emColunas ? colunas : 1);
  // O `- 1` é o da `Grade`: na web o onLayout arredonda a largura e a última coluna passaria meio pixel da borda.
  const celula = (largura - 1 - vao * (colunas - 1)) / colunas;
  // Só vale a altura medida na largura atual da coluna (a da pilha, ou de antes de redimensionar, empilharia errado).
  const alturas = cartoes.map((c) => {
    const m = medidas[c.chave];
    return m && Math.abs(m.largura - celula) < 1 ? m.altura : undefined;
  });
  const { topos, altura } = posicoesDaAlvenaria(coluna, alturas.map((a) => a ?? 0), colunas, vao);
  const medir = (chave: string) => (evento: LayoutChangeEvent) => {
    const { width, height } = evento.nativeEvent.layout;
    setMedidas((atual) => (atual[chave]?.largura === width && atual[chave]?.altura === height ? atual : { ...atual, [chave]: { largura: width, altura: height } }));
  };
  return (
    <View testID="cartoes-do-formulario" onLayout={aoMedir} style={emColunas ? { height: altura, opacity: alturas.every((a) => a !== undefined) ? 1 : 0 } : { gap: vao }}>
      {cartoes.map((c, i) => (
        <View key={c.chave} onLayout={medir(c.chave)}
          style={[emColunas ? { position: 'absolute', width: celula, left: coluna[i] * (celula + vao), top: topos[i] } : null, c.porCima ? { zIndex: 2 } : null]}>
          {c.conteudo}
        </View>
      ))}
    </View>
  );
}
