import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { LARGURA_DUAS_COLUNAS, espaco } from '../../../tema/tokens';

/** A coluna de apoio fica entre 400 e 480 px (30% do conteúdo dentro disso); a principal leva o resto. */
export function larguraDoApoio(largura: number): number {
  return Math.min(480, Math.max(400, Math.round(largura * 0.3)));
}

/**
 * Moldura das etapas da planilha completa (30/11): a coluna principal (flexível, o que se decide na etapa) e, a partir de
 * `LARGURA_DUAS_COLUNAS` medidos, a de apoio à direita (o que explica ou resume). Enche a coluna do assistente
 * (`MolduraDoAssistente`). Abaixo disso, ou sem apoio, uma coluna só, com o apoio depois da principal.
 *
 * `abaixo` (08/12, regra "sem faixa vazia"): o que vem depois da principal e não precisa ficar ao lado do apoio. Em duas
 * colunas vai embaixo da linha, na largura toda; com ele, o apoio curto deixa de ter uma coluna vazia embaixo de si (a
 * etapa 1 deixava 520 × 664 px vazios em 1920). `igualar`: os cartões da linha ficam com a mesma altura (o cartão de quem
 * chama cresce com `flexGrow: 1`). Numa coluna só a ordem é a de sempre: principal, `abaixo`, apoio.
 */
export function ColunasDoAssistente({ largura, principal, apoio, abaixo, igualar }: {
  largura: number; principal: ReactNode; apoio?: ReactNode; abaixo?: ReactNode; igualar?: boolean;
}) {
  if (!apoio || largura < LARGURA_DUAS_COLUNAS) {
    return <View style={estilos.coluna}>{principal}{abaixo ?? null}{apoio ?? null}</View>;
  }
  const linha = (
    <View style={[estilos.linha, igualar ? estilos.linhaIgualada : null]}>
      <View style={[estilos.coluna, estilos.principal]}>{principal}</View>
      <View role="complementary" aria-label="Sobre esta etapa" style={[estilos.coluna, { width: larguraDoApoio(largura) }]}>{apoio}</View>
    </View>
  );
  return abaixo ? <View style={estilos.coluna}>{linha}{abaixo}</View> : linha;
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  principal: { flex: 1, minWidth: 0 },
  linhaIgualada: { alignItems: 'stretch' },
});
