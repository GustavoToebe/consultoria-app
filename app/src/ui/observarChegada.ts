import { Platform } from 'react-native';

import { elementoDaWeb } from './Balao';

/** Só a web observa; no celular (e no jest) quem usa decide o que fazer sem isso. */
export const observaChegada = (): boolean => Platform.OS === 'web' && typeof IntersectionObserver !== 'undefined';

/** Quem rola em volta do nó. A margem do observador só vale para a rolagem da raiz dele, e a `Tela` rola numa caixa própria. */
function rolagemEmVolta(no: HTMLElement): HTMLElement | null {
  for (let pai = no.parentElement; pai; pai = pai.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(pai).overflowY)) return pai;
  }
  return null;
}

/** Chama `aoChegar` uma vez, quando `no` fica a menos de `margem` px da parte à vista. Devolve como parar. */
export function observarChegada(no: unknown, margem: number, aoChegar: () => void): (() => void) | undefined {
  const el = elementoDaWeb(no);
  if (!el || !observaChegada()) return undefined;
  const observador = new IntersectionObserver((entradas) => {
    if (!entradas.some((e) => e.isIntersecting)) return;
    observador.disconnect();
    aoChegar();
  }, { root: rolagemEmVolta(el), rootMargin: `${margem}px 0px` });
  observador.observe(el);
  return () => observador.disconnect();
}
