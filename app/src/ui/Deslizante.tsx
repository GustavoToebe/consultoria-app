import { useState } from 'react';
import { Platform, StyleSheet, View, type AccessibilityActionEvent, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE } from '../tema/tokens';

/** Setas: 5% por toque; PageUp/PageDown e o leitor de tela: 25%. */
const PASSO = 0.05;
const PASSO_LONGO = 0.25;
const BOLINHA = 20;
const MARGEM = BOLINHA / 2;
const TRILHA = 4;

/**
 * Controle deslizante contínuo (o zoom do enquadramento e a transparência do Comparar fotos): arrastar ou tocar na faixa,
 * setas, PageUp/PageDown, Home e End; no leitor de tela, aumentar e diminuir. Os valores são frações (1 = 100%), e `texto`
 * é o valor falado. Quem usa põe ao lado botões que levam aos valores sem arrastar (WCAG 2.5.7).
 */
export function Deslizante({ rotulo, valor, minimo, maximo, texto, desabilitado = false, aoMudar, aoMexer }: {
  rotulo: string; valor: number; minimo: number; maximo: number; texto: string; desabilitado?: boolean;
  aoMudar: (valor: number) => void;
  /** Arraste em andamento. */
  aoMexer?: (ativo: boolean) => void;
}) {
  const { cores } = useTema();
  const [largura, setLargura] = useState(0);
  const util = Math.max(1, largura - 2 * MARGEM);
  const faixa = Math.max(1e-6, maximo - minimo);
  const fracao = Math.min(1, Math.max(0, (valor - minimo) / faixa));
  const naPosicao = (x: number) => minimo + Math.min(1, Math.max(0, (x - MARGEM) / util)) * faixa;
  const passo = (delta: number) => aoMudar(Math.min(maximo, Math.max(minimo, valor + delta)));

  // Arraste horizontal muda o valor; o vertical reprova o gesto e a rolagem segue (como a `EscalaDeNota`).
  const arrastar = Gesture.Pan().runOnJS(true).enabled(!desabilitado)
    .activeOffsetX([-4, 4]).failOffsetY([-10, 10])
    .onStart(() => aoMexer?.(true))
    .onUpdate((ev) => aoMudar(naPosicao(ev.x)))
    .onFinalize(() => aoMexer?.(false));
  const tocar = Gesture.Tap().runOnJS(true).enabled(!desabilitado).maxDistance(10)
    .onEnd((ev, sucesso) => { if (sucesso) aoMudar(naPosicao(ev.x)); });
  const gesto = Gesture.Race(arrastar, tocar);

  const aoTeclar = (ev: { key: string; preventDefault?: () => void }) => {
    if (desabilitado) return;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') passo(PASSO);
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') passo(-PASSO);
    else if (ev.key === 'PageUp') passo(PASSO_LONGO);
    else if (ev.key === 'PageDown') passo(-PASSO_LONGO);
    else if (ev.key === 'Home') aoMudar(minimo);
    else if (ev.key === 'End') aoMudar(maximo);
    else return;
    ev.preventDefault?.();
  };
  const aoAcessibilidade = (ev: AccessibilityActionEvent) => {
    if (ev.nativeEvent.actionName === 'increment') passo(PASSO_LONGO);
    if (ev.nativeEvent.actionName === 'decrement') passo(-PASSO_LONGO);
  };
  const centro = MARGEM + fracao * util;
  const pronta = largura > 2 * MARGEM;
  return (
    <GestureDetector gesture={gesto} touchAction="pan-y">
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={rotulo}
        accessibilityState={{ disabled: desabilitado }}
        aria-disabled={desabilitado || undefined}
        aria-valuemin={Math.round(minimo * 100)} aria-valuemax={Math.round(maximo * 100)} aria-valuenow={Math.round(valor * 100)}
        aria-valuetext={texto}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={aoAcessibilidade}
        {...(Platform.OS === 'web' ? { tabIndex: desabilitado ? -1 : 0, onKeyDown: aoTeclar } : {})}
        onLayout={(e: LayoutChangeEvent) => setLargura(e.nativeEvent.layout.width)}
        style={estilos.deslizante}>
        {pronta ? (
          <>
            <View pointerEvents="none" style={[estilos.trilha, { left: MARGEM, right: MARGEM, backgroundColor: cores.bordaCampo }]} />
            <View pointerEvents="none" style={[estilos.trilha, { left: MARGEM, width: centro - MARGEM, backgroundColor: desabilitado ? cores.textoSuave : cores.acao }]} />
            <View pointerEvents="none" style={[estilos.bolinha, { left: centro - MARGEM, backgroundColor: desabilitado ? cores.textoSuave : cores.acao, borderColor: cores.superficie }]} />
          </>
        ) : null}
      </View>
    </GestureDetector>
  );
}

const estilos = StyleSheet.create({
  deslizante: { flex: 1, minWidth: 96, height: ALVO_TOQUE, justifyContent: 'center' },
  trilha: { position: 'absolute', height: TRILHA, borderRadius: TRILHA / 2 },
  bolinha: { position: 'absolute', width: BOLINHA, height: BOLINHA, borderRadius: BOLINHA / 2, borderWidth: 2 },
});
