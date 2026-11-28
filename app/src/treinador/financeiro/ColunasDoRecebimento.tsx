import type { ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { LARGURA_COLUNA_DA_PREVIA, LARGURA_COLUNA_DAS_FORMAS, VAO_DO_RECEBIMENTO } from '../../dominio/recebimento';
import { espaco } from '../../tema/tokens';
import { useAreaDaTela } from '../../ui/useAreaDaTela';

/** O que o rodapé fixo da aba ocupa embaixo (status e botões): a prévia fixa nunca fica atrás dele. */
const ALTURA_DO_RODAPE = 96;

/**
 * Aba Recebimento (pedido do Gustavo, 28/11): da faixa larga em diante (1600 px de área), três colunas, formas (480) |
 * integrações externas (o resto) | "O que o aluno vê" (400, fixa ao rolar: sticky na web, com rolagem própria se passar da
 * janela); abaixo, uma coluna só, na largura toda, nessa ordem. A mesma árvore nos dois arranjos: só o estilo muda e os campos
 * não remontam; antes da primeira medida da `Tela` (largura 0) fica invisível, sem a piscada de uma para três colunas.
 */
export function ColunasDoRecebimento({ tresColunas, formas, integracoes, previa }: {
  tresColunas: boolean;
  formas: ReactNode;
  integracoes: ReactNode;
  previa: ReactNode;
}) {
  const { largura } = useAreaDaTela();
  const { height } = useWindowDimensions();
  // `position: sticky` e `overflowY` existem no react-native-web, mas não no tipo do React Native (o mesmo da Ajuda).
  const fixa = (tresColunas && Platform.OS === 'web'
    ? { position: 'sticky', top: espaco(2), maxHeight: height - espaco(4) - ALTURA_DO_RODAPE, overflowY: 'auto' }
    : {}) as unknown as ViewStyle;
  return (
    <View style={[estilos.colunas, tresColunas ? estilos.lado : null, largura === 0 ? estilos.semMedida : null]}>
      {/* Sem integrações (nenhuma ligada na instalação), as formas ficam com o meio: nunca um buraco à direita. */}
      <View style={[estilos.coluna, tresColunas ? (integracoes ? estilos.formas : estilos.flexivel) : null]}>{formas}</View>
      {integracoes ? <View style={[estilos.coluna, tresColunas ? estilos.flexivel : null]}>{integracoes}</View> : null}
      {previa ? <View style={[estilos.coluna, tresColunas ? estilos.previa : null, fixa]}>{previa}</View> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  colunas: { gap: VAO_DO_RECEBIMENTO, width: '100%' },
  semMedida: { opacity: 0 },
  // `flex-start`: sem ele a prévia estica até a altura das formas e o `sticky` não tem para onde andar.
  lado: { flexDirection: 'row', alignItems: 'flex-start' },
  coluna: { gap: espaco(2), minWidth: 0 },
  formas: { width: LARGURA_COLUNA_DAS_FORMAS, flexShrink: 0 },
  flexivel: { flex: 1 },
  previa: { width: LARGURA_COLUNA_DA_PREVIA, flexShrink: 0 },
});
