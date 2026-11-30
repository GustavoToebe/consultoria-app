import { usePathname } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { barraPodeEsconder } from '../dominio/barraAoRolar';
import { useMovimentoReduzido } from './useMovimentoReduzido';

/**
 * Barra de baixo do aluno no celular que sai da frente ao rolar (regra em `dominio/barraAoRolar`). O provedor fica no layout
 * do aluno; a rolagem de uma tela (`RolagemComTopo` em modo `preencher`, não aninhada) se registra e vira a **dona**: só
 * ela publica a direção e reserva no fim a altura do bloco de baixo. Com dona, o bloco (selo, descanso e barra) fica por
 * cima do conteúdo, no fundo da área, e desliza para fora sem mexer no tamanho do conteúdo. Sem dona (anamnese e atualização,
 * com rolagem própria) ou com `ativo` falso (tela do exercício, menu lateral), o bloco fica em fluxo como antes e nunca some.
 * Fora do provedor (treinador, folhas) tudo é no-op.
 */
interface BarraAoRolar {
  /** Altura medida do bloco de baixo; a dona a reserva no fim da rolagem e ergue o "Voltar ao início" por ela. */
  altura: number;
  /** 0 = visível, 1 = escondida (o bloco e o "Voltar ao início" andam juntos por ele). */
  progresso: SharedValue<number>;
  /** A rolagem que publica (uma por vez); `null` sem dona ou fora de uso. */
  dona: object | null;
  registrar: (chave: object) => () => void;
  publicar: (escondida: boolean) => void;
  medir: (altura: number) => void;
}

const Contexto = createContext<BarraAoRolar | null>(null);
const EscondidaContexto = createContext(false);

/** `null` fora do layout do aluno: quem usa não faz nada. */
export const useBarraAoRolar = () => useContext(Contexto);

const DURACAO = 200;

/**
 * A barra não sai com o teclado aberto ou um campo focado (o campo rola para a vista; não é "descer para ler") nem com o
 * foco do teclado na web (`:focus-visible`): quem anda com Tab rola a tela sem querer e perderia o menu (WCAG 2.1.1).
 */
function focoSegura(): boolean {
  if (Platform.OS === 'web') {
    const ativo = typeof document === 'undefined' ? null : document.activeElement;
    if (!ativo || ativo === document.body) return false;
    return ativo.tagName === 'INPUT' || ativo.tagName === 'TEXTAREA' || (ativo as HTMLElement).isContentEditable || ativo.matches(':focus-visible');
  }
  return Keyboard.isVisible() || TextInput.State.currentlyFocusedInput() != null;
}

/**
 * `ativo`: só no celular e fora da tela do exercício (que desenha a própria barra de baixo). `fixa`: há descanso correndo, e a
 * barra fica à vista com o cronômetro (se estava escondida, volta).
 */
