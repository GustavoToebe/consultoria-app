import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { LARGURA_COLUNA_DA_PREVIA, LARGURA_COLUNA_DAS_FORMAS, VAO_DO_RECEBIMENTO } from '../../dominio/recebimento';
import { espaco } from '../../tema/tokens';
import { useAreaDaTela } from '../../ui/useAreaDaTela';

/**
 * Aba Recebimento (pedido do Gustavo, 28/11; mesma altura em 30/11; sem faixa vazia em 08/12): da faixa larga em diante (1600 px
 * de área), três colunas, formas (480) | o meio (o resto, sem teto: a homologação do Overtraining Pay em cima e
 * as integrações externas embaixo) | "O que o aluno vê" (400); as formas esticam até o fim do meio (`PREENCHER_A_COLUNA`),
 * e as integrações (15/12) e a prévia (22/12) têm a altura do conteúdo (regra 4.10: a diferença fica no fim da coluna). A prévia
 * fica fora da linha que estica: a altura dela muda com a situação escolhida e não pode mexer nas formas. A homologação saiu de baixo das formas (08/12): ali a primeira coluna passava de
 * 2500 px de altura ao lado de um cartão de integração com dois terços vazios, e em 2560 e 3440 o meio é largo o bastante para a
 * homologação e as integrações abrirem as seções lado a lado (`secoesLadoALado`), o que deixa as três colunas com alturas
 * parecidas. A prévia não fica fixa ao rolar. Abaixo da faixa larga, uma coluna
 * só, na largura toda, na ordem de sempre: formas, homologação, integrações, prévia. A mesma árvore nos dois arranjos: só o
 * estilo muda e os campos não remontam; antes da primeira medida da `Tela` (largura 0) fica invisível, sem a piscada de uma para
 * três colunas.
 */
export function ColunasDoRecebimento({ tresColunas, formas, homologacao, integracoes, previa }: {
  tresColunas: boolean;
  formas: ReactNode;
  /** A homologação do Overtraining Pay: abre a coluna do meio, antes das integrações. */
  homologacao?: ReactNode;
  integracoes: ReactNode;
  previa: ReactNode;
}) {
  const { largura } = useAreaDaTela();
  const temMeio = !!homologacao || !!integracoes;
  return (
    // `colunasLivres` (15/12): as integrações e a prévia têm a altura do conteúdo, então as colunas podem acabar em alturas diferentes.
    <View style={[estilos.colunas, tresColunas ? estilos.soltas : null, largura === 0 ? estilos.semMedida : null]} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
      {/* Sem o meio (nem Overtraining Pay nem integração na instalação), as formas ficam com ele: nunca um buraco à direita. */}
      <View style={[estilos.formasEMeio, tresColunas ? estilos.lado : null, tresColunas ? estilos.flexivel : null]}>
        <View style={[estilos.coluna, tresColunas ? (temMeio ? estilos.formas : estilos.flexivel) : null]}>{formas}</View>
        {temMeio ? (
          <View style={[estilos.coluna, estilos.meio, tresColunas ? estilos.flexivel : null]}>
            {homologacao}
            {integracoes}
          </View>
        ) : null}
      </View>
      {previa ? <View style={[estilos.coluna, tresColunas ? estilos.previa : null]}>{previa}</View> : null}
    </View>
  );
}

/**
 * O cartão das formas (e a homologação sozinha no meio): cresce até a altura da linha (nas três colunas, que esticam). Numa coluna só a altura é a do
 * conteúdo e o crescimento não faz nada. `flexGrow` sem base 0: a base 0 encolheria o cartão numa coluna sem altura fixa.
 */
export const PREENCHER_A_COLUNA = { flexGrow: 1 } as const;

const estilos = StyleSheet.create({
  colunas: { gap: VAO_DO_RECEBIMENTO, width: '100%' },
  semMedida: { opacity: 0 },
  soltas: { flexDirection: 'row', alignItems: 'flex-start' },
  formasEMeio: { gap: VAO_DO_RECEBIMENTO, minWidth: 0 },
  // `stretch`: as formas e o meio com a altura do mais alto dos dois.
  lado: { flexDirection: 'row', alignItems: 'stretch' },
  coluna: { gap: espaco(2), minWidth: 0 },
  // Homologação e integrações são blocos diferentes: o mesmo vão das colunas entre eles.
  meio: { gap: VAO_DO_RECEBIMENTO },
  formas: { width: LARGURA_COLUNA_DAS_FORMAS, flexShrink: 0 },
  flexivel: { flex: 1 },
  previa: { width: LARGURA_COLUNA_DA_PREVIA, flexShrink: 0 },
});
