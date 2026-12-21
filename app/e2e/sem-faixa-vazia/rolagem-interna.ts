import type { Page } from '@playwright/test';

import { SOBRA_NA_BASE } from './base-da-janela';

/**
 * Sexta medida do teste-guarda (15/12, "rolagem interna desnecessária"), em todas as rotas, com a página no topo: nenhuma
 * caixa com rolagem vertical própria (fora a rolagem principal) rola por dentro acabando antes da base da janela. Pega a
 * lista de altura fixa pequena que corta o conteúdo havendo espaço (as Tags dos alunos com 2,5 de 5 tags visíveis): se o
 * conteúdo caberia até a base, a caixa não devia rolar; se não caberia, ela vai até a base antes de rolar. É a regra 2 de
 * `base-da-janela.ts` (só das rotas com `ateABase`) para todas. Popover, balão e folha em portal ficam de fora (`fixed`).
 * Também ficam de fora, como na terceira medida (`colunas.ts`): a caixa dentro de uma coluna que gruda ao rolar
 * (`position: sticky` nela ou num ancestral até a rolagem principal: o índice e as perguntas da Ajuda, que terminam junto
 * com o centro por decisão de 11/12, e a lista dos Contratos da ficha) e a marcada `data-rolagem-na-altura-do-vizinho`
 * (altura presa a uma peça ao lado por decisão de tela: a tabela das datas na altura do gráfico da Evolução, 15/12).
 * Devolve as falhas em texto (vazio = passou).
 */
export async function medirRolagemInterna(page: Page): Promise<string[]> {
  return page.evaluate(({ sobraNaBase }) => {
    const menu = document.querySelector('[role="menubar"]') as HTMLElement | null;
    let direitaDoMenu = 0;
    if (menu) {
      let el: HTMLElement = menu;
      while (el.parentElement && el.parentElement !== document.body && el.parentElement.getBoundingClientRect().width < 420) el = el.parentElement;
      direitaDoMenu = el.getBoundingClientRect().right;
    }
    const comRolagem = (Array.from(document.querySelectorAll('div')) as HTMLElement[]).filter((el) => /^(auto|scroll)$/.test(getComputedStyle(el).overflowY));
    // A mesma rolagem principal das outras medidas: a mais larga com rolagem vertical à direita do menu.
    let principal: HTMLElement | null = null;
    for (const el of comRolagem) {
      const r = el.getBoundingClientRect();
      if (r.left < direitaDoMenu - 2 || r.width < 300) continue;
      if (!principal || r.width > principal.getBoundingClientRect().width + 1) principal = el;
    }
    const fora = (el: HTMLElement) => {
      for (let p: HTMLElement | null = el; p; p = p.parentElement) {
        const e = getComputedStyle(p);
        if (e.display === 'none' || e.visibility === 'hidden' || e.opacity === '0' || e.position === 'fixed') return true;
      }
      return false;
    };
    const presaDeProposito = (el: HTMLElement) => {
      if (el.closest('[data-rolagem-na-altura-do-vizinho]')) return true;
      for (let p: HTMLElement | null = el; p && p !== principal; p = p.parentElement) {
        if (getComputedStyle(p).position === 'sticky' && p.getBoundingClientRect().height <= window.innerHeight) return true;
      }
      return false;
    };
    const quem = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''} ${(el.textContent ?? '').trim().slice(0, 40)}`;
    const falhas: string[] = [];
    for (const el of comRolagem) {
      if (el === principal || el.scrollHeight <= el.clientHeight + 1) continue;
      const r = el.getBoundingClientRect();
      if (r.right <= direitaDoMenu + 1 || r.width === 0 || r.height === 0 || r.top >= window.innerHeight || fora(el)) continue;
      const folga = Math.round(window.innerHeight - r.bottom);
      if (folga <= sobraNaBase || presaDeProposito(el)) continue;
      const caberia = r.top + el.scrollHeight <= window.innerHeight;
      falhas.push(`${quem(el)}: rola por dentro (${el.scrollHeight} px em ${el.clientHeight}) e acaba ${folga} px antes da base da janela${caberia ? ' (o conteúdo caberia)' : ''}`);
    }
    return falhas;
  }, { sobraNaBase: SOBRA_NA_BASE });
}
