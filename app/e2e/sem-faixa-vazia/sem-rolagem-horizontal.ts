import type { Page } from '@playwright/test';

/**
 * Sexta medida do teste-guarda (15/12, mobilidade em leitura: "o painel da direita fica cortado na borda"): nada da tela passa
 * das bordas da área de conteúdo. A `vazaParaOLado` (`medida.ts`) só vê a página ou a rolagem principal com rolagem
 * horizontal; o que um `overflow: hidden` corta na borda passava. Aqui, todo texto, campo, imagem ou caixa com borda ou fundo
 * visível tem de caber entre as bordas da área (a rolagem principal, à direita do menu; sem ela, a janela), com 1 px de folga.
 * Fica de fora o que está numa rolagem horizontal de propósito (faixa de abas e chips, tabela larga: `overflow-x` auto ou
 * scroll dentro da área), o que é `position: fixed`, o escondido e o que fica atrás do menu.
 * Devolve o texto da falha (até 3 peças) ou `null`.
 */
export async function cortaNaBorda(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const menu = document.querySelector('[role="menubar"]') as HTMLElement | null;
    let direitaDoMenu = 0;
    if (menu) {
      let el: HTMLElement = menu;
      while (el.parentElement && el.parentElement !== document.body && el.parentElement.getBoundingClientRect().width < 420) el = el.parentElement;
      direitaDoMenu = el.getBoundingClientRect().right;
    }
    let rolagem: HTMLElement | null = null;
    for (const el of Array.from(document.querySelectorAll('div')) as HTMLElement[]) {
      const estilo = getComputedStyle(el);
      if (estilo.overflowY !== 'auto' && estilo.overflowY !== 'scroll') continue;
      const r = el.getBoundingClientRect();
      if (r.left < direitaDoMenu - 2 || r.width < 300) continue;
      if (!rolagem || r.width > rolagem.getBoundingClientRect().width + 1) rolagem = el;
    }
    const caixa = rolagem?.getBoundingClientRect();
    const esq = caixa ? caixa.left : direitaDoMenu;
    const dir = caixa && rolagem ? caixa.left + rolagem.clientWidth : doc.clientWidth;
    const transparente = (cor: string) => cor === 'transparent' || /rgba\(.*,\s*0\)$/.test(cor);
    const quem = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
    const cortados: string[] = [];
    // `corte`: o trecho horizontal que os ancestrais com `overflow-x` escondido deixam ver (o texto com reticências passa da
    // própria caixa, mas o que se vê é só o que cabe nela).
    const ver = (el: Element, caixaDoEl: DOMRect, corte: [number, number]) => {
      const r = { left: Math.max(caixaDoEl.left, corte[0]), right: Math.min(caixaDoEl.right, corte[1]) };
      if (caixaDoEl.width < 1 || caixaDoEl.height < 1 || r.right - r.left < 1 || r.right <= esq + 1) return;
      if (r.right > dir + 1 || r.left < esq - 1) cortados.push(`${quem(el)} de ${Math.round(r.left - esq)} a ${Math.round(r.right - esq)} px (área de ${Math.round(dir - esq)})`);
    };
    const visitar = (el: HTMLElement, corte: [number, number]) => {
      const estilo = getComputedStyle(el);
      if (estilo.display === 'none' || estilo.visibility === 'hidden' || estilo.opacity === '0' || estilo.position === 'fixed') return;
      // Rolagem horizontal de propósito (abas, chips, tabela): o que passa dela rola, não é cortado na borda da tela.
      if (el !== rolagem && (estilo.overflowX === 'auto' || estilo.overflowX === 'scroll')) { ver(el, el.getBoundingClientRect(), corte); return; }
      const r = el.getBoundingClientRect();
      const midia = ['IMG', 'SVG', 'CANVAS', 'VIDEO', 'INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName.toUpperCase());
      const borda = ['top', 'right', 'bottom', 'left'].some((l) => parseFloat(estilo.getPropertyValue(`border-${l}-width`)) > 0 && !transparente(estilo.getPropertyValue(`border-${l}-color`)));
      if (el !== rolagem && (midia || borda || !transparente(estilo.backgroundColor))) ver(el, r, corte);
      const dentro: [number, number] = estilo.overflowX === 'visible' || el === rolagem ? corte : [Math.max(corte[0], r.left), Math.min(corte[1], r.right)];
      for (const no of Array.from(el.childNodes)) {
        if (no.nodeType !== Node.TEXT_NODE || !no.textContent?.trim()) continue;
        const faixa = document.createRange();
        faixa.selectNodeContents(no);
        ver(el, faixa.getBoundingClientRect(), dentro);
      }
      for (const filho of Array.from(el.children) as HTMLElement[]) visitar(filho, dentro);
    };
    visitar(rolagem ?? document.body, [-Infinity, Infinity]);
    return cortados.length ? `${cortados.length} peça(s) passam da borda da área: ${cortados.slice(0, 3).join('; ')}` : null;
  });
}
