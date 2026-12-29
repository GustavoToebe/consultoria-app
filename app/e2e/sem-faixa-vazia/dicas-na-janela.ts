import type { Page } from '@playwright/test';

/**
 * Sexta medida do teste-guarda (15/12, "dicas saindo da tela"): abre as dicas e os popovers da tela e confere que o balão
 * fica inteiro dentro da janela, por cima de tudo e sem nenhum ancestral com `overflow` que o corte (o caso do "Nada mudou
 * no andamento", a dica do botão perto da borda de baixo do cartão Andamento do Interessado).
 * - Gatilho: `[data-dica="passar"]` (mouse em cima) ou `[data-dica="clicar"]` (clique ou toque); balão: `[data-balao]`
 *   (marcas das peças `ui/DicaDeTexto`, `ui/AjudaDoCabecalho`, `ui/DicaDoBotao`, `ui/IconeBotao` e da dica das redes).
 * - Primeiro os gatilhos mais perto da borda de baixo ou da direita do contêiner que corta (`overflow` não visível): são
 *   os que escapavam. No máximo `limite` por tela, para o guarda não ficar lento.
 * Devolve as falhas em texto (vazio = tudo dentro). Fecha cada balão sem Esc nos de passar o mouse (o Esc seguiria para a
 * folha da rota).
 */
export async function dicasForaDaJanela(pagina: Page, limite = 4, toque = false): Promise<string[]> {
  const total = await pagina.evaluate(() => {
    const visivel = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
    const cortaAncestral = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          const a = p.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          return Math.min(a.bottom - r.bottom, a.right - r.right);
        }
      }
      return Number.POSITIVE_INFINITY;
    };
    // A marca de uma medida anterior na mesma página (outro tamanho) repetiria o número.
    for (const antigo of document.querySelectorAll('[data-dica-ordem]')) antigo.removeAttribute('data-dica-ordem');
    const gatilhos = [...document.querySelectorAll('[data-dica]')].filter(visivel);
    gatilhos.sort((a, b) => cortaAncestral(a) - cortaAncestral(b)).forEach((g, i) => g.setAttribute('data-dica-ordem', String(i)));
    return gatilhos.length;
  });
  const falhas: string[] = [];
  const janela = pagina.viewportSize() ?? { width: 1280, height: 720 };
  for (let i = 0; i < Math.min(total, limite); i++) {
    const gatilho = pagina.locator(`[data-dica-ordem="${i}"]`);
    const tipo = await gatilho.getAttribute('data-dica');
    if (tipo === 'passar' && toque) continue;
    const nome = (await gatilho.getAttribute('aria-label')) ?? `dica ${i + 1}`;
    try {
      await gatilho.scrollIntoViewIfNeeded({ timeout: 2000 });
      if (tipo === 'clicar') await (toque ? gatilho.tap({ timeout: 2000 }) : gatilho.click({ timeout: 2000 }));
      else await gatilho.hover({ timeout: 2000 });
    } catch {
      continue; // coberto por outra camada da rota (menu aberto, etc.): não é este balão que se mede.
    }
    const balao = pagina.locator('[data-balao]').last();
    try {
      await balao.waitFor({ state: 'visible', timeout: 2000 });
      await pagina.waitForFunction((el) => el !== null && getComputedStyle(el).opacity === '1', await balao.elementHandle(), { timeout: 2000 });
    } catch {
      falhas.push(`${nome}: o balão não abriu`);
      continue;
    }
    const m = await balao.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const w = document.documentElement.clientWidth;
      const h = document.documentElement.clientHeight;
      let cortado = '';
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const a = p.getBoundingClientRect();
        if (r.left < a.left - 0.5 || r.top < a.top - 0.5 || r.right > a.right + 0.5 || r.bottom > a.bottom + 0.5) { cortado = `${p.tagName.toLowerCase()} ${Math.round(a.width)}×${Math.round(a.height)}`; break; }
      }
      const meio = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 12));
      const porCima = getComputedStyle(el).pointerEvents === 'none' || (!!meio && el.contains(meio));
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, w, h, cortado, porCima };
    });
    if (m.l < 0 || m.t < 0 || m.r > m.w || m.b > m.h) {
      falhas.push(`${nome}: o balão sai da janela (${Math.round(m.l)}, ${Math.round(m.t)}, ${Math.round(m.r)}, ${Math.round(m.b)} em ${m.w}×${m.h})`);
    }
    if (m.cortado) falhas.push(`${nome}: o balão é cortado por ${m.cortado}`);
    if (!m.porCima) falhas.push(`${nome}: o balão fica coberto`);
    if (tipo === 'clicar') await pagina.keyboard.press('Escape');
    else await pagina.mouse.move(janela.width / 2, 2);
    await balao.waitFor({ state: 'detached', timeout: 2000 }).catch(() => undefined);
  }
  return falhas;
}
