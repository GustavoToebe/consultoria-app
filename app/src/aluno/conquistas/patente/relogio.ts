import { useEffect } from 'react';
import { useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** `cena` para no fim (quem só entra deixa de recalcular); `vida` continua, para o que gira e flutua. Em segundos. */
export interface RelogioDaCena { cena: SharedValue<number>; vida: SharedValue<number> }

interface Opcoes {
  fim: number;
  /** O instante da vibração (o símbolo novo). */
  marca: number;
  /** "Reduzir animações": nasce no fim, ou pula para lá se for ligado no meio, e não anda. */
  parado: boolean;
  /** A cena da divisão acaba no fim; a tela cheia continua viva. */
  continua?: boolean;
  aoMarcar: () => void;
  aoAcabar?: () => void;
  /** O aparelho não está dando conta: menos de ~40 quadros por segundo na primeira meia segundo. */
  aoEngasgar?: () => void;
}

const QUADRO_LENTO_MS = 24;
const MEDICAO = [0.15, 0.5] as const;

/**
 * O relógio da comemoração, contado na thread de UI: cada peça é uma função do tempo, então pular é só adiantar o relógio.
 * Fechou a tela, os quadros param com ela.
 */
export function useRelogioDaCena({ fim, marca, parado, continua = false, aoMarcar, aoAcabar, aoEngasgar }: Opcoes): RelogioDaCena & { pular: () => void } {
  const cena = useSharedValue(parado ? fim : 0);
  const vida = useSharedValue(parado ? fim : 0);
  const pulado = useSharedValue(false);
  /** 0 = antes da marca; 1 = depois dela; 2 = acabou. */
  const passo = useSharedValue(0);
  const medida = useSharedValue({ quadros: 0, ms: 0 });
  const quadros = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet';
    if (passo.get() === 2 && !continua) return;
    const ms = timeSincePreviousFrame ?? 0;
    const antes = vida.get();
    // Quadro perdido (aba em segundo plano, aparelho ocupado) não faz a cena saltar.
    const agora = Math.max(antes + Math.min(ms, 50) / 1000, pulado.get() ? fim : 0);
    vida.set(agora);
    cena.set(Math.min(agora, fim));
    if (antes >= MEDICAO[0] && antes < MEDICAO[1]) {
      const m = { quadros: medida.get().quadros + 1, ms: medida.get().ms + ms };
      medida.set(m);
      if (agora >= MEDICAO[1] && aoEngasgar && m.ms / m.quadros > QUADRO_LENTO_MS) scheduleOnRN(aoEngasgar);
    }
    if (passo.get() === 0 && agora >= marca) {
      passo.set(1);
      scheduleOnRN(aoMarcar);
    }
    if (passo.get() === 1 && agora >= fim) {
      passo.set(2);
      if (aoAcabar) scheduleOnRN(aoAcabar);
    }
  }, !parado);
  useEffect(() => {
    if (parado) {
      cena.set(fim);
      vida.set(fim);
      const antes = passo.get();
      passo.set(2);
      if (antes === 0) aoMarcar();
      if (antes < 2) aoAcabar?.();
    }
    quadros.setActive(!parado);
  }, [quadros, parado, fim, cena, vida, passo, aoMarcar, aoAcabar]);
  return { cena, vida, pular: () => pulado.set(true) };
}
