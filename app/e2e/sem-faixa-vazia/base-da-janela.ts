import type { Page } from '@playwright/test';

/**
 * Quarta medida do teste-guarda "sem faixa vazia" (11/12, editor vazio até a base), só nas rotas com `ateABase`: a área de
 * trabalho de um editor vai até a base da janela mesmo com o plano novo. As outras três não pegavam o editor vazio: o vazio
 * embaixo da linha toda é "a página que acabou" (`faixas.ts`) e as colunas que grudam ficam fora de `colunas.ts`.
 * Com a página no topo:
 * 1. se a página não rola, a base da última peça desenhada (texto, campo, imagem, caixa com borda ou fundo) fica a no máximo
 *    `SOBRA_NA_BASE` px da base da área (o recuo de 16 da rolagem e o respiro de 24 das outras medidas);
 *    uma linha de colunas livres (`data-colunas-livres`, 15/12) conta até a base dela: as colunas podem acabar antes;
 * 2. nenhuma caixa com rolagem própria corta o conteúdo havendo espaço: se ela rola (conteúdo maior que ela), a base dela
 *    fica a no máximo `SOBRA_NA_BASE` px da base da janela (a coluna de altura fixa e pequena que cortava o Resumo);
 * 3. toda caixa com rolagem própria que rola tem a barra fina do app (`data-rolagem-fina`), nunca a nativa com setas.
 * Devolve as falhas em texto (vazio = passou).
 */
export const SOBRA_NA_BASE = 40;

export async function medirAteABase(page: Page): Promise<string[]> {
  return page.evaluate(({ sobraNaBase }) => {
    const falhas: string[] = [];
    const menu = document.querySelector('[role="menubar"]') as HTMLElement | null;
    let direitaDoMenu = 0;
    if (menu) {
      let el: HTMLElement = menu;
      while (el.parentElement && el.parentElement !== document.body && el.parentElement.getBoundingClientRect().width < 420) el = el.parentElement;
      direitaDoMenu = el.getBoundingClientRect().right;
    }
    // A mesma rolagem principal das outras medidas: a mais larga com rolagem vertical à direita do menu.
    let rolagem: HTMLElement | null = null;
    const comRolagem: HTMLElement[] = [];
    for (const el of Array.from(document.querySelectorAll('div')) as HTMLElement[]) {
      const estilo = getComputedStyle(el);
      if (estilo.overflowY !== 'auto' && estilo.overflowY !== 'scroll') continue;
      comRolagem.push(el);
      const r = el.getBoundingClientRect();
      if (r.left < direitaDoMenu - 2 || r.width < 300) continue;
      if (!rolagem || r.width > rolagem.getBoundingClientRect().width + 1) rolagem = el;
    }
    // Sem rolagem principal num `div` (celular: rola o documento), a área é a janela.
    if (!rolagem) rolagem = (document.scrollingElement ?? document.documentElement) as HTMLElement;
    const area = rolagem === document.scrollingElement ? new DOMRect(0, 0, window.innerWidth, window.innerHeight) : rolagem.getBoundingClientRect();
    const fundoDaArea = getComputedStyle(rolagem).backgroundColor;
    const transparente = (cor: string) => cor === 'transparent' || /rgba\(.*,\s*0\)$/.test(cor);
    const escondido = (estilo: CSSStyleDeclaration) => estilo.display === 'none' || estilo.visibility === 'hidden' || estilo.opacity === '0' || estilo.position === 'fixed';
    const quem = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''} ${(el.textContent ?? '').trim().slice(0, 40)}`;

    // 1. A base desenhada (recortada pelas caixas que cortam o que passa delas).
    if (rolagem.scrollHeight <= rolagem.clientHeight + 1) {
      let base = -Infinity;
      const visitar = (el: HTMLElement, recorteDeBaixo: number) => {
        const estilo = getComputedStyle(el);
        if (escondido(estilo)) return;
        const r = el.getBoundingClientRect();
        const corta = estilo.overflowY !== 'visible';
        const recorte = corta ? Math.min(recorteDeBaixo, r.bottom) : recorteDeBaixo;
        if (r.width > 0 && r.height > 0) {
          const midia = ['IMG', 'SVG', 'CANVAS', 'VIDEO', 'INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName.toUpperCase());
          const borda = ['top', 'right', 'bottom', 'left'].some((l) => parseFloat(estilo.getPropertyValue(`border-${l}-width`)) > 0 && !transparente(estilo.getPropertyValue(`border-${l}-color`)));
          const fundo = !transparente(estilo.backgroundColor) && estilo.backgroundColor !== fundoDaArea;
          // Linha de colunas livres (`data-colunas-livres`, regra de 15/12: o item fica com a altura do conteúdo e a sobra fica no
          // fim da coluna, nunca dentro do item): a própria linha é a área de trabalho e vale até onde ela vai.
          const livres = el.hasAttribute('data-colunas-livres');
          if (midia || borda || fundo || livres) base = Math.max(base, Math.min(r.bottom, recorteDeBaixo));
          for (const no of Array.from(el.childNodes)) {
            if (no.nodeType !== Node.TEXT_NODE || !no.textContent?.trim()) continue;
            const trecho = document.createRange();
            trecho.selectNodeContents(no);
            const t = trecho.getBoundingClientRect();
            if (t.width > 0 && t.height > 0) base = Math.max(base, Math.min(t.bottom, recorte));
          }
        }
        for (const filho of Array.from(el.children) as HTMLElement[]) visitar(filho, recorte);
      };
      for (const filho of Array.from(rolagem.children) as HTMLElement[]) visitar(filho, area.bottom);
      const sobra = Math.round(area.bottom - base);
      if (sobra > sobraNaBase) falhas.push(`a área de trabalho acaba ${sobra} px antes da base da janela (a página não rola)`);
    }

    // 2 e 3. As caixas com rolagem própria (fora a principal) que rolam.
    for (const el of comRolagem) {
      if (el === rolagem || escondido(getComputedStyle(el))) continue;
      const r = el.getBoundingClientRect();
      if (r.right <= direitaDoMenu + 1 || r.width === 0 || r.height === 0) continue;
      if (el.scrollHeight <= el.clientHeight + 1) continue;
      const folga = Math.round(window.innerHeight - r.bottom);
      if (folga > sobraNaBase) falhas.push(`${quem(el)}: rola por dentro (${el.scrollHeight} px em ${el.clientHeight}) e acaba ${folga} px antes da base da janela`);
      // O pseudo-elemento da barra só vale no próprio elemento que rola: um ancestral com o atributo não a afina.
      if (!el.hasAttribute('data-rolagem-fina')) falhas.push(`${quem(el)}: rola por dentro com a barra nativa (sem data-rolagem-fina)`);
    }
    return falhas;
  }, { sobraNaBase: SOBRA_NA_BASE });
}
