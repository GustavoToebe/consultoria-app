import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { CircleAlert, TriangleAlert } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Platform, ScrollView, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { deslocamentoParaVer, type Faixa } from '../dominio/rolagemHorizontal';
import { inteiroComMilhar } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../tema/tokens';
import { elementoDaWeb, FaixaRolavel, FOLGA_DA_FAIXA } from './FaixaRolavel';
import { useFundoDaArea } from './fundoDaArea';
import { Selo } from './Selo';
import { Texto } from './Texto';
import { useMovimentoReduzido } from './useMovimentoReduzido';

interface Props<T extends string> {
  /** `contagem` aparece num círculo ao lado do rótulo ("Para revisar 3"). */
  abas: {
    valor: T; rotulo: string; contagem?: number;
    /** Código curto num selo neutro ao lado do rótulo ("3× WS"). */
    detalhe?: string;
    /** Aba com erro ou aviso da validação: ícone na cor, e o nome acessível diz qual. */
    problema?: 'perigo' | 'atencao';
    corIndicador?: string;
    /** Aba sem conteúdo (lista vazia): o rótulo em texto secundário (≥ 4,5:1), mas a aba continua clicável e abre o vazio. */
    apagada?: boolean;
  }[];
  ativa: T;
  aoMudar: (valor: T) => void;
  /** Cor atrás das abas (fundo da tela ou superfície do cartão), para o esmaecido das bordas casar. */
  fundo?: string;
  /**
   * `automatica` (padrão): focar uma aba a seleciona (seta do teclado). `manual`: a seta só move o foco e Enter ou Espaço
   * seleciona; use quando trocar de aba tem consequência (pergunta "Sair sem salvar?", que devolve o foco à aba clicada
   * e, no modo automático, pediria a troca de novo).
   */
  ativacao?: 'automatica' | 'manual';
  /**
   * À direita da faixa, fora da rolagem e da lista de abas (o "+ Nova série"): sempre inteiro à vista, por mais abas que
   * haja; só as abas rolam.
   */
  depois?: ReactNode;
  /**
   * O painel da aba ativa (`role="tabpanel"`, padrão Tabs da APG): mora dentro das abas, e o primitivo liga a aba ao painel
   * (`aria-controls` na aba, `aria-labelledby` no painel). Sem ele, o conteúdo vem depois, fora das abas, como antes.
   */
  children?: ReactNode;
  /** Vão entre a faixa das abas e o painel e entre os filhos do painel (padrão 12; numa `Tela`, o vão dela, 24). */
  vao?: number;
  /** O mouse ou o foco chegou a uma aba (sem selecioná-la): quem usa pode adiantar o que ela vai mostrar. */
  aoApontar?: (valor: T) => void;
}

const WEB = Platform.OS === 'web';

const TEXTO_DO_PROBLEMA = { perigo: 'com problema a corrigir', atencao: 'com aviso' } as const;

/**
 * Abas de texto: a ativa na cor de ação, com o indicador embaixo também nela (visual-ponytail, 17/11; ≥ 3:1); as
 * outras em texto secundário. Se não couberem, rolam na `FaixaRolavel` (11/12): esmaecido e seta do lado em que há mais
 * abas, e na web arrastar, roda e setas ‹ ›. A aba ativa é rolada para a vista, inteira e fora da seta (C5): ao abrir por
 * link uma aba do fim (`?aba=`), ao voltar, ou ao tocar numa aba meio escondida. Na web a aba seleciona no CLIQUE (a faixa
 * impede o mousedown, para arrastar sem trocar de aba). Alvo de 44 px.
 */
