import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { type ReactNode, type Ref, useEffect, useRef } from 'react';
import {
  Platform, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle,
} from 'react-native';

import { deslocamentoParaVer, destinoDaRoda, destinoDaSeta, passouDoLimiar } from '../dominio/rolagemHorizontal';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE } from '../tema/tokens';
import { Esmaecido, LARGURA_ESMAECIDO, useEsmaecimento } from './FaixaDeChips';
import { useFundoDaArea } from './fundoDaArea';
import { sobre } from './sobre';
import { useMovimentoReduzido } from './useMovimentoReduzido';

/**
 * Quanto da borda a faixa cobre do lado cortado: na web, a seta (alvo de 44) com o esmaecido por baixo; no nativo, só o
 * esmaecido. É a folga ao rolar um item para a vista: o item "à vista" nunca fica debaixo da seta.
 */
export const FOLGA_DA_FAIXA = Platform.OS === 'web' ? ALVO_TOQUE : LARGURA_ESMAECIDO;

interface Props {
  children: ReactNode;
  /** Cor atrás da faixa (fundo da tela ou superfície do cartão), para o esmaecido e a seta casarem. */
  fundo?: string;
  /** ←/→ levam o foco ao item vizinho (atalhos de botões). As abas não usam: o Radix já anda entre elas pelas setas. */
  setasDoTeclado?: boolean;
  /** A caixa de fora (onde moram o esmaecido e as setas). */
  style?: StyleProp<ViewStyle>;
  estiloDaRolagem?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  ref?: Ref<ScrollView>;
  onLayout?: (e: LayoutChangeEvent) => void;
  onContentSizeChange?: (largura: number, altura: number) => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

/** O nó do DOM (react-native-web); `null` no nativo e no Jest. */
export function elementoDaWeb(no: unknown): HTMLElement | null {
  return typeof HTMLElement !== 'undefined' && no instanceof HTMLElement ? no : null;
}

/** O que o arrasto lê e escreve: o nó que rola na web (ou um falso, no teste). */
export interface AlvoDoArrasto { scrollLeft: number; readonly scrollWidth: number; readonly clientWidth: number }

/**
 * Arrastar com o mouse: o gesto só vira arrasto depois do limiar (`passouDoLimiar`) e só se a faixa tiver o que rolar;
 * abaixo disso é clique. `soltar` diz se houve arrasto: aí o clique que o navegador dispara ao soltar é engolido.
 */
export function arrastoDaFaixa(alvo: AlvoDoArrasto) {
  let gesto: { x: number; inicio: number; arrastou: boolean } | null = null;
  return {
    pressionar: (x: number) => { gesto = { x, inicio: alvo.scrollLeft, arrastou: false }; },
    /** `true` enquanto arrasta (a faixa acompanha o ponteiro). */
    mover: (x: number) => {
      if (!gesto) return false;
      const dx = x - gesto.x;
      if (!gesto.arrastou && (!passouDoLimiar(dx) || alvo.scrollWidth - alvo.clientWidth <= 1)) return false;
      gesto.arrastou = true;
      alvo.scrollLeft = Math.max(0, Math.min(gesto.inicio - dx, alvo.scrollWidth - alvo.clientWidth));
      return true;
    },
    soltar: () => {
      const arrastou = !!gesto?.arrastou;
      gesto = null;
      return arrastou;
    },
  };
}

/** O `scrollTo` do DOM: o `ScrollView` do react-native-web troca o do nó pelo dele ({ x, y }). */
function rolarNoDom(no: HTMLElement, left: number, suave: boolean) {
  const rolar: (opcoes: ScrollToOptions) => void = Element.prototype.scrollTo;
  rolar.call(no, { left, behavior: suave ? 'smooth' : 'auto' });
}

/**
 * Faixa horizontal rolável das abas e dos atalhos (pedido do Gustavo de 11/12): uma linha só, sem barra de rolagem à vista,
 * com o esmaecido na borda em que há mais conteúdo. Na web, onde o mouse não alcança uma rolagem horizontal escondida:
 * - segurar e arrastar rola (o dedo já rola sozinho, no toque); soltar depois de arrastar não dispara o clique do item;
 * - a roda (vertical ou horizontal) rola na horizontal com o ponteiro em cima, e devolve a rolagem à página na ponta;
 * - setas ‹ › nas pontas, só do lado que tem conteúdo escondido;
 * - o item que recebe o foco (Tab, setas, clique na aba) rola para ficar inteiro à vista, fora da seta;
 * - `setasDoTeclado`: ←/→ andam entre os itens.
 * O botão do mouse não dá foco nem seleciona no apertar (o `preventDefault` do mousedown): quem age é o clique, que só
 * vem se não houve arrasto. Por isso as `Abas` selecionam no clique. No nativo, o `ScrollView` arrasta e não há roda nem setas.
 */
export function FaixaRolavel({ children, fundo, setasDoTeclado = false, style, estiloDaRolagem, contentContainerStyle, ref, onLayout, onContentSizeChange, onScroll }: Props) {
  const daArea = useFundoDaArea();
  const cor = fundo ?? daArea;
  const reduzido = useMovimentoReduzido();
  const { direita, esquerda, medidas } = useEsmaecimento();
  const rolagem = useRef<ScrollView | null>(null);
  const web = Platform.OS === 'web';
  // A rolagem com margem negativa (a folga do anel de foco) passa da faixa: a seta e o esmaecido vão até a borda dela.
  const margens = StyleSheet.flatten(estiloDaRolagem);
  const recuo = margens?.marginHorizontal ?? margens?.margin ?? 0;
  const noDom = () => elementoDaWeb(rolagem.current?.getScrollableNode?.());

  useEffect(() => {
    const no = Platform.OS === 'web' ? elementoDaWeb(rolagem.current?.getScrollableNode?.()) : null;
    if (!no) return;
    const arrasto = arrastoDaFaixa(no);
    const engolirClique = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault(); };
    const mover = (e: PointerEvent) => { if (arrasto.mover(e.clientX)) no.style.cursor = 'grabbing'; };
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      no.style.cursor = '';
      if (!arrasto.soltar()) return;
      // O clique vem logo depois do soltar, na mesma tarefa; a escuta sai em seguida se ele não vier (soltou fora da faixa).
      no.addEventListener('click', engolirClique, { capture: true, once: true });
      setTimeout(() => no.removeEventListener('click', engolirClique, { capture: true }), 0);
    };
    const pressionar = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      arrasto.pressionar(e.clientX);
      window.addEventListener('pointermove', mover);
      window.addEventListener('pointerup', soltar);
      window.addEventListener('pointercancel', soltar);
    };
    // Sem foco nem seleção da aba no apertar (o Radix seleciona no mousedown se ninguém o impedir): só o clique age.
    const semApertar = (e: MouseEvent) => { if (e.button === 0) e.preventDefault(); };
    const roda = (e: WheelEvent) => {
      const destino = destinoDaRoda(no.scrollLeft, no.clientWidth, no.scrollWidth, e.deltaX, e.deltaY, e.deltaMode);
      if (destino === null) return;
      e.preventDefault();
      no.scrollLeft = destino;
    };
    const mostrarFocado = (e: FocusEvent) => {
      const alvo = elementoDaWeb(e.target);
      if (!alvo) return;
      const [item, caixa] = [alvo.getBoundingClientRect(), no.getBoundingClientRect()];
      const destino = deslocamentoParaVer({ x: item.left - caixa.left + no.scrollLeft, largura: item.width }, { x: no.scrollLeft, largura: no.clientWidth }, FOLGA_DA_FAIXA, no.scrollWidth);
      if (destino !== null) rolarNoDom(no, destino, !reduzido);
    };
    const teclar = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const itens = [...no.querySelectorAll<HTMLElement>('[role="button"], button')];
      const vizinho = itens[itens.indexOf(e.target as HTMLElement) + (e.key === 'ArrowRight' ? 1 : -1)];
      if (!vizinho || !itens.includes(e.target as HTMLElement)) return;
      e.preventDefault();
      vizinho.focus();
    };
    no.addEventListener('pointerdown', pressionar);
    no.addEventListener('mousedown', semApertar, { capture: true });
    no.addEventListener('wheel', roda, { passive: false });
    no.addEventListener('focusin', mostrarFocado);
    if (setasDoTeclado) no.addEventListener('keydown', teclar);
    return () => {
      soltar();
      no.removeEventListener('pointerdown', pressionar);
      no.removeEventListener('mousedown', semApertar, { capture: true });
      no.removeEventListener('wheel', roda);
      no.removeEventListener('focusin', mostrarFocado);
      no.removeEventListener('keydown', teclar);
    };
  }, [setasDoTeclado, reduzido]);

  const juntarRef = (no: ScrollView | null) => {
    rolagem.current = no;
    if (typeof ref === 'function') ref(no);
    else if (ref) ref.current = no;
  };
  const seta = (lado: 'esquerda' | 'direita') => {
    const no = noDom();
    if (no) rolarNoDom(no, destinoDaSeta(lado, no.scrollLeft, no.clientWidth, no.scrollWidth), !reduzido);
  };
  return (
    <View testID="faixa-rolavel" style={[estilos.area, style]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} ref={juntarRef} style={estiloDaRolagem} contentContainerStyle={contentContainerStyle}
        scrollEventThrottle={medidas.scrollEventThrottle}
        onLayout={(e) => { medidas.onLayout(e); onLayout?.(e); }}
        onContentSizeChange={(w, h) => { medidas.onContentSizeChange(w); onContentSizeChange?.(w, h); }}
        onScroll={(e) => { medidas.onScroll(e); onScroll?.(e); }}>
        {children}
      </ScrollView>
      {web ? (
        <>
          {esquerda ? <Seta lado="esquerda" recuo={recuo} cor={cor} aoTocar={() => seta('esquerda')} /> : null}
          {direita ? <Seta lado="direita" recuo={recuo} cor={cor} aoTocar={() => seta('direita')} /> : null}
        </>
      ) : (
        <>
          {direita ? <Esmaecido cor={cor} lado="direita" recuo={recuo} /> : null}
          {esquerda ? <Esmaecido cor={cor} lado="esquerda" recuo={recuo} /> : null}
        </>
      )}
    </View>
  );
}

