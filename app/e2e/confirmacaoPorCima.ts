import type { Page } from '@playwright/test';

/**
 * Guarda de toda confirmação (`role="alertdialog"`) de todo spec que usa `simularApi`: aberta, ela tem de estar pintada por
 * cima da janela. Atrás, sai como erro da página (`errosDaPagina`). O clique do Playwright não pega isso: com a confirmação
 * aberta o `body` fica com `pointer-events: none` e o toque atravessa a janela, que continua cobrindo a pergunta (22/12).
 */
export async function vigiarConfirmacoes(page: Page) {
  await page.addInitScript(() => {
    const janela = window as unknown as { pintadoEm?: (x: number, y: number) => Element | null };
    if (janela.pintadoEm) return;
    // O que está pintado no ponto, sem o `pointer-events` das camadas; o aviso (toast) fica por cima de tudo e não conta.
    // A camada dos balões cobre a janela inteira e não pinta nada: só ela fica de fora, o balão dentro dela conta.
    janela.pintadoEm = (x, y) => {
      const estilo = document.createElement('style');
      estilo.textContent = 'body, body *:not([data-camada="aviso"], [data-camada="aviso"] *, [data-camada="balao"]) { pointer-events: auto !important }';
      document.head.append(estilo);
      const no = document.elementFromPoint(x, y);
      estilo.remove();
      return no;
    };
    const vistas = new WeakSet<Element>();
    const conferir = (dialogo: Element) => {
      if (!dialogo.isConnected) return;
      const { x, y, width, height } = dialogo.getBoundingClientRect();
      const no = width && height ? janela.pintadoEm!(x + width / 2, y + height / 2) : null;
      if (!no || no.closest('[role="alertdialog"]')) return;
      throw new Error(`Confirmação atrás da janela: ${dialogo.getAttribute('aria-label')}`);
    };
    new MutationObserver(() => {
      for (const dialogo of document.querySelectorAll('[role="alertdialog"]')) {
        if (vistas.has(dialogo)) continue;
        vistas.add(dialogo);
        requestAnimationFrame(() => requestAnimationFrame(() => conferir(dialogo)));
      }
    }).observe(document, { childList: true, subtree: true });
  });
}
