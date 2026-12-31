import type { Page } from '@playwright/test';

/**
 * Fechar uma Folha volta no histórico (`history.go`, assíncrono): um `goto` ou `reload` antes de a volta chegar é abortado.
 * Espera o histórico ficar no `nivel` de Folhas que continuam abertas (0 = nenhuma).
 */
export const historicoAssentado = (page: Page, nivel = 0) =>
  page.waitForFunction((n) => ((window.history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0) === n, nivel);
