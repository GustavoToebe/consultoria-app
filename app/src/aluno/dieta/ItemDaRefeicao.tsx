import { StyleSheet, View } from 'react-native';

import type { AlimentoMarcado, ItemDieta, SubstitutoDieta } from '../../api/tipos';
import type { ValoresVisiveis } from '../../dominio/exibicaoDosValores';
import { normalizarObservacaoDoItem } from '../../dominio/dieta';
import { partesDaQuantidade } from '../../dominio/medidaCaseira';
import { textoDoSubstituto } from '../../dominio/substitutos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, type CorDeIdentificacao } from '../../tema/tokens';
import { BotaoMarcar } from '../../ui/BotaoMarcar';
import { Texto } from '../../ui/Texto';
import { ValoresDaDieta, type ValoresComFibra } from '../../ui/ValoresDaDieta';
import { PilulaDaQuantidade } from '../PilulaDaQuantidade';
import { ComiOSubstituto } from './ComiOSubstituto';
import { SubstitutosDoItem } from './SubstitutosDoItem';

/** O que o item precisa da marcação; ausente = marcação desligada (o item fica como sempre foi). */
export interface MarcacaoDoItem {
  marcado: AlimentoMarcado | undefined;
  /** Marcado agora, com a tela aberta: o ✓ verde. */
  agora: boolean;
  previa: boolean;
  aoAlternar: () => void;
  aoComerSubstituto: (s: SubstitutoDieta) => void;
}

/**
 * Um alimento da refeição na dieta do aluno: nome, valores (pelo modo de exibição), observação, substitutos e a quantidade
 * na etiqueta da cor da refeição (Frente G, D14). Com a marcação, o ✓ à esquerda (o `BotaoMarcar` da mobilidade: neutro no
 * que já estava marcado, verde só no que acabou de marcar; desabilitado na prévia), "com <substituto>" quando foi trocado e
 * "Comi o substituto" ao lado de "Pode trocar por".
 */
export function ItemDaRefeicao({ item, cor, visiveis, valores, marcacao }: {
  item: ItemDieta; cor: CorDeIdentificacao; visiveis: ValoresVisiveis; valores: ValoresComFibra; marcacao?: MarcacaoDoItem;
}) {
  const { cores } = useTema();
  const feito = !!marcacao?.marcado;
  // Com medida caseira (D4): o número de medidas grande e "colheres de sopa (100 g)" ao lado; o peso real sempre aparece.
  const { numero: quantidade, resto: unidade } = partesDaQuantidade(item);
  const nome = item.nome.trim() || 'Alimento';
  const comido = marcacao?.marcado?.substituto ?? null;
  const observacao = normalizarObservacaoDoItem(item.observacao);
  return (
    <View style={[estilos.item, { borderColor: cores.divisor }]}>
      {marcacao ? (
        <BotaoMarcar feito={feito} agora={feito && marcacao.agora} rotulo={`Marcar ${nome}`} desabilitado={marcacao.previa} aoTocar={marcacao.aoAlternar} />
      ) : null}
      <View style={estilos.nome}>
        <Texto numerico style={estilos.forte}>{item.nome}</Texto>
        {comido ? <Texto variante="pequeno" numerico cor={cores.texto}>{`com ${textoDoSubstituto(comido, visiveis.kcal)}`}</Texto> : null}
        {visiveis.macros ? <ValoresDaDieta totais={valores} inicio semKcal={!visiveis.kcal} /> : null}
        {/* A observação do treinador sobre o alimento (lote 30/11): só se mostra, nada é calculado; vazia não aparece. */}
        {observacao ? <Texto variante="pequeno" testID="observacao-do-alimento">{observacao}</Texto> : null}
        <SubstitutosDoItem substitutos={item.substitutos} nome={item.nome} comKcal={visiveis.kcal}
          acao={marcacao && item.substitutos?.length ? (
            <ComiOSubstituto nome={nome} substitutos={item.substitutos} comido={comido} comKcal={visiveis.kcal} previa={marcacao.previa}
              aoEscolher={marcacao.aoComerSubstituto} />
          ) : undefined} />
      </View>
      <PilulaDaQuantidade numero={quantidade} resto={unidade || null} cor={cor.cor} fundo={cor.fundo}
        rotuloAcessivel={`Quantidade: ${unidade ? `${quantidade} ${unidade}` : quantidade}`} />
    </View>
  );
}

const estilos = StyleSheet.create({
  item: { borderTopWidth: 1, paddingTop: espaco(1), flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  nome: { flex: 1, minWidth: 0, gap: 2 },
  forte: { fontFamily: fontes.semi },
});
