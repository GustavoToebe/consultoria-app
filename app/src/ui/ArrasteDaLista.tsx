import { GripVertical } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { type ComposedGesture, Gesture, GestureDetector, type PanGesture, PointerType } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { abrirLugar, alvoSobOPonteiro, destinoDoArraste, linhaGuia, type CaixaDoItem, type LugarAberto } from '../dominio/reordenar';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../tema/tokens';
import { abrirCamada, abrirLugarNaWeb, anunciar, caixaNaWeb, DURACAO_DO_LUGAR, ouvirEsc, rolagemAutomatica, type CamadaDoArraste } from './arrasteNaWeb';
import { useAviso } from './Aviso';
import { LARGURA_DA_ALCA } from './medidasDaAlca';
import { useMovimentoReduzido } from './useMovimentoReduzido';

const WEB = Platform.OS === 'web';
type Ponto = { x: number; y: number };

/** O que um item arrastável e a alça dele precisam saber do arraste (a mesma para todos os itens da lista ou do quadro). */
export interface ArrasteDoItem<K> {
  /** Falso: sem gesto (lista com um item, quadro empilhado); a alça some. */
  ativo: boolean;
  /** Item em arraste (nulo fora do arraste). */
  de: K | null;
  /** Caixa do item arrastado no começo, na janela (o Kanban usa a altura no espaço de entrada). */
  origem: CaixaDoItem | null;
  /** Linha guia na janela (só o desenho do aparelho a usa; na web ela vai na camada). */
  guia: CaixaDoItem | null;
  dx: SharedValue<number>;
  dy: SharedValue<number>;
  medir: (chave: K) => (no: View | null) => void;
  gesto: (chave: K) => PanGesture;
  /** O gesto do chip inteiro (não só da alça): com o dedo na web, só depois de segurar, para a faixa continuar rolando. */
  gestoDoCorpo: (chave: K) => PanGesture | ComposedGesture;
  /** Há um arraste agora (lido na hora, sem esperar o desenho). */
  arrastando: () => boolean;
  /** Acabou de soltar: o clique que o navegador manda logo depois não deve abrir o item. */
  arrastouHaPouco: () => boolean;
  /** Só nas listas (22/12): a alça pega o foco e reordena pelo teclado. */
  teclado?: TecladoDaAlca<K>;
  /** Só nas listas, no aparelho: o lugar que os vizinhos abriram. */
  aberto?: LugarAberto | null;
}

export interface TecladoDaAlca<K> {
  /** "posição 2 de 5". */
  posicao: (chave: K) => string;
  aoTeclar: (chave: K, tecla: string) => boolean;
  aoSair: () => void;
}

/** O arraste inteiro: `para` é o destino de agora (índice na lista, coluna no Kanban, bloco no Início). */
export interface Arraste<K, D> extends ArrasteDoItem<K> {
  para: D | null;
  /** Registra um alvo (as colunas do Kanban; nas listas, o próprio item: `comItensComoAlvos`). */
  alvo: (destino: D) => (no: View | null) => void;
  /** Os passos do teclado, sem ponteiro: pegar o item, apontar o destino, soltar nele ou desistir. */
  comando: { pegar: (de: K, para: D) => void; mirar: (para: D) => void; soltar: () => boolean; cancelar: () => void };
}

/** O que `useArrasteDaLista` devolve: passe a mesma para cada `ItemArrastavel` e `AlcaDeArraste` da lista. */
export interface ArrasteDaLista extends Arraste<number, number> {
  /** "Mover para…" do ⋯: o mesmo soltar do arraste, com o aviso e o Desfazer. */
  moverPara: (de: number, para: number) => void;
}

/** Os lugares fora da lista onde um item dela também pode cair (outra sessão, outra refeição). */
export interface ForaDaLista {
  /** Os nós registrados por `DestinoDeArraste`. */
  nos: ReadonlyMap<string, View>;
  /** Na ordem do teclado: depois da última posição vem o primeiro daqui. */
  destinos: readonly { chave: string; nome: string }[];
  /** "outra sessão": o que o leitor de tela ouve ao pegar o item. */
  grupo: string;
  /** Aplica a MESMA função do "Mover para…" do ⋯, que avisa e oferece o Desfazer. */
  aoSoltar: (de: number, chave: string) => void;
}

