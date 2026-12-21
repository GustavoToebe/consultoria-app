import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { type SharedValue, useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';

/**
 * Movimento reduzido do aparelho. A abertura roda antes do `TemaProvider`, então não usa o `useMovimentoReduzido` do app:
 * o valor inicial é o do Reanimated (síncrono) e a troca nas configurações chega pelo `reduceMotionChanged`.
 */
export function useMovimentoReduzidoDaAbertura(): boolean {
  const inicial = useReducedMotion();
  const [reduzido, setReduzido] = useState(inicial);
  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((valor) => { if (vivo) setReduzido(valor); })
      .catch(() => undefined);
    const inscricao = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduzido);
    return () => {
      vivo = false;
      inscricao.remove();
    };
  }, []);
  return reduzido;
}

/** Milissegundos desde o primeiro quadro, contados na thread de UI (relógio dos laços). Parado quando `ativo` é falso. */
export function useRelogio(ativo: boolean): SharedValue<number> {
  const ms = useSharedValue(0);
  const quadros = useFrameCallback((quadro) => {
    'worklet';
    ms.set(quadro.timeSinceFirstFrame);
  }, ativo);
  // O `autostart` só vale na montagem: a troca (movimento reduzido ligado depois) passa pelo `setActive`.
  useEffect(() => {
    quadros.setActive(ativo);
  }, [quadros, ativo]);
  return ms;
}
