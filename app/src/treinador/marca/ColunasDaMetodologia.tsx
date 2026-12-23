import { Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colunasDe } from '../../dominio/grade';
import { geralPorColuna, listasPorColuna, type ListaDaMetodologia, type ParteDoGeral } from '../../dominio/leituraDaMetodologia';
import { espaco } from '../../tema/tokens';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

export const VAO_DAS_LISTAS = espaco(2);
/** Quantas colunas de pelo menos 360 px cabem, até 3 (a regra das listas desde 08/12). */
export const colunasDasListas = colunasDe(360, VAO_DAS_LISTAS, 3);
export const VAO_DO_GERAL = espaco(3);
/**
 * O "Geral" em três colunas iguais de ao menos 360 px (2 nas médias, 1 no celular), no editor e na leitura. Com 320, 1366
 * já abria três de ~330 e, no editor, a coluna do arredondamento (a escolha da progressão quebra em várias linhas) e a do
 * rodapé acabavam até 75 px uma antes da outra (teste-guarda "sem faixa vazia").
 */
export const colunasDoGeral = colunasDe(360, VAO_DO_GERAL, 3);

/**
 * As três listas da metodologia (tipos de série, técnicas e combinações) em colunas, no editor e na leitura do modelo (21/12):
 * cada cartão com a altura do próprio conteúdo, o vão fixo entre os da mesma coluna e a diferença de altura só no fim da
 * coluna mais curta. A coluna de cada lista é fixa por número de colunas (`listasPorColuna`), nunca pela altura medida.
 */
export function ColunasDaMetodologia({ listas }: { listas: Record<ListaDaMetodologia, ReactNode> }) {
  const { largura, aoMedir } = useFaixaDeLargura();
  const colunas = largura > 0 ? colunasDasListas(largura) : 1;
  return (
    <View onLayout={aoMedir} style={estilos.linha} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
      {/* Só depois de medir: trocar de agrupamento remonta o que está dentro (o interruptor e os campos renasciam). */}
      {largura > 0 ? listasPorColuna(colunas).map((coluna) => (
        <View key={coluna.join('-')} style={estilos.coluna}>
          {coluna.map((lista) => <Fragment key={lista}>{listas[lista]}</Fragment>)}
        </View>
      )) : null}
    </View>
  );
}

/**
 * O corpo do cartão "Geral" (editor e leitura) em colunas iguais pela ordem fixa de `geralPorColuna`. As colunas esticam até
 * a mais alta: no editor, as instruções (`Campo preencher`) crescem até a base das vizinhas.
 */
export function GeralEmColunas({ partes }: { partes: Record<ParteDoGeral, ReactNode> }) {
  const { largura, aoMedir } = useFaixaDeLargura();
  const colunas = largura > 0 ? colunasDoGeral(largura) : 1;
  return (
    // Com três colunas, a do arredondamento e a do rodapé não terminam juntas (a escolha da progressão quebra em mais linhas na
    // coluna estreita): a diferença, até ~50 px em 1366, fica no fim da mais curta (`colunasLivres`, regra de 15/12); o
    // teste-guarda da tela cobra no máximo 120 px (`e2e/metodologia-leitura.spec.ts`).
    <View onLayout={aoMedir} style={[estilos.linhaDoGeral, colunas === 1 ? estilos.empilhado : null]}
      {...(colunas >= 3 ? ({ dataSet: { colunasLivres: 'sim' } } as object) : {})}>
      {largura > 0 ? geralPorColuna(colunas).map((coluna) => (
        <View key={coluna.join('-')} style={[estilos.colunaDoGeral, colunas === 1 ? null : estilos.dividir]}>
          {coluna.map((parte) => <Fragment key={parte}>{partes[parte]}</Fragment>)}
        </View>
      )) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DAS_LISTAS },
  coluna: { flex: 1, flexBasis: 0, minWidth: 0, gap: VAO_DAS_LISTAS },
  linhaDoGeral: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DO_GERAL },
  empilhado: { flexDirection: 'column' },
  colunaDoGeral: { gap: espaco(2) },
  dividir: { flex: 1, flexBasis: 0, minWidth: 0 },
});
