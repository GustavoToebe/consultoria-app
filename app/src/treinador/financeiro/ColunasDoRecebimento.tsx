import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { LARGURA_COLUNA_DA_PREVIA, LARGURA_COLUNA_DAS_FORMAS, VAO_DO_RECEBIMENTO } from '../../dominio/recebimento';
import { espaco } from '../../tema/tokens';
import { useAreaDaTela } from '../../ui/useAreaDaTela';

/**
 * Aba Recebimento (pedido do Gustavo, 28/11; mesma altura em 30/11): da faixa larga em diante (1600 px de área), três colunas
 * da MESMA altura, formas (480) | integrações externas (o resto, sem teto: cresce até encher a área) | "O que o aluno vê" (400);
 * o último cartão de cada coluna estica até o fim da linha (`PREENCHER_A_COLUNA`), sem buraco embaixo. A prévia deixou de
 * ficar fixa ao rolar (uma coluna esticada não tem para onde andar). Abaixo, uma coluna só, na largura toda, nessa ordem. A
 * mesma árvore nos dois arranjos: só o estilo muda e os campos não remontam; antes da primeira medida da `Tela` (largura 0)
 * fica invisível, sem a piscada de uma para três colunas.
 */
export function ColunasDoRecebimento({ tresColunas, formas, integracoes, previa }: {
  tresColunas: boolean;
  formas: ReactNode;
  integracoes: ReactNode;
  previa: ReactNode;
}) {
  const { largura } = useAreaDaTela();
  return (
    <View style={[estilos.colunas, tresColunas ? estilos.lado : null, largura === 0 ? estilos.semMedida : null]}>
      {/* Sem integrações (nenhuma ligada na instalação), as formas ficam com o meio: nunca um buraco à direita. */}
      <View style={[estilos.coluna, tresColunas ? (integracoes ? estilos.formas : estilos.flexivel) : null]}>{formas}</View>
      {integracoes ? <View style={[estilos.coluna, tresColunas ? estilos.flexivel : null]}>{integracoes}</View> : null}
      {previa ? <View style={[estilos.coluna, tresColunas ? estilos.previa : null]}>{previa}</View> : null}
    </View>
  );
}

/**
 * O último cartão de cada coluna: cresce até a altura da linha (nas três colunas, que esticam). Numa coluna só a altura é a do
 * conteúdo e o crescimento não faz nada. `flexGrow` sem base 0: a base 0 encolheria o cartão numa coluna sem altura fixa.
 */
export const PREENCHER_A_COLUNA = { flexGrow: 1 } as const;

const estilos = StyleSheet.create({
  colunas: { gap: VAO_DO_RECEBIMENTO, width: '100%' },
  semMedida: { opacity: 0 },
  // `stretch`: as três colunas com a altura da mais alta.
  lado: { flexDirection: 'row', alignItems: 'stretch' },
  coluna: { gap: espaco(2), minWidth: 0 },
  formas: { width: LARGURA_COLUNA_DAS_FORMAS, flexShrink: 0 },
  flexivel: { flex: 1 },
  previa: { width: LARGURA_COLUNA_DA_PREVIA, flexShrink: 0 },
});