/** O registro dos destinos de fora: passe a quem os desenha (`DestinoDeArraste`) e o `nos` à lista (`ForaDaLista`). */
export function useDestinosDeArraste() {
  const [registro] = useState(() => {
    const nos = new Map<string, View>();
    return { nos, registrar: (chave: string) => (no: View | null) => { if (no) nos.set(chave, no); else nos.delete(chave); } };
  });
  return registro;
}
export type DestinosDeArraste = ReturnType<typeof useDestinosDeArraste>;

/** A caixa de um destino de fora da lista: é sobre ela que o item é solto. */
export function DestinoDeArraste({ destinos, chave, style, children }: { destinos: DestinosDeArraste; chave: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return <View ref={destinos.registrar(chave)} collapsable={false} style={style}>{children}</View>;
}

/**
 * O núcleo único do arrastar (plano `docs/planos/arrastar-com-copia-translucida.md`, D1 a D5), sem biblioteca nova: um
 * `Gesture.Pan` por item. As listas (`useArrasteDaLista`), o Kanban de Interessados e o Início em edição usam este.
 *
 * - Começa (D3): na web, com o mouse, depois de 4 px (clicar continua sendo clique); no aparelho, toque longo de 250 ms.
 * - Nas listas (22/12, `lista`): o item sobe opaco, os vizinhos abrem o lugar e o tracejado na cor de ação marca onde ele cai.
 * - Durante: uma cópia translúcida do item segue o ponteiro (também com o movimento reduzido, D2), sem escala e presa ao
 *   ponto onde foi pega (26/11: sai exatamente sobre a linha e anda o mesmo que o ponteiro), a origem vira um
 *   espaço tracejado do mesmo tamanho e `para` acompanha o destino (`destino` recebe a caixa de cada alvo). Na web a
 *   cópia, o tracejado e a linha guia vão numa camada no `body` (`ui/arrasteNaWeb`), a área que rola anda sozinha perto
 *   da borda e as medidas são refeitas a cada movimento e a cada rolagem; no aparelho o próprio item anda.
 * - Esc cancela (web): a cópia volta e nada muda. Ao soltar, `aoSoltar(de, para)` diz se aplicou; aplicado com
 *   `encaixar`, a cópia encaixa no lugar novo; sem `encaixar` (o Kanban, que só muda depois da resposta) ela some. Com o
 *   movimento reduzido ela só some, sem encaixe nem volta.
 */
export function useArraste<K, D>({ ativo, destino, guia, aoSoltar, encaixar = true, lista, deFora }: {
  ativo: boolean;
  destino: (de: K, ponto: Ponto, alvos: ReadonlyMap<D, CaixaDoItem>) => D | null;
  guia?: (de: K, para: D, alvos: ReadonlyMap<D, CaixaDoItem>) => CaixaDoItem | null;
  /** Devolve se o soltar mudou algo (falso: a cópia volta para a origem). */
  aoSoltar: (de: K, para: D) => boolean;
  encaixar?: boolean;
  /**
   * As listas (22/12): os vizinhos abrem o lugar em vez de só a linha guia, que fica para quando não dá (o membro de um grupo
   * solto fora dele; no aparelho, chips em várias linhas).
   */
  lista?: {
    naWeb: (itens: ReadonlyMap<K, View>, de: K, reduzido: boolean) => { caixas: () => ReadonlyMap<D, CaixaDoItem>; abrir: (para: D | null) => boolean; fechar: () => void } | null;
    noAparelho: (de: K, para: D, alvos: ReadonlyMap<D, CaixaDoItem>) => LugarAberto | null;
  };
  /** Alvos fora da lista arrastada: o tracejado vai até eles e a cópia não volta ao soltar ali. */
  deFora?: () => ReadonlyMap<D, View>;
}): Arraste<K, D> {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const itens = useRef(new Map<K, View>());
  const alvos = useRef(new Map<D, View>());
  const medidas = useRef(new Map<D, CaixaDoItem>());
  const [estado, setEstado] = useState<{ de: K; para: D | null; guia: CaixaDoItem | null; origem: CaixaDoItem | null; aberto: LugarAberto | null } | null>(null);
  const sessao = useRef<{
    de: K; para: D | null; ponto: Ponto; porTeclado: boolean; camada: CamadaDoArraste | null;
    lugar: ReturnType<NonNullable<typeof lista>['naWeb']>; rolar?: (x: number, y: number) => void; parar: (() => void)[];
  } | null>(null);
  // Onde o botão desceu (`onBegin`). Na web o `translationX/Y` do gesto conta a partir da ativação (depois dos 4 px), não
  // do toque: a cópia ficava para trás do ponteiro (26/11, "a sombra sai deslocada"). O deslocamento é medido daqui.
  const pega = useRef<Ponto | null>(null);
  const fimEm = useRef(0);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  // Saiu da tela no meio do arraste (troca de rota): nada da camada pode ficar no `body`.
  useEffect(() => () => {
    const s = sessao.current;
    sessao.current = null;
    s?.camada?.terminar('sumir', true);
    s?.lugar?.fechar();
    s?.parar.forEach((f) => f());
  }, []);

  // Na web, a caixa de agora de cada alvo; no aparelho, as medidas do começo (lá a página não rola durante o gesto).
  const caixasDosAlvos = (): ReadonlyMap<D, CaixaDoItem> => {
    if (!WEB) return medidas.current;
    const m = new Map<D, CaixaDoItem>();
    const medirNo = (no: View, d: D) => {
      const c = caixaNaWeb(no);
      if (c) m.set(d, c);
    };
    alvos.current.forEach(medirNo);
    deFora?.().forEach(medirNo);
    return m;
  };
  const noDeFora = (para: D | null) => (para === null ? undefined : deFora?.().get(para));
  const apontar = (para: D | null, m: ReadonlyMap<D, CaixaDoItem>) => {
    const s = sessao.current;
    if (!s) return;
    s.para = para;
    const abriu = s.lugar?.abrir(para) ?? false;
    const aberto = WEB || para === null ? null : lista?.noAparelho(s.de, para, m) ?? null;
    const linha = para === null || !guia || abriu || aberto ? null : guia(s.de, para, m);
    s.camada?.guia(linha);
    s.camada?.sobre(noDeFora(para) ?? null);
    // O tracejado acompanha o lugar que se abriu agora.
    if (s.lugar) s.camada?.mover(dx.get(), dy.get());
    setEstado((e) => (!e || e.para === para ? e : { ...e, para, guia: linha, aberto }));
  };
  // Com o lugar aberto, os itens da lista são medidos na ordem de antes; os de fora, onde estão agora.
  const caixasDeAgora = (): ReadonlyMap<D, CaixaDoItem> => {
    const lugar = sessao.current?.lugar;
    if (!lugar) return caixasDosAlvos();
    return deFora ? new Map([...caixasDosAlvos(), ...lugar.caixas()]) : lugar.caixas();
  };
  const calcular = () => {
    const s = sessao.current;
    if (!s) return null;
    const m = caixasDeAgora();
    const para = destino(s.de, s.ponto, m);
    apontar(para, m);
    return para;
  };
  const terminar = (fim: 'voar' | 'sumir') => {
    const s = sessao.current;
    if (!s) return;
    sessao.current = null;
    s.lugar?.fechar();
    s.camada?.terminar(fim, reduzido);
    s.parar.forEach((f) => f());
    fimEm.current = Date.now();
    setEstado(null);
  };
  const comecar = (de: K, ponto: Ponto, porTeclado = false) => {
    const no = itens.current.get(de);
    dx.set(0);
    dy.set(0);
    if (WEB) {
      const s: NonNullable<typeof sessao.current> = {
        de, para: null, ponto, porTeclado, lugar: lista?.naWeb(itens.current, de, reduzido) ?? null,
        camada: abrirCamada(no, cores, { lista: !!lista, teclado: porTeclado }), parar: [],
      };
      sessao.current = s;
      // A cada rolagem (a automática ou a roda do mouse) o ponteiro fica parado: redesenha o tracejado e recalcula.
      const fora = deFora?.();
      const rolagem = rolagemAutomatica(no, () => { s.camada?.mover(dx.get(), dy.get()); if (!porTeclado) calcular(); }, !!lista,
        // Sobre um destino pequeno (a aba, o item da lista) a página não anda: ele sairia de baixo do ponteiro.
        fora?.size ? { no: fora.values().next().value, sobre: () => (caixaNaWeb(noDeFora(s.para))?.h ?? Infinity) < 96 } : undefined);
      const esc = ouvirEsc(() => { terminar('voar'); if (porTeclado) anunciar('Cancelado. A ordem não mudou.'); });
      if (rolagem) {
        s.rolar = rolagem.ponteiro;
        s.parar.push(rolagem.parar);
      }
      if (esc) s.parar.push(esc);
      setEstado({ de, para: null, guia: null, origem: caixaNaWeb(no) ?? null, aberto: null });
      return;
    }
    // shortcut: no aparelho não há rolagem automática nem Esc, as medidas são só as do começo e o próprio item anda no
    // lugar (o `zIndex` só vale entre irmãos: num tablet, a coluna seguinte do Kanban pode cobri-lo). Trocar por um portal
    // e a referência da rolagem se o arraste por toque for conferido no aparelho e pedir.
    sessao.current = { de, para: null, ponto, porTeclado, camada: null, lugar: null, parar: [] };
    const novas = new Map<D, CaixaDoItem>();
    medidas.current = novas;
    const medirNoAparelho = (n: View, d: D) => n.measureInWindow((x, y, w, h) => { novas.set(d, { x, y, w, h }); });
    alvos.current.forEach(medirNoAparelho);
    deFora?.().forEach(medirNoAparelho);
    setEstado({ de, para: null, guia: null, origem: null, aberto: null });
    no?.measureInWindow((x, y, w, h) => setEstado((e) => (e && e.de === de ? { ...e, origem: { x, y, w, h } } : e)));
  };

  const gestoQueComeca = (chave: K, segurando: number) => {
    const base = Gesture.Pan().runOnJS(true).enabled(ativo);
    // Na web, passar o dedo exatos 15 px (a folga da biblioteca) já ativava sem segurar e prendia a rolagem: 16 nunca chega, porque
    // acima de 15 o gesto desiste.
    const aoSegurar = () => { const g = base.activateAfterLongPress(segurando); return WEB ? g.minDistance(16) : g; };
    return (segurando ? aoSegurar() : base.minDistance(4))
      .onBegin((e) => { pega.current = { x: e.absoluteX, y: e.absoluteY }; })
      .onStart((e) => comecar(chave, { x: e.absoluteX, y: e.absoluteY }))
      .onUpdate((e) => {
        const s = sessao.current;
        if (!s || s.de !== chave) return;
        const p = pega.current;
        const x = p ? e.absoluteX - p.x : e.translationX;
        const y = p ? e.absoluteY - p.y : e.translationY;
        dx.set(x);
        dy.set(y);
        s.ponto = { x: e.absoluteX, y: e.absoluteY };
        s.camada?.mover(x, y);
        s.rolar?.(e.absoluteX, e.absoluteY);
        calcular();
      })
      .onEnd((e) => {
        const s = sessao.current;
        if (!s || s.de !== chave) return;
        s.ponto = { x: e.absoluteX, y: e.absoluteY };
        const para = calcular();
        const saiu = noDeFora(para) !== undefined;
        const aplicou = para !== null && aoSoltar(chave, para);
        terminar(aplicou && (!encaixar || saiu) ? 'sumir' : 'voar');
      })
      .onFinalize(() => { if (sessao.current?.de === chave && !sessao.current.porTeclado) terminar('voar'); });
  };
  const gesto = (chave: K) => gestoQueComeca(chave, WEB ? 0 : 250);
  // Na web o mesmo chip serve ao mouse (4 px) e ao dedo (segurar 300 ms): um gesto para cada, e o do outro ponteiro desiste.
  const soPara = (g: PanGesture, toque: boolean) => g.onTouchesDown((e, gestor) => { if ((e.pointerType === PointerType.TOUCH) !== toque) gestor.fail(); });
  const gestoDoCorpo = (chave: K) => (WEB
    ? Gesture.Race(soPara(gestoQueComeca(chave, 0), false), soPara(gestoQueComeca(chave, 300), true))
    : gesto(chave));
  const registrar = <C,>(mapa: Map<C, View>, chave: C, no: View | null) => {
    if (no) mapa.set(chave, no);
    else mapa.delete(chave);
  };
  return {
    ativo, de: estado?.de ?? null, para: estado?.para ?? null, origem: estado?.origem ?? null, guia: estado?.guia ?? null, aberto: estado?.aberto ?? null,
    dx, dy, gesto, gestoDoCorpo,
    arrastando: () => sessao.current !== null,
    medir: (chave) => (no) => registrar(itens.current, chave, no),
    alvo: (d) => (no) => registrar(alvos.current, d, no),
    arrastouHaPouco: () => Date.now() - fimEm.current < 400,
    comando: {
      pegar: (de, para) => { if (!sessao.current) { comecar(de, { x: 0, y: 0 }, true); apontar(para, caixasDeAgora()); } },
      mirar: (para) => {
        apontar(para, caixasDeAgora());
        const no = noDeFora(para) ?? (sessao.current ? itens.current.get(sessao.current.de) : null);
        if (caixaNaWeb(no)) (no as unknown as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'nearest' });
      },
      soltar: () => {
        const s = sessao.current;
        if (!s?.porTeclado || s.para === null) return false;
        const alca = document.activeElement;
        const { de, para } = s;
        const destinoDeFora = noDeFora(para) as unknown as HTMLElement | undefined;
        const aplicou = aoSoltar(de, para);
        terminar('sumir');
        // O item mudou de lugar no DOM e o foco cairia no corpo da página: volta à alça dele. Nas listas com a posição como
        // chave o nó fica e o conteúdo troca: aí é a alça da posição nova.
        if (aplicou) requestAnimationFrame(() => {
          // Saiu da lista: o foco vai para o destino (a aba da sessão, o item da refeição).
          if (destinoDeFora) {
            destinoDeFora.querySelector<HTMLElement>(':is([role="tab"], [role="button"], button):not([data-testid="alca-de-arraste"])')?.focus();
            return;
          }
          const ficou = itens.current.get(de) as unknown as HTMLElement | undefined;
          const nova = itens.current.get(para as unknown as K) as unknown as HTMLElement | undefined;
          const alvoDoFoco = alca && !ficou?.contains(alca) && alca.isConnected ? alca : nova?.querySelector('[data-testid="alca-de-arraste"]');
          (alvoDoFoco as HTMLElement | null | undefined)?.focus();
        });
        return aplicou;
      },
      cancelar: () => { if (sessao.current?.porTeclado) terminar('sumir'); },
    },
  };
}

