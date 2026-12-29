import { UtensilsCrossed } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Refeicao } from '../../api/tipos';
import { algumValorParcial, opcaoDoTotalDoDia, textoDaAgua, totalDoDia, type TotaisComFibra } from '../../dominio/dieta';
import { inteiroComMilhar, SEM_DADO } from '../../dominio/formatos';
import { dietaLida, type GrupoPorMomento, type LinhaDoPrescrito } from '../../dominio/prescritoDaAtualizacao';
import { secoesDaDieta } from '../../dominio/variacoesDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { MACROS, MarcaDoMacro, TotalParaLeitor } from '../../ui/ValoresDaDieta';
import { AbasDeVariacao } from '../dieta/AbasDeVariacao';
import { ListaDeRefeicoes } from '../dieta/ListaDeRefeicoes';
import { RefeicaoEmLeitura } from '../dieta/RefeicaoEmLeitura';
import { TituloComContagens } from '../plano/SeloContagem';
import { mostrarAbaixoDaBarra } from '../plano/TelaDoEditor';
import { ID_DO_INSPETOR } from '../treino/InspetorDoExercicio';
import { useAbertos } from './useAbertos';

const SEM_PROBLEMA: ReadonlySet<string> = new Set();

/**
 * A dieta do "Prescrição no envio" (29/12, `docs/planos/prescricao-no-envio-22-12.md`), na mesma ideia do treino e com as
 * peças de leitura do editor de dieta: as variações em abas (se houver), o total do dia numa linha e as refeições, em lista
 * com a aberta ao lado (`duas`) ou em cartões que abrem e fecham. Uma versão por instância (`key`), como o treino.
 */
export function DietaDoPrescrito({ conteudo, duas, secaoUid, aoMudarSecao }: {
  conteudo: unknown; duas: boolean; secaoUid: string | undefined; aoMudarSecao: (uid: string) => void;
}) {
  const [dieta] = useState(() => dietaLida(conteudo));
  const secoes = secoesDaDieta(dieta);
  const secao = secoes.find((s) => s.uid === secaoUid) ?? secoes[0];
  return (
    <View style={estilos.dieta}>
      {secoes.length > 1 && secao.uid ? <AbasDeVariacao variacoes={dieta.variacoes} aberta={secao.uid} comProblema={SEM_PROBLEMA} aoAbrir={aoMudarSecao} /> : null}
      <TotalDoDiaEmLinha refeicoes={secao.refeicoes} aguaLitros={dieta.aguaLitros} />
      {secao.refeicoes.length === 0 ? <Texto variante="suave">Sem refeições nesta variação.</Texto>
        : <Refeicoes key={secao.uid} refs={secao.refeicoes} duas={duas} />}
    </View>
  );
}

function Refeicoes({ refs, duas }: { refs: Refeicao[]; duas: boolean }) {
  const [escolhida, setEscolhida] = useState(refs[0].uid);
  const { abertos, alternar } = useAbertos(refs[0].uid);
  if (!duas) {
    return <View style={estilos.cartoes}>{refs.map((r, i) => <RefeicaoEmLeitura key={r.uid} refeicao={r} posicao={i} aberta={abertos.has(r.uid)} aoAlternar={() => alternar(r.uid)} />)}</View>;
  }
  const indice = refs.findIndex((r) => r.uid === escolhida);
  return (
    <View style={estilos.colunas} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
      <View style={estilos.lista}>
        <TituloComContagens titulo="Refeições" nivel={3} variante="rotulo" contagens={[{ texto: String(refs.length), Icone: UtensilsCrossed, cor: 'AZUL' }]} />
        <ListaDeRefeicoes leitura refs={refs} escolhidaUid={escolhida} comErro={SEM_PROBLEMA} aoEscolher={(uid) => { setEscolhida(uid); mostrarAbaixoDaBarra(ID_DO_INSPETOR); }} />
      </View>
      <View nativeID={ID_DO_INSPETOR} style={estilos.detalhe}><RefeicaoEmLeitura key={escolhida} refeicao={refs[indice]} posicao={indice} style={estilos.cresce} /></View>
    </View>
  );
}