/** Opacidades do fundo da ponta para dentro: a seta fica sobre a parte cheia, o resto esmaece. */
const DEGRADE = [1, 1, 1, 0.75, 0.5, 0.25];

/**
 * A seta de uma ponta, sobre o esmaecido. Só para o mouse: fora do Tab e da leitura (como uma barra de rolagem), porque o
 * teclado já anda pelos itens e o leitor de tela lê todos.
 */
function Seta({ lado, recuo, cor, aoTocar }: { lado: 'esquerda' | 'direita'; recuo: ViewStyle['left']; cor: string; aoTocar: () => void }) {
  const { cores } = useTema();
  const Icone = lado === 'esquerda' ? ChevronLeft : ChevronRight;
  const faixas = lado === 'esquerda' ? DEGRADE : [...DEGRADE].reverse();
  return (
    <View testID={`seta-${lado}`} aria-hidden style={[estilos.ponta, lado === 'esquerda' ? { left: recuo } : { right: recuo }]}>
      <View pointerEvents="none" style={estilos.degrade}>
        {faixas.map((opacidade, i) => <View key={i} style={[estilos.faixa, { backgroundColor: cor, opacity: opacidade }]} />)}
      </View>
      <Pressable focusable={false} tabIndex={-1} onPress={aoTocar}
        style={[estilos.botaoDaSeta, lado === 'esquerda' ? estilos.botaoAEsquerda : estilos.botaoADireita]}>
        {(e) => (
          <View style={[estilos.circulo, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
            <Icone size={18} color={sobre(e) ? cores.texto : cores.textoSuave} strokeWidth={2} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  area: { position: 'relative', maxWidth: '100%' },
  ponta: { position: 'absolute', top: 0, bottom: 0, width: ALVO_TOQUE },
  degrade: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  faixa: { flex: 1 },
  botaoDaSeta: { flex: 1, justifyContent: 'center' },
  botaoAEsquerda: { alignItems: 'flex-start' },
  botaoADireita: { alignItems: 'flex-end' },
  circulo: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
