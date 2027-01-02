import { StyleSheet, View } from 'react-native';

import type { ItemDieta } from '../../api/tipos';
import type { ValoresVisiveis } from '../../dominio/exibicaoDosValores';
import { normalizarObservacaoDoItem } from '../../dominio/dieta';
import { partesDaQuantidade } from '../../dominio/medidaCaseira';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, type CorDeIdentificacao } from '../../tema/tokens';
import { AlertaDeAlergeno } from '../../ui/AlertaDeAlergeno';
import { Texto } from '../../ui/Texto';
import { ValoresDaDieta, type ValoresComFibra } from '../../ui/ValoresDaDieta';
import { PilulaDaQuantidade } from '../PilulaDaQuantidade';
import { RecadoDoTreinador } from '../RecadoDoTreinador';
import { SubstitutosDoItem } from './SubstitutosDoItem';

/**
 * Um alimento da refeição na dieta do aluno: nome (inteiro, quebra em linhas e nunca corta), valores (pelo modo de
 * exibição) e a quantidade na etiqueta da cor da refeição (Frente G, D14); embaixo, na largura toda, o recado do treinador e
 * os substitutos (só informação): ao lado da etiqueta, a quantidade do alimento parecia a da troca (30/12). A marcação é da
 * refeição (o check no cabeçalho, 18/12): o alimento não tem check.
 */
export function ItemDaRefeicao({ item, cor, visiveis, valores }: {
  item: ItemDieta; cor: CorDeIdentificacao; visiveis: ValoresVisiveis; valores: ValoresComFibra;
}) {
  const { cores } = useTema();
  // Com medida caseira (D4): o número de medidas grande e "colheres de sopa (100 g)" ao lado; o peso real sempre aparece.
  const { numero: quantidade, resto: unidade } = partesDaQuantidade(item);
  const observacao = normalizarObservacaoDoItem(item.observacao);
  return (
    <View style={[estilos.item, { borderColor: cores.divisor }]}>
      <View style={estilos.linha}>
        <View style={estilos.nome}>
          <Texto numerico style={estilos.forte} testID="nome-do-alimento">{item.nome}</Texto>
          {visiveis.macros ? <ValoresDaDieta totais={valores} inicio semKcal={!visiveis.kcal} /> : null}
        </View>
        <PilulaDaQuantidade numero={quantidade} resto={unidade || null} cor={cor.cor} fundo={cor.fundo}
          rotuloAcessivel={`Quantidade: ${unidade ? `${quantidade} ${unidade}` : quantidade}`} />
      </View>
      <AlertaDeAlergeno itens={[item]} />
      {/* A observação do treinador sobre o alimento (lote 30/11): só se mostra, nada é calculado; vazia não aparece. */}
      <RecadoDoTreinador texto={observacao} testID="observacao-do-alimento" />
      <SubstitutosDoItem substitutos={item.substitutos} nome={item.nome} comKcal={visiveis.kcal} />
    </View>
  );
}

const estilos = StyleSheet.create({
  item: { borderTopWidth: 1, paddingTop: espaco(1), gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  nome: { flex: 1, minWidth: 0, gap: 2 },
  forte: { fontFamily: fontes.semi },
});