/** Quando os próprios itens são os alvos (listas, Início): medir um item registra o nó também como alvo, com a mesma chave. */
export function comItensComoAlvos<K>(a: Arraste<K, K>): Arraste<K, K> {
  return { ...a, medir: (chave) => (no) => { a.medir(chave)(no); a.alvo(chave)(no); } };
}

/**
 * Arrastar para reordenar uma lista (plano `docs/planos/dieta-tabela-e-arrastar.md`, D3), sobre o `useArraste`. É reforço,
 * nunca o único caminho: a lista continua com "Mover para cima/baixo" e "Mover para…" no ⋯ do item (WCAG 2.5.7), e a alça
 * reordena pelo teclado (na web). O destino é o vão (`dominio/reordenar.destinoDoArraste`), que os vizinhos abrem. Ao
 * soltar noutro lugar chama `aoSoltar(de, para)`, que aplica a MESMA função das setas, e mostra o aviso "Ordem alterada." com
 * Desfazer. Se `aoSoltar` devolve uma função, ela é o desfazer (o conteúdo de antes, como o `BarraDesfazer`);
 * senão o Desfazer leva o item de volta (`aoSoltar(para, de)` da versão mais nova da lista, nada se ela já saiu da tela);
 * `null` diz que a lista recusou (nada mudou): o aviso sai sem Desfazer e a cópia volta para a origem.
 *
 * Os índices são os da ordem visível, de 0 a `total - 1`. `horizontal` (uma fileira só, as abas das opções da refeição):
 * vale só o x do ponteiro, como se ele estivesse na altura da fileira (subir ou descer um pouco não leva ao começo nem ao
 * fim). `mensagem` troca o "Ordem alterada." quando a lista tem algo a dizer sobre a ordem nova (lida antes de soltar).
 */
