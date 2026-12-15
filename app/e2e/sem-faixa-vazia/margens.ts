import type { Page } from '@playwright/test';

import { respiroPadrao } from './medida';

/** Folga, em px, abaixo do respiro (arredondamento e o anel de foco). */
export const FOLGA_DA_MARGEM = 2;

/**
 * Sétima medida do teste-guarda (15/12, mobilidade em edição: "a página perdeu a margem esquerda: título, Sobre o modelo,
 * Seções… começam colados na borda"): o conteúdo da tela respeita o respiro lateral padrão (`respiroPadrao`) nas duas bordas
 * da área. Mede pela moldura da tela, não pelo que se desenha (faixas de fundo de borda a borda são de propósito): à esquerda,
 * onde começa o título da tela (`h1`); à direita, a borda do conteúdo da caixa que segura o título e já ocupa quase a área
 * inteira (a coluna da `Tela`), descontado o recuo dela. Tela sem `h1` fica de fora. Devolve o texto da falha ou `null`.
 */
export async function invadeAMargem(page: Page): Promise<string | null> {
  const m = await page.evaluate(() => {
    const titulo = Array.from(document.querySelectorAll('h1')).find((h) => { const r = h.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    if (!titulo) return null;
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
      if (r.left < direitaDoMenu - 2 || r.width < 300 || !el.contains(titulo)) continue;
      if (!rolagem || r.width > rolagem.getBoundingClientRect().width + 1) rolagem = el;
    }
    if (!rolagem) return null;
    const caixa = rolagem.getBoundingClientRect();
    const esq = caixa.left;
    const dir = caixa.left + rolagem.clientWidth;
    // A coluna da tela: entre os ancestrais do título com ao menos 80% da área (a `Tela` e as molduras dela), a borda de
    // conteúdo mais à esquerda, descontados recuo e borda: é até onde o conteúdo vai à direita.
    let fimDoConteudo = dir;
    for (let el = titulo.parentElement; el && el !== rolagem; el = el.parentElement) {
      const r = el.getBoundingClientRect();
      if (r.width < 0.8 * (dir - esq)) continue;
      const estilo = getComputedStyle(el);
      fimDoConteudo = Math.min(fimDoConteudo, r.right - parseFloat(estilo.paddingRight) - parseFloat(estilo.borderRightWidth));
    }
    return { area: Math.round(dir - esq), esquerda: Math.round(titulo.getBoundingClientRect().left - esq), direita: Math.round(dir - fimDoConteudo) };
  });
  if (!m) return null;
  const minimo = respiroPadrao(m.area) - FOLGA_DA_MARGEM;
  const lados = [m.esquerda < minimo ? `${m.esquerda} px à esquerda` : null, m.direita < minimo ? `${m.direita} px à direita` : null].filter(Boolean);
  return lados.length ? `conteúdo colado na borda: ${lados.join(' e ')} (margem padrão de ${respiroPadrao(m.area)} px)` : null;
}
