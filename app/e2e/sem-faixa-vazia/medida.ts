import type { Page } from '@playwright/test';

/**
 * Medida do teste-guarda "sem faixa vazia": a distância do que a tela desenha (texto, campo, imagem, cartão com borda ou
 * fundo) às duas bordas da área de conteúdo, a que sobra ao lado do menu. A área é a da rolagem principal da tela (a
 * coluna cheia à direita do menu, sem a barra de rolagem). Fica de fora o que é `position: fixed` (aviso, botão de voltar
 * ao topo, painel do menu), o que está escondido, o fundo da própria área e as faixas de fundo ou borda que já ocupam 90%
 * da área (barra de ações, cabeçalho): elas não provam que o conteúdo ocupa a área, só o que há dentro delas conta, mas
 * o padding e a borda delas (somados, se aninhadas) valem como parte do conteúdo que chega ao fim do cartão.
 */
export interface MedidaDeSobra {
  /** Quanto falta, da borda esquerda da área, até o que se desenha mais à esquerda. */
  esquerda: number;
  /** Quanto falta, do que se desenha mais à direita, até a borda direita da área. */
  direita: number;
  /** Largura da área de conteúdo. */
  area: number;
  /** Quantos elementos entraram na conta (zero = a tela não desenhou nada). */
  elementos: number;
  /** Depuração: o que se desenha mais à direita (marca, texto e testID), para achar quem segura a sobra. */
  maisADireita: string;
}

/** Respiro lateral padrão da `Tela` (`respiroLateralDaTela`): 16 px, 48 px na faixa ultralarga (área de 2400 px ou mais). */
export const respiroPadrao = (larguraDaArea: number): number => (larguraDaArea >= 2400 ? 48 : 16);

/** Folga sobre o respiro antes de a sobra valer como falha (pedido de 07/12: respiro padrão + 16 px). */
export const FOLGA_DA_SOBRA = 16;

export const limiteDeSobra = (larguraDaArea: number): number => respiroPadrao(larguraDaArea) + FOLGA_DA_SOBRA;

