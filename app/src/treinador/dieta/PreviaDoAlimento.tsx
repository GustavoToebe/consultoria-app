import { Eye } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { PilulaDaQuantidade } from '../../aluno/PilulaDaQuantidade';
import type { ItemDieta } from '../../api/tipos';
import { normalizarObservacaoDoItem, somar } from '../../dominio/dieta';
import { numeroParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { ValoresDaDieta } from '../../ui/ValoresDaDieta';

/** Mesma largura da barra da refeição na dieta do aluno e no cartão do editor. */
const BARRA_DA_REFEICAO = 6;

/**
 * Prévia para o aluno do alimento aberto no editor da dieta (30/11, no molde da `PreviaDaSerie` do treino): o item como a
 * dieta do aluno o mostra hoje (`aluno/DietaDoAluno`, `CartaoRefeicaoAluno`): o nome, os valores (kcal, P, C, G e a fibra)
 * e a etiqueta da quantidade à direita na cor da refeição, num cartão com a barra dela, e a observação do alimento embaixo
 * (texto secundário, só com texto). Sem quantidade, "—". Só leitura:
 * nada é registrado nem sai da tela. `acao` é o "Minimizar prévia" à direita do título.
 */
export function PreviaDoAlimento({ item, nomeDaRefeicao, cor, comFibra, acao }: {
  item: ItemDieta;
  /** O título do cartão, como o aluno vê ("Refeição" sem nome). */
  nomeDaRefeicao: string;
  /** Cor da refeição (`identificacao[corDaRefeicao(posicao)]`); sem ela, as cores neutras do cartão. */
  cor?: { cor: string; fundo: string };
  /**
   * O aluno só vê a fibra quando algum item da dieta tem fibra (`algumItemComFibra`).
   * shortcut: aqui decide pela opção aberta, não pela dieta inteira; trocar se o editor passar a dieta toda à refeição.
   */
  comFibra: boolean;
  acao?: ReactNode;
}) {
  const { cores } = useTema();
  const totais = somar([item]);
  const valores = comFibra ? totais : { ...totais, fibra: undefined };
  const quantidade = numeroParaTela(item.quantidade);
  const unidade = item.quantidade === null ? '' : (item.unidade ?? '').trim();
  const corDaPilula = cor?.cor ?? cores.texto;
  const observacao = normalizarObservacaoDoItem(item.observacao);
  return (
    <View style={estilos.previa}>
      <View style={estilos.cabecalho}>
        <View aria-hidden><Eye size={14} color={cores.textoSuave} /></View>
        <Texto variante="secao" style={estilos.titulo}>Prévia para o aluno</Texto>
        {acao ? <View style={estilos.acao}>{acao}</View> : null}
      </View>
      <View role="group" aria-label="Prévia para o aluno"
        style={[estilos.cartao, { backgroundColor: cores.superficie, borderColor: cores.borda, borderLeftColor: cor?.cor ?? cores.borda }]}>
        <Texto variante="pequeno" numberOfLines={1}>{nomeDaRefeicao}</Texto>
        <View style={[estilos.item, { borderColor: cores.divisor }]}>
          <View style={estilos.nome}>
            <Texto numerico style={estilos.forte}>{item.nome || 'Item sem nome'}</Texto>
            <ValoresDaDieta totais={valores} inicio />
            {observacao ? <Texto variante="pequeno" testID="observacao-do-alimento">{observacao}</Texto> : null}
          </View>
          <PilulaDaQuantidade numero={quantidade} resto={unidade || null} cor={corDaPilula} fundo={cor?.fundo}
            rotuloAcessivel={`Quantidade: ${unidade ? `${quantidade} ${unidade}` : quantidade}`} />
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  previa: { width: '100%', gap: espaco(1.5) },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  titulo: { flex: 1, minWidth: 0 },
  // A ação (alvo de 44) centrada na linha do título sem empurrar o cartão, como na prévia da série.
  acao: { marginVertical: -espaco(1.5) },
  cartao: { borderWidth: 1, borderLeftWidth: BARRA_DA_REFEICAO, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  // A linha do item como na dieta do aluno: o fio em cima, o nome e os valores à esquerda, a etiqueta à direita.
  item: { borderTopWidth: 1, paddingTop: espaco(1), flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  nome: { flex: 1, minWidth: 0, gap: 2 },
  forte: { fontFamily: fontes.semi },
});
