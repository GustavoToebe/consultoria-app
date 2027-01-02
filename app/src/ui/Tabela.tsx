import { type ReactNode, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, BORDA_BLOCO, espaco, RAIO } from '../tema/tokens';
import { sobre } from './sobre';
import { superficiePintada } from './superficiePintada';
import { Texto } from './Texto';

export interface ColunaDaTabela<T> {
  chave: string;
  /** Título da coluna; vira o rótulo da linha no modo empilhado. */
  titulo: string;
  render: (linha: T) => ReactNode;
  /** Proporção da coluna (padrão 1) ou largura fixa em px. */
  flex?: number;
  largura?: number;
  /** Largura mínima da coluna `flex`, em px (o nome do aluno não encolhe abaixo disso; o texto corta com reticências). */
  minimo?: number;
  alinhar?: 'esquerda' | 'centro' | 'direita';
  /** No modo empilhado vira o título do cartão, sem rótulo. */
  principal?: boolean;
  /** Coluna de ação (ícone): no modo empilhado vai para o canto do cartão, sem rótulo. */
  acao?: boolean;
  /** Coluna `acao` que é dado (não botão): mostra o título no cabeçalho da tabela larga; no cartão continua sem rótulo. */
  tituloNaTabela?: boolean;
}

interface Props<T> {
  colunas: ColunaDaTabela<T>[];
  linhas: readonly T[];
  chave: (linha: T) => string;
  /** Abaixo desta largura (da própria tabela) as linhas viram cartões empilhados "rótulo: valor". Padrão 520. */
  larguraMinima?: number;
  /** Conteúdo extra abaixo da linha (observação, detalhe), nos dois modos. */
  detalhe?: (linha: T) => ReactNode;
  /** Nome da tabela para o leitor de tela. */
  rotulo?: string;
  /** A linha inteira abre o registro (toque, Enter): nada de botão "Abrir" por linha. */
  aoTocarLinha?: (linha: T) => void;
  /** Rótulo do toque para o leitor de tela ("Abrir inscrição de Fulana"). */
  rotuloDaLinha?: (linha: T) => string;
  /**
   * Controle no começo de cada linha, fora do toque que abre o registro (a caixa de marcar de uma ação em lote): nunca
   * fica dentro do botão da linha. Ocupa uma coluna de 44 px, vazia no cabeçalho. Sem ele, a tabela é a de sempre.
   */
  inicio?: (linha: T) => ReactNode;
  /** Espaço entre as colunas, igual no cabeçalho e nas linhas. Padrão 8; o Financeiro usa 24. */
  vao?: number;
  /** `topo`: linhas de alturas diferentes alinham as células pelo topo do texto (padrão: centro). */
  alinharLinhas?: 'centro' | 'topo';
  /** Teto opcional de largura da tabela em telas largas/ultralargas (no modo empilhado não limita). */
  larguraMaxima?: number;
  /**
   * Linha que pede atenção (a lesão ativa): fundo tingido de `atencao` (`ui/superficiePintada`, liso, fio neutro). Na tabela
   * larga o fio é o das divisórias (nunca borda lateral nem a de baixo da última: quem fecha a tabela é a caixa, que
   * também recorta o fundo pelo raio); no cartão empilhado, a borda do próprio cartão. O sinal nunca vai só na cor: o
   * registro também diz o motivo em texto (o selo "Ativa").
   */
  tingida?: (linha: T) => boolean;
  /**
   * Controle no fim de cada linha, fora do toque que abre o registro (o ⋯ das ações da linha, D18 das Cobranças): como o
   * `inicio`, nunca dentro do botão da linha. Ocupa uma coluna de 44 px, vazia no cabeçalho; no cartão, à direita dele.
   */
  fim?: (linha: T) => ReactNode;
  /** Nome do cabeçalho (vazio na tela) da coluna `fim`, para o leitor de tela. Padrão "Ações". */
  rotuloDoFim?: string;
  /** Título à vista da coluna `fim`, quando ela também mostra um dado (31/12, "Pagamento" nas Cobranças justas). */
  tituloDoFim?: string;
  /** Largura da coluna `fim` quando ela tem mais de um controle (15/12: "Abrir na ficha" e ⋯); padrão, um alvo de 44 px. */
  larguraDoFim?: number;
  /**
   * Linha marcada para uma ação em lote (Cobranças): seleção neutra do app (fundo `sobre`, sem borda nem cor de ação), como a
   * lista de alunos (decidido pelo Gustavo em 14/12, D18.3). A caixa marcada continua dizendo o estado.
   */
  selecionada?: (linha: T) => boolean;
  /** A caixa cresce até a base de quem a contém (lista ao lado de um gráfico); as linhas ficam na altura delas. Só na tabela larga. */
  preencher?: boolean;
  /** Com mais linhas que isto, a tabela fica da altura das primeiras N e o resto rola dentro dela, com o cabeçalho fixo. Só na tabela larga. */
  rolarDepoisDe?: number;
}