export async function medirSobra(page: Page): Promise<MedidaDeSobra | null> {
  return page.evaluate(() => {
    const largura = document.documentElement.clientWidth;
    const menu = document.querySelector('[role="menubar"]') as HTMLElement | null;
    let direitaDoMenu = 0;
    if (menu) {
      let el: HTMLElement = menu;
      while (el.parentElement && el.parentElement !== document.body && el.parentElement.getBoundingClientRect().width < 420) el = el.parentElement;
      direitaDoMenu = el.getBoundingClientRect().right;
    }
    // A rolagem principal: a mais larga com `overflow-y` de rolagem à direita do menu.
    let rolagem: HTMLElement | null = null;
    for (const el of Array.from(document.querySelectorAll('div')) as HTMLElement[]) {
      const estilo = getComputedStyle(el);
      if (estilo.overflowY !== 'auto' && estilo.overflowY !== 'scroll') continue;
      const r = el.getBoundingClientRect();
      if (r.left < direitaDoMenu - 2 || r.width < 300) continue;
      if (!rolagem || r.width > rolagem.getBoundingClientRect().width + 1) rolagem = el;
    }
    const caixa = rolagem?.getBoundingClientRect();
    const areaEsq = caixa ? caixa.left : direitaDoMenu;
    const areaDir = caixa && rolagem ? caixa.left + rolagem.clientWidth : largura;
    const raiz: HTMLElement = rolagem ?? document.body;
    const fundoDaArea = getComputedStyle(raiz).backgroundColor;
    let menorEsq = Infinity;
    let maiorDir = -Infinity;
    let elementos = 0;
    let culpado = '';
    const quem = (el: Element, texto = '') => `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''}${el.getAttribute('role') ? `{${el.getAttribute('role')}}` : ''} ${texto.trim().slice(0, 40)}`;
    const transparente = (cor: string) => cor === 'transparent' || /rgba\(.*,\s*0\)$/.test(cor);
    // Padding e borda dos cartões e faixas largos (≥ 90% da área) em volta do que se está contando: o texto que vai até o
    // fim do cartão desenha o cartão até a borda dele, não deixa o padding como sobra.
    const conta = (esq: number, dir: number, ajusteEsq = 0, ajusteDir = 0, quemE = '') => {
      const e = Math.max(esq - ajusteEsq, areaEsq);
      const d = Math.min(dir + ajusteDir, areaDir);
      if (d - e < 1) return;
      menorEsq = Math.min(menorEsq, e);
      if (d > maiorDir) culpado = quemE;
      maiorDir = Math.max(maiorDir, d);
      elementos += 1;
    };
    const visitar = (el: HTMLElement, ajusteEsq = 0, ajusteDir = 0, emCartao = false) => {
      const estilo = getComputedStyle(el);
      if (estilo.display === 'none' || estilo.visibility === 'hidden' || estilo.opacity === '0' || estilo.position === 'fixed') return;
      const r = el.getBoundingClientRect();
      const visivel = r.width > 0 && r.height > 0;
      if (visivel && r.right <= areaEsq + 1) return; // inteiro à esquerda da área: o menu
      if (visivel && r.right > areaEsq && r.left < areaDir) {
        const tag = el.tagName;
        const midia = ['IMG', 'SVG', 'CANVAS', 'VIDEO', 'INPUT', 'TEXTAREA', 'SELECT'].includes(tag.toUpperCase());
        const borda = ['Top', 'Right', 'Bottom', 'Left'].some((l) => parseFloat(estilo.getPropertyValue(`border-${l.toLowerCase()}-width`)) > 0
          && !transparente(estilo.getPropertyValue(`border-${l.toLowerCase()}-color`)));
        const fundo = !transparente(estilo.backgroundColor) && estilo.backgroundColor !== fundoDaArea;
        // Faixa de fundo ou cartão que já ocupa quase a área toda (barra de ações, cabeçalho, cartão de uma coluna só) não prova que
        // o conteúdo ocupa a área: o que importa é o que há dentro dele, medido pelos textos, campos e caixas menores.
        const larga = r.width >= 0.9 * (areaDir - areaEsq);
        if (midia || ((borda || fundo) && !larga)) conta(r.left, r.right, ajusteEsq, ajusteDir, quem(el, el.textContent ?? ''));
        // Dentro de um cartão largo, o recuo de qualquer caixa larga (mesmo sem borda nem fundo: o miolo do cartão) também é do cartão.
        if (larga && ((borda || fundo) || emCartao)) {
          emCartao = true;
          const lado = (l: string) => parseFloat(estilo.getPropertyValue(`padding-${l}`)) + parseFloat(estilo.getPropertyValue(`border-${l}-width`));
          ajusteEsq += lado('left');
          ajusteDir += lado('right');
        }
        for (const no of Array.from(el.childNodes)) {
          if (no.nodeType !== Node.TEXT_NODE || !no.textContent?.trim()) continue;
          const faixa = document.createRange();
          faixa.selectNodeContents(no);
          const t = faixa.getBoundingClientRect();
          if (t.width > 0 && t.height > 0) conta(t.left, t.right, ajusteEsq, ajusteDir, quem(el, no.textContent ?? ''));
        }
      }
      for (const filho of Array.from(el.children) as HTMLElement[]) visitar(filho, ajusteEsq, ajusteDir, emCartao);
    };
    // Sem rolagem principal (lista virtualizada) a área vai do menu à janela; o menu, inteiro à esquerda, fica de fora.
    visitar(raiz);
    if (!Number.isFinite(menorEsq)) return null;
    return { esquerda: Math.round(menorEsq - areaEsq), direita: Math.round(areaDir - maiorDir), area: Math.round(areaDir - areaEsq), elementos, maisADireita: culpado };
  });
}

/**
 * Se algo da tela vaza para o lado: a página ou a rolagem principal (a mais larga à direita do menu) com rolagem horizontal.
 * Vale em qualquer resolução, também onde a sobra não é medida; devolve o texto da falha ou `null`.
 */
export async function vazaParaOLado(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) return `a página rola na horizontal (${doc.scrollWidth} px em ${doc.clientWidth} px)`;
    for (const el of Array.from(document.querySelectorAll('div')) as HTMLElement[]) {
      const estilo = getComputedStyle(el);
      if (estilo.overflowY !== 'auto' && estilo.overflowY !== 'scroll') continue;
      if (el.getBoundingClientRect().width < 300) continue;
      if (el.scrollWidth > el.clientWidth + 1) return `uma área de rolagem vaza para o lado (${el.scrollWidth} px em ${el.clientWidth} px)`;
    }
    return null;
  });
}