export function ProvedorDaBarraAoRolar({ ativo, fixa = false, children }: { ativo: boolean; fixa?: boolean; children: ReactNode }) {
  const reduzido = useMovimentoReduzido();
  const caminho = usePathname();
  const progresso = useSharedValue(0);
  const [escondida, setEscondida] = useState(false);
  const [dona, setDona] = useState<object | null>(null);
  const [altura, setAltura] = useState(0);
  // Leitor de tela ligado (nativo): a barra nunca sai; quem anda item a item rola a tela sem querer e perderia o menu.
  const [leitor, setLeitor] = useState(false);
  // Volta sozinha ao trocar de rota, de dona (a tela saiu) e ao deixar de valer (exercício, menu lateral).
  const [visto, setVisto] = useState({ caminho, dona, ativo, fixa });
  if (visto.caminho !== caminho || visto.dona !== dona || visto.ativo !== ativo || visto.fixa !== fixa) {
    setVisto({ caminho, dona, ativo, fixa });
    setEscondida(false);
  }
  useEffect(() => {
    const alvo = escondida ? 1 : 0;
    progresso.set(reduzido ? alvo : withTiming(alvo, { duration: DURACAO, easing: Easing.out(Easing.cubic) }));
  }, [escondida, reduzido, progresso]);
  // Teclado aberto e leitor de tela: a barra aparece (o comportamento de antes, quando ela nunca saía). Na web, o foco do
  // teclado (Tab) ou num campo também a traz de volta.
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return undefined;
      const aoFocar = () => { if (focoSegura()) setEscondida(false); };
      document.addEventListener('focusin', aoFocar);
      return () => document.removeEventListener('focusin', aoFocar);
    }
    let vivo = true;
    AccessibilityInfo.isScreenReaderEnabled().then((ligado) => { if (vivo) setLeitor(ligado); }, () => undefined);
    const doLeitor = AccessibilityInfo.addEventListener('screenReaderChanged', setLeitor);
    const doTeclado = Keyboard.addListener('keyboardDidShow', () => setEscondida(false));
    return () => { vivo = false; doLeitor.remove(); doTeclado.remove(); };
  }, []);
  if (leitor && escondida) setEscondida(false);
  const publicar = useCallback((esconder: boolean) => {
    if (esconder && !barraPodeEsconder({ ativo, fixa, leitor, foco: focoSegura() })) return;
    setEscondida(esconder);
  }, [ativo, fixa, leitor]);
  const registrar = useCallback((chave: object) => {
    setDona((d) => d ?? chave);
    return () => setDona((d) => (d === chave ? null : d));
  }, []);
  const valor = useMemo<BarraAoRolar>(
    () => ({ altura, progresso, dona: ativo ? dona : null, registrar, publicar, medir: setAltura }),
    [altura, progresso, ativo, dona, registrar, publicar],
  );
  return (
    <Contexto.Provider value={valor}>
      <EscondidaContexto.Provider value={escondida}>{children}</EscondidaContexto.Provider>
    </Contexto.Provider>
  );
}

/**
 * Registra a rolagem como dona enquanto `participa` (a primeira que entrar; uma folha aberta ao lado da tela fica de fora)
 * e diz se ela é a dona agora. Fora do provedor, `false`.
 */
export function useDonaDaBarra(participa: boolean): boolean {
  // shortcut: uma folha com `preencher` aberta numa tela sem dona (anamnese e atualização, rolagem própria) vira a dona
  // enquanto aberta (a barra, atrás do véu, passa por cima); trocar se uma dessas telas abrir folha de altura fixa.
  const barra = useBarraAoRolar();
  const [chave] = useState(() => ({}));
  const registrar = barra?.registrar;
  // Antes de pintar: a dona e a folga entram no mesmo quadro da tela nova, sem a barra piscar em fluxo.
  useLayoutEffect(() => (participa && registrar ? registrar(chave) : undefined), [participa, registrar, chave]);
  return !!barra && barra.dona === chave;
}

/**
 * O bloco de baixo da `Navegacao` (rodapé e barra). Com o provedor e uma dona, fica por cima do conteúdo, no fundo, e
 * desliza para baixo quando escondido; escondido, sai do leitor de tela, do Tab (`inert` na web) e do toque. Sem
 * provedor, devolve os filhos como estão (a barra do treinador não muda).
 */
export function BlocoDeBaixo({ children }: { children: ReactNode }) {
  const barra = useBarraAoRolar();
  const escondida = useContext(EscondidaContexto) && !!barra?.dona;
  const interior = useRef<View>(null);
  const alturaAnimada = useSharedValue(0);
  const progresso = barra?.progresso;
  const estilo = useAnimatedStyle(() => ({ transform: [{ translateY: (progresso ? progresso.get() : 0) * alturaAnimada.get() }] }));
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const no = interior.current as unknown as HTMLElement | null;
    // `aria-hidden` não tira os links do Tab: o `inert` tira (o react-native-web 0.21 não repassa a prop).
    if (escondida) no?.setAttribute('inert', '');
    else no?.removeAttribute('inert');
  }, [escondida]);
  if (!barra) return <>{children}</>;
  return (
    <Animated.View
      testID="bloco-de-baixo"
      style={[barra.dona ? estilos.porCima : null, estilo]}
      pointerEvents={escondida ? 'none' : 'box-none'}
      onLayout={(e) => {
        alturaAnimada.set(e.nativeEvent.layout.height);
        barra.medir(e.nativeEvent.layout.height);
      }}>
      <View ref={interior} pointerEvents="box-none" aria-hidden={escondida || undefined} importantForAccessibility={escondida ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={escondida}>
        {children}
      </View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  porCima: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