/** "1.623 kcal · P 120 · C 202 · G 38", gramas inteiras com a marca de cada macro; o leitor ouve a frase de `quem` por extenso. */
function LinhaDosValores({ totais: t, quem }: { totais: TotaisComFibra; quem: string }) {
  const { cores } = useTema();
  const inteiro = (v: number | null) => (v === null ? SEM_DADO : inteiroComMilhar(Math.round(v)));
  const estilo = [estilos.tabular, estilos.forte, { color: cores.texto }];
  return (
    <>
      <View aria-hidden style={estilos.valores}>
        <Texto variante="pequeno" style={estilo}>{`${inteiro(t.kcal)} kcal${t.kcal !== null && algumValorParcial(t) ? ' (parcial)' : ''}`}</Texto>
        {MACROS.map((m) => (
          <View key={m.chave} style={estilos.macro}>
            <MarcaDoMacro cor={m.cor} />
            <Texto variante="pequeno" style={estilo}>{`${m.curto} ${inteiro(t[m.chave])}`}</Texto>
          </View>
        ))}
      </View>
      <TotalParaLeitor rotulo={quem} totais={t} />
    </>
  );
}

/** O total do dia da variação (o mesmo do editor, `totalDoDia`: a primeira opção de cada refeição) e a água. */
function TotalDoDiaEmLinha({ refeicoes, aguaLitros }: { refeicoes: Refeicao[]; aguaLitros: number | null }) {
  const agua = textoDaAgua(aguaLitros);
  const comOpcoes = refeicoes.some((r) => r.opcoes.length > 1);
  const rotulo = `Total do dia${comOpcoes ? ` (${opcaoDoTotalDoDia(refeicoes).nome})` : ''}`;
  if (refeicoes.length === 0 && !agua) return null;
  return (
    <View testID="total-do-dia" style={estilos.total}>
      {refeicoes.length > 0 ? (
        <>
          <Texto variante="rotulo" aria-hidden>{rotulo}</Texto>
          <LinhaDosValores totais={totalDoDia(refeicoes)} quem={rotulo} />
        </>
      ) : null}
      {agua ? <Texto variante="pequeno" style={estilos.tabular}>{`Água: ${agua}`}</Texto> : null}
    </View>
  );
}

/**
 * Uma linha por item: o nome e, logo depois, a dose em destaque (descem juntos quando não cabem); embaixo, o que o treinador
 * escreveu. Dose ausente = "—", nunca inventada.
 */
function Linhas({ linhas }: { linhas: LinhaDoPrescrito[] }) {
  const { cores } = useTema();
  return (
    <View role="list" style={estilos.linhas}>
      {linhas.map((l, i) => (
        <View key={l.chave} role="listitem" testID="linha-do-prescrito" style={[estilos.item, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null]}>
          <View style={estilos.linha}>
            <Texto style={estilos.nomeDoItem}>{l.nome}</Texto>
            <Texto testID="quantidade" style={[estilos.quantidade, { color: l.detalhe ? cores.texto : cores.textoSuave }]}>{l.detalhe ?? SEM_DADO}</Texto>
          </View>
          {l.observacao ? <Texto variante="pequeno">{l.observacao}</Texto> : null}
        </View>
      ))}
    </View>
  );
}

/** Suplementos e medicação: um cartão por momento ("Primeira refeição"), um embaixo do outro. */
export function PorMomento({ grupos }: { grupos: GrupoPorMomento[] }) {
  return (
    <View style={estilos.cartoes}>
      {grupos.map((g) => <Cartao key={g.chave} titulo={g.momento} nivel={3}><Linhas linhas={g.itens} /></Cartao>)}
    </View>
  );
}

const estilos = StyleSheet.create({
  dieta: { gap: espaco(2) },
  cartoes: { gap: espaco(1.5) },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  // A mesma largura da lista de exercícios (`ListaDeExercicios`): trocar de aba não muda as colunas de lugar.
  lista: { flexBasis: '30%', minWidth: espaco(30), maxWidth: 300, flexShrink: 0, gap: espaco(1.5) },
  detalhe: { flex: 1, minWidth: 0, alignSelf: 'stretch' },
  cresce: { flexGrow: 1 },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(0.5) },
  valores: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.25), rowGap: 2 },
  macro: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  tabular: { fontVariant: ['tabular-nums'] },
  forte: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 21 },
  // O recuo da primeira e da última linha entra no do cartão, para o texto não ficar mais longe da borda que o resto.
  linhas: { marginVertical: -espaco(1) },
  item: { paddingVertical: espaco(1), gap: 2 },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
  nomeDoItem: { flexShrink: 1 },
  quantidade: { fontFamily: fontes.semi, fontVariant: ['tabular-nums'] },
});
