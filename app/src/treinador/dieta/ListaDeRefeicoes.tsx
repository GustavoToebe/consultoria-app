import { StyleSheet, View } from 'react-native';

import type { Refeicao } from '../../api/tipos';
import { espaco } from '../../tema/tokens';
import { AlcaDeArraste, ItemArrastavel, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { ItemDaListaDoEditor } from '../plano/ItemDaListaDoEditor';
import { resumoDaRefeicao, tituloDaRefeicao } from './CartaoRefeicao';

/**
 * Lista (mestre) das refeições em duas colunas: um item por refeição, com a alça de arrastar (arrastar, 18/11). Soltar
 * leva a refeição pela mesma regra das setas (`moverPara`, de uma casa em uma); as setas ficam no ⋯ da refeição.
 */
export function ListaDeRefeicoes({ refs, escolhidaUid, comErro, aoEscolher, aoSoltar, leitura }: {
  refs: Refeicao[];
  /** O editor em leitura: sem a alça de arrastar nem o selo "Editando". */
  leitura: boolean;
  /** Nulo: um complemento está na coluna do editor. */
  escolhidaUid: string | null;
  comErro: ReadonlySet<string>;
  aoEscolher: (uid: string) => void;
  /** Sem ele (leitura) não há arraste. */
  aoSoltar?: (de: number, para: number) => () => void;
}) {
  const arraste = useArrasteDaLista({ total: aoSoltar ? refs.length : 0, aoSoltar: aoSoltar ?? (() => undefined) });
  return (
    <View style={estilos.itens} role="group" accessibilityLabel="Refeições do plano">
      {refs.map((r, ri) => {
        const tituloDaLinha = tituloDaRefeicao(r, ri);
        const resumo = resumoDaRefeicao(r);
        const problema = comErro.has(r.uid);
        return (
          <ItemArrastavel key={r.uid} arraste={arraste} indice={ri}>
            <ItemDaListaDoEditor numero={ri + 1} titulo={tituloDaLinha} linha={resumo} escolhido={r.uid === escolhidaUid}
              comProblema={problema} selo={problema ? { texto: 'Corrigir', tipo: 'perigo' } : undefined}
              rotulo={`Refeição ${ri + 1} de ${refs.length}: ${tituloDaLinha}${problema ? ', corrigir' : ''}. ${resumo}`}
              aoEscolher={() => aoEscolher(r.uid)} alca={leitura ? undefined : <AlcaDeArraste arraste={arraste} indice={ri} />} leitura={leitura} />
          </ItemArrastavel>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({ itens: { gap: espaco(1) } });
