import type { Page } from '@playwright/test';

/**
 * Quarta medida do teste-guarda "sem faixa vazia" (15/12, "área vazia interna"): a área vazia embaixo do conteúdo DENTRO
 * de um cartão. As outras medidas não a enxergam: um cartão esticado até a base da coluna (para as colunas terminarem
 * juntas) tem borda e fundo até embaixo, então a coluna "termina" na base e nenhuma faixa aparece, mas dentro dele sobra
 * um vão sem nada. Para cada cartão do seletor: borda de baixo menos o fim do último texto, ícone ou controle (a folha mais
 * baixa da árvore, com o SVG inteiro como uma folha). O recuo do cartão (~20) e o da última linha entram na conta.
 * Generalizada da medida do Início do aluno (27/11), que usa o mesmo limite.
 */
export const VAZIO_MAXIMO_NO_CARTAO = 48;

export interface VazioNoCartao {
  vazio: number;
  /** O começo do texto do cartão, para a mensagem do teste. */
  cartao: string;
}

/** `seletor`: os cartões a medir (ex.: `[data-testid^="preferencias-"] [data-testid="cartao"]`). Devolve o pior. */
export async function maiorVazioNosCartoes(page: Page, seletor: string): Promise<VazioNoCartao> {
  return page.evaluate((sel) => {
    const cartoes = [...document.querySelectorAll<HTMLElement>(sel)];
    let pior = { vazio: 0, cartao: '' };
    for (const cartao of cartoes) {
      const caixa = cartao.getBoundingClientRect();
      if (caixa.height < 1) continue;
      let fim = caixa.top;
      const fundoDoCartao = getComputedStyle(cartao).backgroundColor;
      const transparente = (cor: string) => cor === 'transparent' || /rgba\(.*,\s*0\)$/.test(cor);
      const desenhada = (el: Element) => {
        const e = getComputedStyle(el);
        const borda = ['top', 'right', 'bottom', 'left'].some((l) => parseFloat(e.getPropertyValue(`border-${l}-width`)) > 0 && !transparente(e.getPropertyValue(`border-${l}-color`)));
        return borda || (!transparente(e.backgroundColor) && e.backgroundColor !== fundoDoCartao);
      };
      const folhas = [...cartao.querySelectorAll<Element>('*')].filter((el) => el.tagName.toLowerCase() === 'svg' || (el.children.length === 0 && !el.closest('svg')) || desenhada(el));
      for (const el of folhas) {
        const r = el.getBoundingClientRect();
        if (r.height > 0 && r.width > 0) fim = Math.max(fim, r.bottom);
      }
      const vazio = caixa.bottom - fim;
      if (vazio > pior.vazio) pior = { vazio, cartao: (cartao.textContent ?? '').slice(0, 40) };
    }
    return pior;
  }, seletor);
}