export function useArrasteDaLista({ total, aoSoltar, eixo = 'vertical', folga = espaco(0.5), mensagem, fora }: {
  total: number;
  /** Lugares fora da lista onde o item também cai (só com o arraste ligado, isto é, dois itens ou mais: com um, o ⋯ leva). */
  fora?: ForaDaLista;
  /** Função = o desfazer; nada = o Desfazer devolve o item; `null` = recusado, avisa sem Desfazer (`acaoDoSoltar`). */
  aoSoltar: (de: number, para: number) => (() => void) | null | void;
  eixo?: 'vertical' | 'linhas' | 'horizontal';
  /** Metade do espaço entre os itens: a linha guia fica no meio dele. */
  folga?: number;
  mensagem?: (de: number, para: number) => string;
}): ArrasteDaLista {
  const { avisar } = useAviso();
  // O Desfazer chega até 10 s depois: usa o `aoSoltar` da lista de agora, e só se ela ainda está na tela.
  const atual = useRef(aoSoltar);
  const montada = useRef(false);
  useEffect(() => { atual.current = aoSoltar; });
  useEffect(() => { montada.current = true; return () => { montada.current = false; }; }, []);
  const emOrdem = (m: ReadonlyMap<number, CaixaDoItem>) => Array.from({ length: total }, (_, i) => m.get(i));
  // Os destinos de fora entram depois das posições da lista: `total + k`.
  const deFora = fora?.destinos ?? [];
  const soltar = (de: number, para: number) => {
    if (para === de || para < 0) return false;
    if (para >= total) {
      const destino = deFora[para - total];
      if (!destino) return false;
      fora?.aoSoltar(de, destino.chave);
      return true;
    }
    const texto = mensagem?.(de, para) ?? 'Ordem alterada.';
    const resultado = aoSoltar(de, para);
    avisar(texto, 'neutro', acaoDoSoltar(resultado, () => { if (montada.current) atual.current(para, de); }));
    return resultado !== null;
  };
  const a = comItensComoAlvos(useArraste<number, number>({
    ativo: total > 1,
    deFora: fora && (() => new Map(deFora.flatMap((d, k) => { const no = fora.nos.get(d.chave); return no ? [[total + k, no] as const] : []; }))),
    destino: (de, ponto, m) => {
      const sobFora = alvoSobOPonteiro(deFora.flatMap((_, k) => { const c = m.get(total + k); return c ? [[total + k, c] as const] : []; }), ponto);
      if (sobFora !== null) return sobFora;
      const caixas = emOrdem(m);
      const fileira = caixas[de];
      const p = eixo === 'horizontal' && fileira ? { x: ponto.x, y: fileira.y + fileira.h / 2 } : ponto;
      return Math.min(destinoDoArraste(caixas, de, p, eixo === 'vertical' ? 'vertical' : 'linhas'), total - 1);
    },
    guia: (de, para, m) => linhaGuia(emOrdem(m), de, para, eixo === 'vertical' ? 'vertical' : 'linhas', folga),
    aoSoltar: soltar,
    lista: { naWeb: abrirLugarNaWeb, noAparelho: (de, para, m) => abrirLugar(emOrdem(m), de, para) },
  }));
  const posicao = (i: number) => `posição ${i + 1} de ${total}`;
  const aoTeclar = (i: number, tecla: string) => {
    const pego = a.de === i ? a.para ?? i : null;
    if (tecla === ' ') {
      if (pego === null) {
        a.comando.pegar(i, i);
        const alem = fora && deFora.length ? ` Depois da última posição, as setas levam para ${fora.grupo}.` : '';
        anunciar(`Item pego, ${posicao(i)}. Use as setas para mover, Espaço para soltar e Esc para cancelar.${alem}`);
      } else if (!a.comando.soltar()) anunciar('Solto no mesmo lugar.');
      return true;
    }
    if (pego === null) return false;
    const passo: Partial<Record<string, number>> = { ArrowUp: pego - 1, ArrowLeft: pego - 1, ArrowDown: pego + 1, ArrowRight: pego + 1, Home: 0, End: total - 1 };
    const para = passo[tecla];
    if (para === undefined) return false;
    // Home e End ficam na lista; as setas seguem para os destinos de fora.
    const destino = Math.max(0, Math.min(total - 1 + (tecla.startsWith('Arrow') ? deFora.length : 0), para));
    a.comando.mirar(destino);
    anunciar(destino >= total ? `${deFora[destino - total].nome}. Espaço leva para lá.` : `${posicao(destino)[0].toUpperCase()}${posicao(destino).slice(1)}.`);
    return true;
  };
  return { ...a, moverPara: soltar, teclado: { posicao, aoTeclar, aoSair: a.comando.cancelar } };
}