/** Largura em que a tabela ainda cabe em colunas; abaixo disso vira cartões. */
export const LARGURA_TABELA = 520;

/**
 * Tabela com cabeçalho quando há largura (a partir de `larguraMinima`, medida na própria tabela) e cartões
 * empilhados no celular, cada um com os pares "rótulo: valor" (nenhuma coluna some, nada rola na horizontal). A
 * coluna `principal` é o título do cartão e a coluna `acao` fica no canto dele.
 */
export function Tabela<T>({ colunas, linhas, chave, larguraMinima = LARGURA_TABELA, detalhe, rotulo, aoTocarLinha, rotuloDaLinha, inicio, fim, rotuloDoFim = 'Ações', tituloDoFim, larguraDoFim, vao, alinharLinhas, larguraMaxima, tingida, selecionada, preencher, rolarDepoisDe }: Props<T>) {
  const { cores, bordas, variante, modo, preferencias } = useTema();
  const [largura, setLargura] = useState<number | null>(null);
  const empilhada = largura !== null && largura < larguraMinima;
  const espacoDasColunas = vao === undefined ? null : { gap: vao };
  const estiloColuna = (c: ColunaDaTabela<T>) => [
    c.largura !== undefined ? { width: c.largura } : { flex: c.flex ?? 1, minWidth: c.minimo ?? 0 },
    c.alinhar === 'centro' ? estilos.centro : c.alinhar === 'direita' ? estilos.direita : null,
  ];
  const principal = colunas.find((c) => c.principal);
  const acao = colunas.find((c) => c.acao);
  const pares = colunas.filter((c) => !c.principal && !c.acao);
  // Tinta de `atencao` sobre `superficie` na tabela larga (a caixa do cartão) e sobre `superficie2` no cartão empilhado.
  const tinta = (l: T, base: 'superficie' | 'superficie2') => {
    if (!tingida?.(l)) return null;
    const p = superficiePintada(cores.atencao, cores[base], variante, cores);
    return { fundo: p.forte, borda: p.borda };
  };
  const topo = alinharLinhas === 'topo';
  const comLados = inicio !== undefined || fim !== undefined;
  const marcada = (l: T) => !!selecionada?.(l);
  const cabecalho = (
    <View role="row" style={[estilos.linha, espacoDasColunas, estilos.cabecalho, inicio ? estilos.semRecuo : null, fim ? estilos.semRecuoAoFim : null, { backgroundColor: cores.superficie3, borderColor: cores.bordaCampo }]}>
      {inicio ? <View role="columnheader" style={estilos.inicio} /> : null}
      {colunas.map((c) => (
        <View key={c.chave} role="columnheader" style={estiloColuna(c)}>
          {c.acao && !c.tituloNaTabela ? null : (
            <Texto variante="secao" style={c.alinhar === 'centro' ? estilos.textoCentro : c.alinhar === 'direita' ? estilos.textoDireita : null}>
              {c.titulo}
            </Texto>
          )}
        </View>
      ))}
      {fim ? <View role="columnheader" aria-label={tituloDoFim ? `${tituloDoFim} e ${rotuloDoFim.toLowerCase()}` : rotuloDoFim} style={[estilos.fim, larguraDoFim ? { width: larguraDoFim } : null, tituloDoFim ? estilos.fimComTitulo : null]}>
        {tituloDoFim ? <Texto variante="secao">{tituloDoFim}</Texto> : null}
      </View> : null}
    </View>
  );
  const fileiras = (quais: readonly T[]) => quais.map((l, i) => {
    // Um fio só entre duas linhas (o de baixo da de cima), sempre o das divisórias (borda neutra, 26/11): a linha
    // tingida não leva borda própria, que dobraria a da caixa nas laterais e embaixo.
    const t = tinta(l, 'superficie');
    const divisoria = i < quais.length - 1 && { borderColor: cores.divisor, borderBottomWidth: 1 };
    const fundo = t ? { backgroundColor: t.fundo } : marcada(l) ? { backgroundColor: cores.sobre } : null;
    return (
      // O `vao` também entre a caixa e a primeira coluna: no cabeçalho a célula vazia do `inicio` já leva esse vão.
      <ComLados key={chave(l)} inicio={inicio?.(l)} fim={fim?.(l)} larguraDoFim={larguraDoFim} comLados={comLados} estilo={[estilos.linhaComInicio, espacoDasColunas, divisoria, fundo]} papel="row" topo={topo}
        realce={aoTocarLinha && !t ? cores.sobre : undefined}>
        <Toque linha={l} aoTocar={aoTocarLinha} rotulo={rotuloDaLinha} papel={comLados ? undefined : 'row'}
          style={(ativo) => [estilos.corpoLinha, comLados ? estilos.resto : null, ativo && !t ? { backgroundColor: cores.sobre } : null, !comLados && divisoria, !comLados && fundo]}>
          <View style={[estilos.linha, espacoDasColunas, topo ? estilos.topo : null, inicio ? estilos.semRecuo : null, fim ? estilos.semRecuoAoFim : null]}>
            {colunas.map((c) => (
              <View key={c.chave} role="cell" style={estiloColuna(c)}>{c.render(l)}</View>
            ))}
          </View>
          {detalhe ? <View style={estilos.detalhe}>{detalhe(l)}</View> : null}
        </Toque>
      </ComLados>
    );
  });
  return (
    <View
      // Na web o papel "list" troca o `div` por `ul`, e o react-native-web não observa o `onLayout` do elemento novo: remontar.
      key={empilhada ? 'cartoes' : 'tabela'}
      accessibilityRole={empilhada ? 'list' : undefined}
      role={empilhada ? undefined : 'table'}
      accessibilityLabel={rotulo}
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      style={empilhada ? estilos.cartoes : [estilos.tabela, preencher ? estilos.preencher : null, larguraMaxima !== undefined ? { maxWidth: larguraMaxima } : null, { borderWidth: bordas.bloco, borderColor: cores.divisor }]}>
      {largura === null ? null : empilhada ? (
        linhas.map((l) => (
          <ComLados key={chave(l)} inicio={inicio?.(l)} fim={fim?.(l)} larguraDoFim={larguraDoFim} comLados={comLados} estilo={estilos.cartaoComInicio}>
            <Toque linha={l} aoTocar={aoTocarLinha} rotulo={rotuloDaLinha}
              style={(ativo) => {
                const t = tinta(l, 'superficie2');
                return [estilos.cartao, comLados ? estilos.resto : null, t ? { backgroundColor: t.fundo, borderColor: t.borda } : { backgroundColor: ativo || marcada(l) ? cores.sobre : cores.superficie2, borderColor: cores.divisor }];
              }}>
              {principal || acao ? (
                <View style={estilos.topoCartao}>
                  {principal ? <View style={estilos.principal}>{principal.render(l)}</View> : null}
                  {acao ? acao.render(l) : null}
                </View>
              ) : null}
              {pares.map((c) => (
                <View key={c.chave} style={estilos.par}>
                  <Texto variante="pequeno" style={estilos.rotuloPar}>{c.titulo}</Texto>
                  <View style={estilos.valorPar}>{c.render(l)}</View>
                </View>
              ))}
              {detalhe ? detalhe(l) : null}
            </Toque>
          </ComLados>
        ))
      ) : rolarDepoisDe !== undefined && linhas.length > rolarDepoisDe ? (
        <>
          {/* O molde das primeiras linhas dá a altura pelo layout (nada medido em JS); a lista inteira rola por cima dele. */}
          <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={INVISIVEL}>
            {cabecalho}
            {fileiras(linhas.slice(0, rolarDepoisDe))}
          </View>
          {/* `tabIndex`: sem botão nas linhas, é o que deixa rolar pelo teclado. */}
          <ScrollView style={StyleSheet.absoluteFill} stickyHeaderIndices={[0]} nestedScrollEnabled
            {...(Platform.OS === 'web' ? { tabIndex: 0, dataSet: { rolagemFina: modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema', rolagemNaAlturaDoVizinho: 'sim' } } as object : null)}>
            {cabecalho}
            {fileiras(linhas)}
          </ScrollView>
        </>
      ) : (
        <>
          {cabecalho}
          {fileiras(linhas)}
        </>
      )}
    </View>
  );
}

/**
 * Sem `inicio` nem `fim` na tabela, só os filhos (a tabela de sempre); com algum, os controles em colunas fixas ao lado do
 * toque da linha (a coluna fica, vazia, na linha que não tem o controle).
 */
function ComLados({ inicio, fim, larguraDoFim, comLados, estilo, papel, topo, realce, children }: {
  inicio: ReactNode | undefined; fim: ReactNode | undefined; larguraDoFim?: number; comLados: boolean; estilo: StyleProp<ViewStyle>; papel?: 'row'; topo?: boolean;
  /**
   * Fundo da linha inteira com o mouse em cima ou o foco dentro (15/12, "Contratos enviados"): o realce do toque do meio
   * também nas células do `inicio` e do `fim`, que antes ficavam de fora. Só na linha da tabela que abre ao tocar.
   */
  realce?: string;
  children: ReactNode;
}) {
  const [mouse, setMouse] = useState(false);
  const [foco, setFoco] = useState(false);
  if (!comLados) return <>{children}</>;
  const lado = [topo ? estilos.inicioNoTopo : null];
  const doRealce = realce ? {
    onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse') setMouse(true); },
    onPointerLeave: () => setMouse(false),
    onFocus: () => setFoco(true),
    onBlur: () => setFoco(false),
  } : {};
  return (
    <View role={papel} style={[estilo, realce && (mouse || foco) ? { backgroundColor: realce } : null]} {...doRealce}>
      {/* No `topo`, a caixa de 44 acompanha a primeira linha de texto em vez do meio da linha alta. */}
      {inicio !== undefined ? <View role={papel ? 'cell' : undefined} style={[estilos.inicio, lado]}>{inicio}</View> : null}
      {children}
      {fim !== undefined ? <View role={papel ? 'cell' : undefined} style={[estilos.fim, larguraDoFim ? { width: larguraDoFim } : null, lado]}>{fim}</View> : null}
    </View>
  );
}

/** Linha (ou cartão) da tabela: com `aoTocar` vira o toque inteiro, com realce no hover; sem, é só uma View. */
function Toque<T>({ linha, aoTocar, rotulo, papel, style, children }: {
  linha: T; aoTocar?: (l: T) => void; rotulo?: (l: T) => string; papel?: 'row';
  style: (ativo: boolean) => StyleProp<ViewStyle>; children: ReactNode;
}) {
  if (!aoTocar) return <View role={papel} style={style(false)}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo?.(linha)} onPress={() => aoTocar(linha)}
      style={(estado) => style(sobre(estado))}>
      {children}
    </Pressable>
  );
}

/** Fora da tela, do teclado e do leitor de tela, mas ocupando o lugar. */
const INVISIVEL = (Platform.OS === 'web' ? { visibility: 'hidden' } : { opacity: 0 }) as ViewStyle;

const estilos = StyleSheet.create({
  preencher: { flexGrow: 1 },
  tabela: { borderWidth: BORDA_BLOCO, borderRadius: RAIO, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), minHeight: 48 },
  cabecalho: { borderBottomWidth: 1, minHeight: 40 },
  // Uma linha de texto (22) com 12 em cima e embaixo fica no meio dos 48, como no centro; duas crescem para baixo.
  topo: { alignItems: 'flex-start', paddingVertical: espaco(1.5) },
  corpoLinha: { paddingVertical: espaco(0.25) },
  detalhe: { paddingHorizontal: espaco(1.5), paddingBottom: espaco(1) },
  centro: { alignItems: 'center' },
  direita: { alignItems: 'flex-end' },
  textoCentro: { textAlign: 'center' },
  textoDireita: { textAlign: 'right' },
  cartoes: { gap: espaco(1) },
  cartao: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.75) },
  topoCartao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  principal: { flex: 1 },
  par: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  rotuloPar: { width: 96, paddingTop: 2 },
  // Coluna do `inicio`: a caixa de 44 px mais o recuo da tabela à esquerda.
  inicio: { width: ALVO_TOQUE + espaco(1.5), paddingLeft: espaco(1), alignItems: 'flex-start', justifyContent: 'center', flexShrink: 0 },
  inicioNoTopo: { justifyContent: 'flex-start', paddingTop: espaco(0.25) },
  linhaComInicio: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(1) },
  cartaoComInicio: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.5) },
  resto: { flex: 1, minWidth: 0 },
  semRecuo: { paddingLeft: 0 },
  semRecuoAoFim: { paddingRight: 0 },
  // Coluna do `fim`: o ⋯ de 44 px e 4 de recuo à direita (o desenho do ícone já fica para dentro do alvo de 44).
  fimComTitulo: { alignItems: 'flex-start' },
  fim: { width: ALVO_TOQUE + espaco(0.5), paddingRight: espaco(0.5), alignItems: 'flex-end', justifyContent: 'center', flexShrink: 0 },
  // O cartão marcado: borda esquerda de 3 px, com o recuo da esquerda 2 px menor para o conteúdo não andar.
  valorPar: { flex: 1, alignItems: 'flex-start' },
});
