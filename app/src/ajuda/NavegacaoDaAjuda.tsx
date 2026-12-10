import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { IndiceDeSecoes } from '../ui/IndiceDeSecoes';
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

/**
 * Web: a coluna fica parada enquanto a página rola e rola por dentro quando passa da altura da janela. `teto` (a altura da
 * coluna principal, sem faixa vazia, 09/12): a lateral também não passa dela, senão a linha fica com a altura da lateral e a
 * principal acaba antes da base (o índice de 26 assuntos é mais alto que a página inicial).
 */
export function useFixo(teto?: number): ViewStyle {
  const { height } = useWindowDimensions();
  const maxHeight = Math.min(height - espaco(4), teto ? Math.max(teto, MINIMO_DO_FIXO) : Infinity);
  return (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), maxHeight, overflowY: 'auto' } : {}) as unknown as ViewStyle;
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
 * Índice da Ajuda (PC): "Começar a usar", os assuntos com a contagem de tópicos e as perguntas frequentes (menos na
 * área a partir de 1760 px, onde elas têm coluna própria, `ColunaDasPerguntas`). O assunto aberto tem `aria-current="location"`.
 */
export function IndiceDaAjuda({ entradas, atual, aoEscolher, largura, teto }: {
  entradas: readonly EntradaDoIndice[]; atual: string; aoEscolher: (id: string) => void; largura: number;
  /** Altura da coluna principal (`useFixo`). */
  teto?: number;
}) {
  const fixo = useFixo(teto);
  return (
    <View role="navigation" aria-label="Tópicos da ajuda" style={[estilos.coluna, { width: largura }, fixo]}>
      <Texto variante="secao" style={estilos.titulo}>Assuntos</Texto>
      {entradas.map((e) => (
        <Linha key={e.id} ativo={e.id === atual} rotulo={e.rotulo} aoTocar={() => aoEscolher(e.id)}
          detalhe={e.quantos === undefined ? undefined : String(e.quantos)}
          rotuloAcessivel={e.quantos === undefined ? undefined : `${e.rotulo}, ${e.quantos} ${e.quantos === 1 ? 'tópico' : 'tópicos'}`} />
      ))}
    </View>
  );
}

/**
 * "Nesta página" (PC largo): os tópicos do artigo aberto no cartão das três telas (`IndiceDeSecoes`, como no editor de
 * questionário e nos Termos), com o que está à vista destacado ao rolar, parado ao rolar e nunca além da base da janela.
 * Sem número (os tópicos não são numerados no artigo); cada item é um link até o tópico.
 */
export function NestaPagina({ topicos, atual, aoEscolher, largura }: {
  topicos: readonly { id: string; titulo: string }[]; atual: number; aoEscolher: (indice: number) => void; largura: number;
}) {
  return <IndiceDeSecoes itens={topicos.map((t) => ({ chave: t.id, titulo: t.titulo }))} atual={atual} aoEscolher={aoEscolher}
    aria="Nesta página" papel="link" fixo={espaco(2)} style={{ width: largura }} />;
}

const estilos = StyleSheet.create({
  // A folga de 4 px deixa o anel de foco (2 px + 2 px) inteiro: a coluna rola por dentro e cortaria a borda.
  coluna: { alignSelf: 'flex-start', gap: 2, padding: 4 },
  titulo: { paddingHorizontal: espaco(1.5), paddingBottom: espaco(1) },
  linha: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(0.75), borderRadius: RAIO },
  rotulo: { flex: 1, minWidth: 0 },
  indicador: { position: 'absolute', left: 0, top: '50%', marginTop: -8, width: 3, height: 16, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
});