/**
 * O botão do aviso ao soltar. Função: ela é o Desfazer. Nada (`undefined`): o Desfazer é `voltar` (o item volta). `null`:
 * a lista recusou o arraste e nada mudou (soltar no meio de um grupo no Simples), então o aviso vai sem Desfazer.
 */
export function acaoDoSoltar(resultado: (() => void) | null | void, voltar: () => void): { rotulo: string; aoTocar: () => void } | undefined {
  return resultado === null ? undefined : { rotulo: 'Desfazer', aoTocar: resultado ?? voltar };
}

/**
 * O mesmo `useArrasteDaLista` como componente (render prop), para quem monta a lista dentro de uma função de render ou
 * depois de um retorno antecipado, onde não pode chamar hook.
 */
export function ListaArrastavel({ children, ...opcoes }: Parameters<typeof useArrasteDaLista>[0] & { children: (arraste: ArrasteDaLista) => ReactNode }) {
  return <>{children(useArrasteDaLista(opcoes))}</>;
}

/**
 * A caixa de um item arrastável: é ela que se mede e que a cópia reproduz. Na web a camada do `ui/arrasteNaWeb` desenha a
 * cópia, o espaço tracejado e a linha guia por cima de tudo (este nó só fica invisível no lugar). No aparelho o próprio
 * item anda com o dedo, translúcido e com a sombra do tema, e deixa no lugar o contorno tracejado e a linha guia.
 */