export function Abas<T extends string>({ abas, ativa, aoMudar, fundo, depois, ativacao = 'automatica', children, vao = espaco(1.5), aoApontar }: Props<T>) {
  const { cores } = useTema();
  const daArea = useFundoDaArea();
  const cor = fundo ?? daArea;
  const reduzido = useMovimentoReduzido();
  const rolagem = useRef<ScrollView>(null);
  // Medidas lidas na rolagem e no layout, sem estado: rolar não redesenha as abas.
  const caixas = useRef<Partial<Record<string, Faixa>>>({});
  const vista = useRef({ x: 0, largura: 0, total: 0 });
  const mostrar = (valor: string, animado: boolean) => {
    const caixa = caixas.current[valor];
    const { x, largura, total } = vista.current;
    if (!caixa || !largura) return;
    const destino = deslocamentoParaVer(caixa, { x, largura }, FOLGA_DA_FAIXA, total);
    if (destino !== null) rolagem.current?.scrollTo({ x: destino, animated: animado && !reduzido });
  };
  // Web: o clique dá o foco à aba (a faixa barrou o do mousedown). No modo automático o foco já seleciona (`onFocus` do
  // Radix); no manual, ou na aba que já tinha o foco (não há novo `onFocus`), seleciona aqui.
  const selecionarNoClique = (e: GestureResponderEvent, valor: T) => {
    const el = elementoDaWeb(e.currentTarget);
    if (!el) return;
    const jaTinhaOFoco = document.activeElement === el;
    el.focus({ preventScroll: true });
    if ((ativacao === 'manual' || jaTinhaOFoco) && valor !== ativa) aoMudar(valor);
  };
  // O sublinhado da aba ativa desliza até a nova (texto D2, 15/12): um traço só, posto pela posição medida de cada aba; com
  // movimento reduzido, pula. Até a primeira medida, a aba ativa desenha o próprio sublinhado (nada some na abertura).
  const posicoes = useRef<Partial<Record<string, { x: number; largura: number }>>>({});
  const [indicadorPronto, setIndicadorPronto] = useState(false);
  const xDoIndicador = useSharedValue(0);
  const larguraDoIndicador = useSharedValue(0);
  // A aba que fica ativa muda de largura (o rótulo passa a semi), e a medida nova só chega depois de o deslize começar
  // (na web, o `onLayout` vem do ResizeObserver). Medida que chega durante o deslize o retoma até o lugar novo, em vez de
  // pular para lá e cortar o movimento.
  const deslizandoAte = useRef(0);
  const colocarIndicador = (valor: string, animado: boolean) => {
    const p = posicoes.current[valor];
    if (!p) return;
    const desliza = animado && indicadorPronto && !reduzido;
    if (desliza) deslizandoAte.current = Date.now() + DURACAO_DO_INDICADOR;
    xDoIndicador.set(desliza ? withTiming(p.x, { duration: DURACAO_DO_INDICADOR }) : p.x);
    larguraDoIndicador.set(desliza ? withTiming(p.largura, { duration: DURACAO_DO_INDICADOR }) : p.largura);
    if (!indicadorPronto) setIndicadorPronto(true);
  };
  const estiloDoIndicador = useAnimatedStyle(() => ({ width: larguraDoIndicador.get(), transform: [{ translateX: xDoIndicador.get() }] }));
  const colocarAtual = useRef(colocarIndicador);
  useEffect(() => { colocarAtual.current = colocarIndicador; });
  useEffect(() => { colocarAtual.current(ativa, true); }, [ativa]);
  const mostrarAtual = useRef(mostrar);
  useEffect(() => { mostrarAtual.current = mostrar; });
  // Trocou a aba (toque, voltar do navegador, link): a nova vem para a vista. Na montagem as medidas ainda não chegaram.
  useEffect(() => { mostrarAtual.current(ativa, true); }, [ativa]);
  const medidasDaRolagem = {
    ref: rolagem,
    onLayout: (e: LayoutChangeEvent) => {
      vista.current.largura = e.nativeEvent.layout.width;
      mostrar(ativa, false);
    },
    onContentSizeChange: (w: number) => {
      vista.current.total = w;
      // Os rótulos medem depois da rolagem: sem isto, a aba ativa no fim da faixa não entra na vista na abertura.
      mostrar(ativa, false);
    },
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      vista.current.x = e.nativeEvent.contentOffset.x;
    },
  };
  return (
    <Tabs value={ativa} onValueChange={(v) => aoMudar(v as T)} activationMode={ativacao === 'manual' ? 'manual' : 'automatic'} style={{ gap: vao }}>
      <View style={[estilos.borda, { borderColor: cores.divisor }, depois ? estilos.comDepois : null]}>
      <FaixaRolavel fundo={cor} style={depois ? estilos.areaQueCede : null} estiloDaRolagem={estilos.rolagem} contentContainerStyle={estilos.conteudoRolagem} {...medidasDaRolagem}>
        <TabsList style={estilos.linha}>
          {abas.map((a) => {
            const sel = a.valor === ativa;
            const rotulo = [a.contagem === undefined ? a.rotulo : `${a.rotulo} (${inteiroComMilhar(a.contagem)})`, a.detalhe, a.problema ? TEXTO_DO_PROBLEMA[a.problema] : null].filter(Boolean).join(', ');
            const corDoProblema = a.problema ? cores[a.problema] : null;
            const IconeDoProblema = a.problema === 'perigo' ? CircleAlert : TriangleAlert;
            // O primitivo aponta toda aba (`aria-controls`) para o painel dela, mas só o da ativa existe, e só quando quem
            // usa passa o painel: as outras ficariam apontando para nada (o Slot do Radix deixa a prop da aba valer).
            const semPainel = children === undefined || !sel ? ({ 'aria-controls': undefined } as object) : {};
            return (
              <TabsTrigger value={a.valor}
                key={a.valor}
                accessibilityRole="tab"
                accessibilityLabel={rotulo}
                accessibilityState={{ selected: sel }}
                {...semPainel}
                {...(WEB ? { onPress: (e: GestureResponderEvent) => selecionarNoClique(e, a.valor) } : null)}
                {...(aoApontar ? { onHoverIn: () => aoApontar(a.valor), onFocus: () => aoApontar(a.valor) } : null)}
                onLayout={(e: LayoutChangeEvent) => {
                  // `x` vem da lista das abas, que fica depois da folga do anel no conteúdo da rolagem.
                  caixas.current[a.valor] = { x: e.nativeEvent.layout.x + FOLGA_DO_ANEL, largura: e.nativeEvent.layout.width };
                  posicoes.current[a.valor] = { x: e.nativeEvent.layout.x, largura: e.nativeEvent.layout.width };
                  if (sel) { mostrar(a.valor, false); colocarIndicador(a.valor, Date.now() < deslizandoAte.current); }
                }}
                style={[estilos.aba, { borderColor: sel && !indicadorPronto ? cores.acao : 'transparent' }]}>
                <View style={estilos.conteudo}>
                  {corDoProblema ? <IconeDoProblema size={16} color={corDoProblema} strokeWidth={2.5} /> : null}
                  {a.corIndicador ? <View style={[estilos.ponto, { backgroundColor: a.corIndicador }]} /> : null}
                  <Texto style={[estilos.texto, { color: sel ? cores.acao : a.apagada ? cores.textoSuave : cores.texto, fontFamily: sel ? fontes.semi : fontes.medio }]}>{a.rotulo}</Texto>
                  {a.detalhe ? <Selo texto={a.detalhe} tipo="neutro" /> : null}
                  {a.contagem === undefined ? null : (
                    <View style={[estilos.contagem, { backgroundColor: sel ? cores.acaoSuave : cores.superficie2 }]}>
                      <Texto numerico style={[estilos.textoContagem, { color: sel ? cores.acao : cores.textoSuave }]}>{inteiroComMilhar(a.contagem)}</Texto>
                    </View>
                  )}
                </View>
              </TabsTrigger>
            );
          })}
          {indicadorPronto ? <Animated.View testID="indicador-das-abas" pointerEvents="none" style={[estilos.indicador, { backgroundColor: cores.acao }, estiloDoIndicador]} /> : null}
        </TabsList>
      </FaixaRolavel>
      {depois ? <View style={estilos.depois}>{depois}</View> : null}
      </View>
      {children === undefined ? null : <TabsContent value={ativa} style={{ gap: vao }}>{children}</TabsContent>}
    </Tabs>
  );
}

