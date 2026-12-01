import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { LARGURA_DUAS_COLUNAS, espaco } from '../../../tema/tokens';

/** A coluna de apoio fica entre 400 e 480 px (30% do conteúdo dentro disso); a principal leva o resto. */
export function larguraDoApoio(largura: number): number {
  return Math.min(480, Math.max(400, Math.round(largura * 0.3)));
}

/**
 * Moldura das etapas da planilha completa (30/11): a coluna principal (flexível, o que se decide na etapa) e, a partir de
 * `LARGURA_DUAS_COLUNAS` medidos, a de apoio à direita (o que explica ou resume). Enche a coluna do assistente, que já tem o
 * teto `LARGURA_DO_ASSISTENTE` (`MolduraDoAssistente`). Abaixo disso, ou sem apoio, uma coluna só, com o apoio depois da principal.
 */
export function ColunasDoAssistente({ largura, principal, apoio }: { largura: number; principal: ReactNode; apoio?: ReactNode }) {
  if (!apoio || largura < LARGURA_DUAS_COLUNAS) {
    return <View style={estilos.coluna}>{principal}{apoio ?? null}</View>;
  }
  return (
    <View style={estilos.linha}>
      <View style={[estilos.coluna, estilos.principal]}>{principal}</View>
      <View role="complementary" aria-label="Sobre esta etapa" style={[estilos.coluna, { width: larguraDoApoio(largura) }]}>{apoio}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  principal: { flex: 1, minWidth: 0 },
});