export function ItemArrastavel<K>({ arraste: a, indice, style, children }: {
  arraste: ArrasteDoItem<K>;
  indice: K;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { cores } = useTema();
  // O `ref` do `Animated.View` só é chamado na montagem (o Reanimated repassa por uma função fixa): com ele, o item ficava
  // registrado na posição em que nasceu, e depois de reordenar o arraste pegava (e copiava) a linha de outro índice, que
  // aparecia acima ou abaixo do ponteiro (26/11). O nó vem do `ref`; o registro segue o índice de agora. Os efeitos de
  // layout desfazem todos os registros velhos antes de fazer os novos, então trocar dois itens não apaga nenhum.
  const no = useRef<View | null>(null);
  const medir = useRef(a.medir);
  useLayoutEffect(() => { medir.current = a.medir; });
  useLayoutEffect(() => {
    const registrar = medir.current(indice);
    registrar(no.current);
    return () => registrar(null);
  }, [indice]);
  const andando = a.de === indice && !WEB;
  const { dx, dy, origem: o, guia: g } = a;
  const reduzido = useMovimentoReduzido();
  // Os vizinhos cedem o lugar (só no aparelho; na web é o `order` da camada). Ao soltar, o desvio some de uma vez: a lista já
  // vem na ordem nova.
  const cedendo = !WEB && a.de !== null && a.de !== indice && typeof indice === 'number';
  const desvio = (cedendo ? a.aberto?.desvios.get(indice) : null) ?? NO_LUGAR;
  const duracao = reduzido ? 0 : DURACAO_DO_LUGAR;
  // Sem escala (26/11): a cópia sai exatamente sobre a linha e anda o mesmo que o dedo.
  const andar = useAnimatedStyle(() => (andando ? { transform: [{ translateX: dx.get() }, { translateY: dy.get() }] }
    : cedendo ? { transform: [{ translateX: withTiming(desvio.x, { duration: duracao }) }, { translateY: withTiming(desvio.y, { duration: duracao }) }] } : {}));
  // Desconta o quanto o item andou: o contorno e a linha ficam parados no lugar de origem.
  const ficar = useAnimatedStyle(() => (andando ? { transform: [{ translateX: -dx.get() }, { translateY: -dy.get() }] } : {}));
  return (
    <Animated.View ref={(n: View | null) => { no.current = n; }} collapsable={false}
      style={[style, andando ? [estilos.porCima, { backgroundColor: cores.superficie, boxShadow: cores.sombra, opacity: a.teclado ? 1 : 0.6 }] : null, andar]}>
      {children}
      {andando ? (
        <Animated.View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, estilos.espaco, a.teclado ? [estilos.destaque, { borderColor: cores.acao }] : { borderColor: cores.bordaCampo },
          a.aberto ? { left: a.aberto.lugar.x, right: -a.aberto.lugar.x, top: a.aberto.lugar.y, bottom: -a.aberto.lugar.y } : null, ficar]}>
          {g && o ? <View style={[estilos.guia, { backgroundColor: cores.acao, left: g.x - o.x, top: g.y - o.y, width: g.w, height: g.h }]} /> : null}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const NO_LUGAR = { x: 0, y: 0 };
const DICA = 'Arraste para mudar de lugar';
/** Só na web: a dica do mouse e, para o leitor de tela, como se move (o react-native-web não repassa nenhum dos dois). */
const comDica = (no: unknown) => {
  if (!WEB || !no) return;
  const el = no as HTMLElement;
  el.setAttribute('title', DICA);
  if (el.getAttribute('role') === 'button') el.setAttribute('aria-description', 'Espaço pega o item, as setas movem, Espaço solta e Esc cancela.');
};

/**
 * A alça ⠿ no começo do item (D3, `cores.textoSuave`), a mesma em toda lista que se arrasta (22/12): 24 px de largura na
 * altura do item, fora do botão dele (clicar nela não abre nada), com o cursor de agarrar e a dica "Arraste para mudar de
 * lugar". Nas listas, na web, ela pega o foco: Espaço pega, as setas movem, Espaço solta e Esc cancela. No aparelho, no Início
 * em edição e no Kanban fica fora da árvore de acessibilidade (o ⋯ faz o mesmo). Some sem arraste: lista com um item só e
 * somente leitura. `aoTocar` (o substituto, que não tem ⋯): tocar nela, ou Enter, abre os destinos.
 */
export function AlcaDeArraste<K>({ arraste: a, indice, aoTocar, rotulo = 'Reordenar', noTab = true }: { arraste: ArrasteDoItem<K>; indice: K; aoTocar?: () => void; rotulo?: string; noTab?: boolean }) {
  const { cores } = useTema();
  if (!a.ativo) return null;
  const icone = <GripVertical size={18} color={cores.textoSuave} strokeWidth={2} />;
  const t = a.teclado;
  const nome = t ? `${rotulo}, ${t.posicao(indice)}` : rotulo;
  const tocar = () => { if (a.de === null && !a.arrastouHaPouco()) aoTocar?.(); };
  const botao = {
    role: 'button', tabIndex: noTab ? 0 : -1, 'aria-label': nome, 'aria-pressed': a.de === indice, onBlur: t?.aoSair,
    onClick: tocar,
    onKeyDown: (e: { key: string; preventDefault: () => void; stopPropagation: () => void }) => {
      if (e.key === 'Enter' && aoTocar && a.de === null) aoTocar();
      else if (!t?.aoTeclar(indice, e.key)) return;
      e.preventDefault();
      e.stopPropagation();
    },
  } as object;
  return (
    <GestureDetector gesture={a.gesto(indice)}>
      <View ref={comDica} testID="alca-de-arraste" collapsable={false} style={[estilos.alca, WEB ? estilos.agarrar : null]}
        {...(WEB && t ? botao : aoTocar ? null : { 'aria-hidden': true, importantForAccessibility: 'no-hide-descendants' as const })}>
        {/* O detector fica no `View`: direto no `Pressable`, o gesto engolia o toque. */}
        {!WEB && aoTocar ? <Pressable accessibilityRole="button" accessibilityLabel={nome} onPress={tocar} style={estilos.alvo}>{icone}</Pressable> : icone}
      </View>
    </GestureDetector>
  );
}

export { LARGURA_DA_ALCA };

const estilos = StyleSheet.create({
  porCima: { zIndex: 10, borderRadius: RAIO_CONTROLE },
  espaco: { borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE },
  destaque: { borderWidth: 2 },
  alvo: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  guia: { position: 'absolute', borderRadius: 1 },
  alca: { width: LARGURA_DA_ALCA, minHeight: ALVO_TOQUE, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', flexShrink: 0, borderRadius: RAIO_CONTROLE },
  // Segurar e arrastar com o mouse não seleciona texto nem rola a página por baixo (o "segurando" vai na camada da web).
  agarrar: { cursor: 'grab', userSelect: 'none', touchAction: 'none' } as never,
});