/** Largura do anel (2 px) mais o afastamento (2 px) do `:focus-visible` do `global.css`. */
const FOLGA_DO_ANEL = 4;
/** O gatilho (web) fica 1 px mais alto que a lista (altura de 100% menos 1 px contra o `minHeight` da aba; sem escrever a classe aqui, senão o Tailwind a gera e o Uniwind avisa "Invalid calc" no nativo): sem este pixel a borda de baixo do anel perde 1 px. */
const PIXEL_DO_GATILHO = 1;
/** Altura do indicador da aba ativa (o sublinhado na `marcaPeca`). */
const INDICADOR = 2;
/** Quanto o sublinhado leva para deslizar até a aba nova. */
const DURACAO_DO_INDICADOR = 200;

const estilos = StyleSheet.create({
  borda: { borderBottomWidth: 1 },
  comDepois: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  areaQueCede: { flex: 1, minWidth: 0 },
  depois: { flexShrink: 0 },
  linha: { flexDirection: 'row', position: 'relative' },
  // No lugar do sublinhado da aba (a aba desce 1 px sobre a borda da faixa, `marginBottom: -1`).
  indicador: { position: 'absolute', left: 0, bottom: -1, height: INDICADOR },
  // A rolagem corta tudo que passa da sua caixa, e o anel de foco (2 px + 2 px de folga, global.css) passa da aba:
  // a folga dentro do conteúdo é devolvida com margem negativa, então o layout não muda.
  rolagem: { marginHorizontal: -FOLGA_DO_ANEL, marginTop: -FOLGA_DO_ANEL, marginBottom: -(FOLGA_DO_ANEL + PIXEL_DO_GATILHO) },
  conteudoRolagem: { flexDirection: 'row', paddingHorizontal: FOLGA_DO_ANEL, paddingTop: FOLGA_DO_ANEL, paddingBottom: FOLGA_DO_ANEL + PIXEL_DO_GATILHO },
  aba: {
    // 44 px de alvo mais o sublinhado, que entra na própria altura.
    minHeight: ALVO_TOQUE + INDICADOR,
    paddingHorizontal: espaco(1.5),
    justifyContent: 'center',
    // O gatilho do RNR traz borda nos quatro lados, cantos e fundo na aba ativa; aqui a aba ativa é só o sublinhado.
    borderWidth: 0,
    borderBottomWidth: INDICADOR,
    borderRadius: 0,
    backgroundColor: 'transparent',
    marginBottom: -1,
  },
  conteudo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  texto: { fontSize: 15 },
  ponto: { width: espaco(1), height: espaco(1), borderRadius: espaco(0.5), marginRight: espaco(0.25) },
  contagem: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  textoContagem: { fontFamily: fontes.semi, fontSize: 12, lineHeight: 16 },
});
