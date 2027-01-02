import { useRef, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { IndiceDeSecoes, useTetoNaJanela } from '../ui/IndiceDeSecoes';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

export interface EntradaDoIndice {
  id: string;
  rotulo: string;
  /** Tópicos do artigo; ausente na página inicial. */
  quantos?: number;
}

/** Abaixo disto a coluna lateral não encolhe para acompanhar uma coluna principal curta (busca sem resultado). */
const MINIMO_DO_FIXO = 400;
/** Onde a coluna gruda ao rolar (o mesmo do "Nesta página"). */
const TOPO_DO_FIXO = espaco(2);

/**
 * Coluna lateral da Ajuda (índice e perguntas frequentes; pedido de 11/12, sem faixa vazia): um cartão que ocupa a altura
 * disponível, da posição dele até 16 px acima da base da janela (`useTetoNaJanela`, relida ao rolar), e que nunca passa da
 * fim da coluna principal (`teto`): com a página mais baixa que a janela, ou rolada até o fim, termina junto com o centro. Na web ele gruda
 * ao rolar e só a lista rola por dentro, com a barra fina do `global.css` (`data-rolagem-fina`: sem setas, nas cores do
 * tema). A barra respeita "Barras de rolagem escuras" (a mesma condição do `color-scheme` do `_layout`): no tema escuro com
 * a preferência desligada, ela fica clara.
 */
export function useColunaLateral(ref: RefObject<View | null>, teto?: number): { coluna: ViewStyle; lista: ViewStyle; barra: object } {
  const { modo, preferencias } = useTema();
  const height = useTetoNaJanela(TOPO_DO_FIXO, ref, teto ? Math.max(teto, MINIMO_DO_FIXO) : undefined);
  if (Platform.OS !== 'web' || height === undefined) return { coluna: {}, lista: {}, barra: {} };
  const clara = modo === 'ESCURO' && !preferencias.barrasEscuras;
  // `sticky` e `overflowY` não estão no tipo do React Native; o react-native-web os passa ao CSS (e o `dataSet` vira `data-*`).
  return {
    coluna: { position: 'sticky', top: TOPO_DO_FIXO, height } as unknown as ViewStyle,
    lista: { overflowY: 'auto' } as unknown as ViewStyle,
    // `colunaQueGruda`: o guarda de rolagem interna (e2e) não cobra a lista que termina junto com o centro por decisão de 11/12.
    barra: { dataSet: { rolagemFina: clara ? 'clara' : 'tema', colunaQueGruda: 'sim' } },
  };
}

/** Linha de navegação: seleção neutra (`superficie3`), texto principal em negrito e o indicador da marca; a cor nunca é o único sinal. */
function Linha({ ativo, rotulo, detalhe, rotuloAcessivel, aoTocar }: {
  ativo: boolean; rotulo: string; detalhe?: string; rotuloAcessivel?: string; aoTocar: () => void;
}) {
  const { cores, marcaPeca } = useTema();
  return (
    <Pressable accessibilityRole="button" aria-label={rotuloAcessivel} aria-current={ativo ? 'location' : undefined} onPress={aoTocar}
      style={(estado) => [estilos.linha, ativo ? { backgroundColor: cores.superficie3 } : sobre(estado) && { backgroundColor: cores.superficie2 }]}>
      {ativo ? <View aria-hidden style={[estilos.indicador, { backgroundColor: marcaPeca }]} /> : null}
      <Texto variante="corpo" style={[estilos.rotulo, { color: ativo ? cores.texto : cores.textoSuave, fontFamily: ativo ? fontes.semi : fontes.medio }]}>{rotulo}</Texto>
      {detalhe ? <Texto variante="pequeno" numerico aria-hidden>{detalhe}</Texto> : null}
    </Pressable>
  );
}

/**
 * Índice da Ajuda (PC, só com um assunto aberto: na página inicial a grade dos assuntos já é o índice, 11/12): "Começar a
 * usar", os assuntos com a contagem de tópicos e as perguntas frequentes (menos na área a partir de 1760 px, onde elas têm
 * coluna própria, `ColunaDasPerguntas`). O assunto aberto tem `aria-current="location"`.
 */
export function IndiceDaAjuda({ entradas, atual, aoEscolher, largura, teto }: {
  entradas: readonly EntradaDoIndice[]; atual: string; aoEscolher: (id: string) => void; largura: number;
  /** Altura da coluna principal (`useColunaLateral`). */
  teto?: number;
}) {
  const ref = useRef<View>(null);
  const lateral = useColunaLateral(ref, teto);
  return (
    <View ref={ref} role="navigation" aria-label="Tópicos da ajuda" style={[estilos.fora, { width: largura }, lateral.coluna]}>
      <Cartao style={estilos.cartao}>
        <Texto variante="secao" style={estilos.titulo}>Assuntos</Texto>
        <View style={[estilos.lista, lateral.lista]} {...lateral.barra}>
          {entradas.map((e) => (
            <Linha key={e.id} ativo={e.id === atual} rotulo={e.rotulo} aoTocar={() => aoEscolher(e.id)}
              detalhe={e.quantos === undefined ? undefined : String(e.quantos)}
              rotuloAcessivel={e.quantos === undefined ? undefined : `${e.rotulo}, ${e.quantos} ${e.quantos === 1 ? 'tópico' : 'tópicos'}`} />
          ))}
        </View>
      </Cartao>
    </View>
  );
}

/**
 * "Nesta página" (PC largo): os tópicos do artigo aberto no cartão das três telas (`IndiceDeSecoes`, como no editor de
 * questionário e nos Termos), com o que está à vista destacado ao rolar, parado ao rolar e nunca além da base da janela.
 * Sem número (os tópicos não são numerados no artigo); cada item é um link até o tópico.
 */
export function NestaPagina({ topicos, atual, aoEscolher, largura, teto }: {
  topicos: readonly { id: string; titulo: string }[]; atual: number; aoEscolher: (indice: number) => void; largura: number; teto?: number;
}) {
  return <IndiceDeSecoes itens={topicos.map((t) => ({ chave: t.id, titulo: t.titulo }))} atual={atual} aoEscolher={aoEscolher}
    aria="Nesta página" papel="link" fixo={espaco(2)} alturaDaLinha={teto ? Math.max(teto, MINIMO_DO_FIXO) : undefined} style={{ width: largura }} />;
}

/** O cartão da coluna lateral (índice e perguntas): ocupa a altura da coluna e só a lista rola. */
export const estilosDaColunaLateral = StyleSheet.create({
  fora: { alignSelf: 'flex-start', flexShrink: 0 },
  cartao: { flexGrow: 1, flexShrink: 1, minHeight: 0, padding: 0, gap: 0, overflow: 'hidden' },
});

const estilos = StyleSheet.create({
  ...estilosDaColunaLateral,
  titulo: { paddingHorizontal: espaco(2.5), paddingTop: espaco(2), paddingBottom: espaco(1) },
  // A folga de 4 px deixa o anel de foco (2 px + 2 px) inteiro: a lista rola por dentro e cortaria a borda.
  lista: { flexShrink: 1, minHeight: 0, gap: 2, paddingHorizontal: espaco(1), paddingTop: 4, paddingBottom: espaco(1) },
  linha: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75), borderRadius: RAIO },
  rotulo: { flex: 1, minWidth: 0 },
  indicador: { position: 'absolute', left: 0, top: '50%', marginTop: -8, width: 3, height: 16, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
});
