import { useSyncExternalStore } from 'react';

let contagemBarraCompleta = 0;
const ouvintes = new Set<() => void>();

function notificarOuvintes(): void {
  for (const ouvinte of ouvintes) {
    ouvinte();
  }
}

/**
 * Registra que uma `BarraSuperiorDesktop` completa está montada na janela atual.
 * Usa contagem de referências para evitar piscadas durante transições de layout.
 * Retorna a função de limpeza (idempotente) para ser usada no cleanup de `useLayoutEffect`.
 */
export function registrarBarraCompletaDesktop(): () => void {
  const eraZero = contagemBarraCompleta === 0;
  contagemBarraCompleta += 1;
  if (eraZero) {
    notificarOuvintes();
  }

  let liberado = false;
  return () => {
    if (liberado) return;
    liberado = true;
    contagemBarraCompleta = Math.max(0, contagemBarraCompleta - 1);
    if (contagemBarraCompleta === 0) {
      notificarOuvintes();
    }
  };
}

export function barraCompletaDesktopAtiva(): boolean {
  return contagemBarraCompleta > 0;
}

function assinarBarraCompletaDesktop(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

/**
 * Hook reativo que indica se a barra superior completa do Desktop (`BarraSuperiorDesktop`)
 * está atualmente montada.
 */
export function useBarraCompletaDesktopAtiva(): boolean {
  return useSyncExternalStore(
    assinarBarraCompletaDesktop,
    barraCompletaDesktopAtiva,
    () => false,
  );
}

/**
 * Indica se a instância atual está rodando dentro do iframe de painel secundário
 * da Visualização Dividida (`?ovt_painel=1`), onde nenhuma barra de janela deve aparecer.
 */
export function ehPainelEmbutidoSplitView(): boolean {
  if (typeof window === 'undefined' || !window.location?.search) return false;
  try {
    return new URLSearchParams(window.location.search).get('ovt_painel') === '1';
  } catch {
    return false;
  }
}
