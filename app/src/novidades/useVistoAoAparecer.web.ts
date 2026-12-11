import { useEffect, useRef, useState } from 'react';
import type { View } from 'react-native';

/** Metade do item à vista por este tempo = visto (passar rolando rápido não conta). */
const PARTE_A_VISTA = 0.5;
const TEMPO_A_VISTA = 1000;

/**
 * Na web, o item conta como visto quando aparece na tela (IntersectionObserver), não quando a página abre. `ativo` falso
 * (já visto, ou estado desconhecido) não observa nada. Devolve o `ref` do contêiner do item (no react-native-web, o nó do DOM).
 */
export function useVistoAoAparecer(id: string, ativo: boolean, aoVer: (id: string) => void): (no: View | null) => void {
  const [no, setNo] = useState<HTMLElement | null>(null);
  const aoVerAtual = useRef(aoVer);
  useEffect(() => { aoVerAtual.current = aoVer; });
  useEffect(() => {
    if (!ativo || !no || typeof IntersectionObserver === 'undefined') return;
    let relogio: ReturnType<typeof setTimeout> | null = null;
    const observador = new IntersectionObserver(([entrada]) => {
      if (entrada?.isIntersecting) relogio ??= setTimeout(() => aoVerAtual.current(id), TEMPO_A_VISTA);
      else if (relogio) { clearTimeout(relogio); relogio = null; }
    }, { threshold: PARTE_A_VISTA });
    observador.observe(no);
    return () => { observador.disconnect(); if (relogio) clearTimeout(relogio); };
  }, [no, ativo, id]);
  // No react-native-web o `ref` de uma View é o próprio elemento do DOM.
  return setNo as unknown as (no: View | null) => void;
}
