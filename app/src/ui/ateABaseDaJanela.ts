import { useEffect, useState, type RefObject } from 'react';
import { Platform, useWindowDimensions, type View } from 'react-native';

import { espaco } from '../tema/tokens';

/** O topo da caixa na página: o da janela mais a rolagem de quem rola por fora (como se a página estivesse no topo). */
function topoNaPagina(ref: RefObject<View | null>): number | null {
  if (Platform.OS !== 'web') return null;
  const no = ref.current as unknown as HTMLElement | null;
  if (!no) return null;
  let rolagem = no.parentElement;
  while (rolagem && !/(auto|scroll)/.test(getComputedStyle(rolagem).overflowY)) rolagem = rolagem.parentElement;
  return Math.round(no.getBoundingClientRect().top + (rolagem?.scrollTop ?? window.scrollY));
}

/**
 * Web: quanto cabe do topo de uma caixa até a base da janela (16 px de folga), com a página no topo. Para a caixa que rola
 * por dentro crescer até a base antes de rolar, em vez de uma altura fixa ou estimada (15/12, "rolagem interna
 * desnecessária"). `ref` é a da caixa e `aoMedir` vai no `onLayout` dela; `chave` relê o topo quando algo acima da caixa
 * pode ter mudado de altura sem mudar o tamanho dela (o `onLayout` da web é um ResizeObserver: não vê a caixa só mudar de
 * lugar). No nativo e antes da medida, `undefined`.
 */
export function useAteABaseDaJanela(ref: RefObject<View | null>, chave?: string) {
  const { height: janela } = useWindowDimensions();
  const [topo, setTopo] = useState<number | null>(null);
  const aoMedir = () => {
    const t = topoNaPagina(ref);
    if (t !== null) setTopo(t);
  };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Depois do quadro: a linha de cima já mudou de altura.
    const id = requestAnimationFrame(() => {
      const t = topoNaPagina(ref);
      if (t !== null) setTopo(t);
    });
    return () => cancelAnimationFrame(id);
  }, [ref, chave]);
  return { aoMedir, disponivel: topo === null ? undefined : janela - topo - espaco(2) };
}
