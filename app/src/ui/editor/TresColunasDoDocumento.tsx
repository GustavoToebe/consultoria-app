import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { espaco } from '../../tema/tokens';

/** Área (medida) a partir da qual texto, prévia e tags ficam lado a lado; abaixo, empilham e as tags viram o "Inserir tag". */
export const AREA_PARA_TRES_COLUNAS = 880;
/** As três colunas não ficam mais baixas que isto (janela baixa: a página rola). */
const ALTURA_MINIMA_DAS_COLUNAS = 480;
/** O que a `Tela` e a raiz do editor (vão de `espaco(2)`) põem em volta da área: o recuo de cima, o vão depois do topo e o de baixo. */
const FOLGA_EM_VOLTA_DAS_COLUNAS = espaco(2) * 3;

/**
 * A altura das três colunas: o resto da janela depois do topo do editor (cabeçalho, alertas e identificação), medido por
 * `aoMedirTopo`. Assim as colunas vão até a base da janela, sem faixa vazia embaixo (Editar layout, 11/12).
 */
export function useAlturaDasColunas() {
  const { height } = useWindowDimensions();
  const [alturaDoTopo, setAlturaDoTopo] = useState(0);
  return {
    altura: Math.max(ALTURA_MINIMA_DAS_COLUNAS, height - alturaDoTopo - FOLGA_EM_VOLTA_DAS_COLUNAS),
    aoMedirTopo: (e: LayoutChangeEvent) => setAlturaDoTopo(Math.round(e.nativeEvent.layout.height)),
  };
}

/**
 * A área de trabalho dos editores de texto com tags (14/12; antes dentro do `EditorDeLayout`, agora também no editor de
 * modelo de contrato): o texto, a prévia e o painel de tags lado a lado, com a MESMA altura (a de `useAlturaDasColunas`).
 * Abaixo de `AREA_PARA_TRES_COLUNAS`, texto e prévia empilham e a coluna das tags sai (quem chama põe o "Inserir tag").
 * `proporcoes` divide a largura (Editar layout: 40/35/25; contrato: 40/40/20).
 */
export function TresColunasDoDocumento({ largo, altura, texto, previa, tags, proporcoes = [4, 3.5, 2.5], testID }: {
  largo: boolean;
  altura: number;
  texto: ReactNode;
  previa: ReactNode;
  tags: ReactNode;
  proporcoes?: readonly [number, number, number];
  testID?: string;
}) {
  if (!largo) {
    return (
      <View style={estilos.empilhado}>
        {texto}
        {previa}
      </View>
    );
  }
  return (
    <View style={[estilos.colunas, { height: altura }]} testID={testID}>
      <View testID="coluna-do-texto" style={[estilos.coluna, { flex: proporcoes[0] }]}>{texto}</View>
      <View testID="coluna-da-previa" style={[estilos.coluna, { flex: proporcoes[1] }]}>{previa}</View>
      <View testID="coluna-das-tags" style={[estilos.coluna, { flex: proporcoes[2] }]}>{tags}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  empilhado: { gap: espaco(2) },
  colunas: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  coluna: { minWidth: 0 },
});
