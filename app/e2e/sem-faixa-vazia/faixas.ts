import type { Page } from '@playwright/test';

/**
 * Segunda medida do teste-guarda "sem faixa vazia" (08/12): faixas vazias POR DENTRO da área de conteúdo. A primeira medida
 * (`medirSobra`) só enxerga a distância do conteúdo às duas bordas da área; uma coluna larga com o conteúdo estreito no meio
 * (a prévia do editor de questionário em 3440 px) ou colunas que acabam cedo, com o resto da tela vazio embaixo de só algumas
 * (o Início em 3440×1440), passavam por ela. Aqui a área visível vira uma grade de células de 8 px; cada texto, campo, imagem e
 * caixa com borda ou fundo marca as células que cobre, e procura-se o maior retângulo sem nada.
 *
 * - Caixa ALTA (metade da altura visível ou mais) não marca nada: é superfície (coluna, cartão comprido, tabela), e o que
 *   conta é o que há dentro dela. É o que faz a coluna da prévia, que tem fundo próprio, não esconder a faixa ao lado do conteúdo.
 * - Faixa = retângulo vazio com `LARGURA_MINIMA_DA_FAIXA` px ou mais de largura e `ALTURA_MINIMA_DA_FAIXA` da altura visível.
 * - Coluna marcada `data-coluna-que-gruda` (15/12, a lista dos Contratos da ficha): a trilha dela até a base da linha conta como
 *   ocupada, porque ela acompanha a rolagem e nunca deixa a faixa na tela (como as colunas que grudam em `colunas.ts`).
 * - O vazio que ocupa quase a largura toda (`FIM_DA_PAGINA`) é a página que acabou (lista curta), não uma faixa: fica de fora.
 *   Também quando as colunas acabam a poucos px uma da outra (até `TOLERANCIA_DO_FIM`, 15/12): com o vão fixo entre os
 *   cartões, a diferença fica no fim da coluna (regra do Gustavo) e o vazio embaixo da que acaba antes só parecia mais alto.
 */
export interface FaixaInterna {
  /** Distância da borda esquerda da área até a faixa. */
  esquerda: number;
  largura: number;
  /** Distância do topo da área visível até a faixa. */
  topo: number;
  altura: number;
}

export interface MedidaDeFaixas {
  faixas: FaixaInterna[];
  /** Largura e altura da área visível medida. */
  area: number;
  altura: number;
}

/** Vão entre colunas (24 a 48) e respiro lateral (16 a 48) nunca chegam a isto. */
export const LARGURA_MINIMA_DA_FAIXA = 96;
/** A faixa tem de atravessar esta fração da altura visível (o cabeçalho e a barra de ações ficam com o resto). */
export const ALTURA_MINIMA_DA_FAIXA = 0.6;
/** Vazio com esta fração da largura da área, ou mais, é a página que acabou, não uma faixa. */
export const FIM_DA_PAGINA = 0.8;
/** Colunas que acabam até esta distância uma da outra ainda são "a página que acabou" (o vazio embaixo de todas). */
export const TOLERANCIA_DO_FIM = 48;

/** `raiz`: seletor de uma folha ou modal aberto; a área passa a ser a rolagem de dentro dele (ou ele mesmo). */
export async function medirFaixasInternas(page: Page, raiz?: string): Promise<MedidaDeFaixas | null> {
  return page.evaluate(({ larguraMinima, alturaMinima, fimDaPagina, toleranciaDoFim, raiz }) => {
    const CELULA = 8;
    const menu = document.querySelector('[role="menubar"]') as HTMLElement | null;
    let direitaDoMenu = 0;
    if (menu) {
      let el: HTMLElement = menu;
      while (el.parentElement && el.parentElement !== document.body && el.parentElement.getBoundingClientRect().width < 420) el = el.parentElement;
      direitaDoMenu = el.getBoundingClientRect().right;
    }
    // A mesma rolagem principal do `medirSobra`: a mais larga com rolagem vertical à direita do menu.
    let rolagem: HTMLElement | null = null;
    const dentro = raiz ? document.querySelector<HTMLElement>(raiz) : null;
    for (const el of Array.from((dentro ?? document).querySelectorAll('div')) as HTMLElement[]) {
      const estilo = getComputedStyle(el);
      if (estilo.overflowY !== 'auto' && estilo.overflowY !== 'scroll') continue;
      const r = el.getBoundingClientRect();
      if ((!dentro && r.left < direitaDoMenu - 2) || r.width < 300) continue;
      if (!rolagem || r.width > rolagem.getBoundingClientRect().width + 1) rolagem = el;
    }
    rolagem ??= dentro;
    if (!rolagem) return null;
    const caixa = rolagem.getBoundingClientRect();
    const esq = caixa.left;
    const dir = caixa.left + rolagem.clientWidth;
    const topo = Math.max(0, caixa.top);
    const base = Math.min(window.innerHeight, caixa.bottom);
    const colunas = Math.floor((dir - esq) / CELULA);
    const linhas = Math.floor((base - topo) / CELULA);
    if (colunas < 1 || linhas < 1) return null;
    const ocupada = new Uint8Array(colunas * linhas);
    const fundoDaArea = getComputedStyle(rolagem).backgroundColor;
    const transparente = (cor: string) => cor === 'transparent' || /rgba\(.*,\s*0\)$/.test(cor);
    type Caixa = { left: number; right: number; top: number; bottom: number };
    const marcar = (bruto: Caixa, recorte: Caixa) => {
      // O que um ancestral com `overflow` escondido recorta não aparece na tela: só conta a parte visível (08/12, miniatura
      // da folha A4 recortada em 4:3 que marcava células abaixo do cartão).
      const r = { left: Math.max(bruto.left, recorte.left), right: Math.min(bruto.right, recorte.right), top: Math.max(bruto.top, recorte.top), bottom: Math.min(bruto.bottom, recorte.bottom) };
      if (r.right <= r.left || r.bottom <= r.top) return;
      const c0 = Math.max(0, Math.floor((r.left - esq) / CELULA));
      const c1 = Math.min(colunas, Math.ceil((r.right - esq) / CELULA));
      const l0 = Math.max(0, Math.floor((r.top - topo) / CELULA));
      const l1 = Math.min(linhas, Math.ceil((r.bottom - topo) / CELULA));
      for (let l = l0; l < l1; l++) ocupada.fill(1, l * colunas + c0, l * colunas + Math.max(c0, c1));
    };
    const visitar = (el: HTMLElement, recorte: Caixa) => {
      const estilo = getComputedStyle(el);
      if (estilo.display === 'none' || estilo.visibility === 'hidden' || estilo.opacity === '0' || estilo.position === 'fixed') return;
      const r = el.getBoundingClientRect();
      // Coluna marcada `data-coluna-que-gruda` (15/12): acompanha a rolagem na lateral, então a trilha dela, do topo até a base da
      // linha que a contém, nunca fica vazia na tela; conta como ocupada. Só pelo marcador explícito (o limite não muda).
      if (el.hasAttribute('data-coluna-que-gruda') && el.parentElement) {
        const linha = el.parentElement.getBoundingClientRect();
        marcar({ left: r.left, right: r.right, top: r.top, bottom: linha.bottom }, recorte);
      }
      const recorta = estilo.overflowX !== 'visible' || estilo.overflowY !== 'visible';
      const recorteDosFilhos = recorta
        ? { left: Math.max(recorte.left, r.left), right: Math.min(recorte.right, r.right), top: Math.max(recorte.top, r.top), bottom: Math.min(recorte.bottom, r.bottom) }
        : recorte;
      if (r.width > 0 && r.height > 0 && r.right > esq && r.left < dir && r.bottom > topo && r.top < base) {
        const midia = ['IMG', 'SVG', 'CANVAS', 'VIDEO', 'INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName.toUpperCase());
        const borda = ['top', 'right', 'bottom', 'left'].some((l) => parseFloat(estilo.getPropertyValue(`border-${l}-width`)) > 0 && !transparente(estilo.getPropertyValue(`border-${l}-color`)));
        const fundo = !transparente(estilo.backgroundColor) && estilo.backgroundColor !== fundoDaArea;
        const alta = Math.min(r.bottom, base) - Math.max(r.top, topo) >= 0.5 * (base - topo);
        if (midia || ((borda || fundo) && !alta)) marcar(r, recorte);
        for (const no of Array.from(el.childNodes)) {
          if (no.nodeType !== Node.TEXT_NODE || !no.textContent?.trim()) continue;
          const trecho = document.createRange();
          trecho.selectNodeContents(no);
          const t = trecho.getBoundingClientRect();
          if (t.width > 0 && t.height > 0) marcar(t, recorteDosFilhos);
        }
      }
      for (const filho of Array.from(el.children) as HTMLElement[]) visitar(filho, recorteDosFilhos);
    };
    visitar(rolagem, { left: esq, right: dir, top: topo, bottom: base });
    // Maior retângulo vazio por linha (histograma das células vazias seguidas para cima): cada trecho de colunas com a altura
    // mínima vira candidato; ficam os mais largos de cada posição.
    const minLinhas = Math.ceil((alturaMinima * (base - topo)) / CELULA);
    const minColunas = Math.ceil(larguraMinima / CELULA);
    const altura = new Uint16Array(colunas);
    const achadas = new Map<string, { c0: number; c1: number; l1: number; h: number }>();
    for (let l = 0; l < linhas; l++) {
      for (let c = 0; c < colunas; c++) altura[c] = ocupada[l * colunas + c] ? 0 : altura[c] + 1;
      let inicio = -1;
      for (let c = 0; c <= colunas; c++) {
        const serve = c < colunas && altura[c] >= minLinhas;
        if (serve && inicio < 0) inicio = c;
        if (!serve && inicio >= 0) {
          if (c - inicio >= minColunas && (c - inicio) * CELULA < fimDaPagina * (dir - esq)) {
            let h = Infinity;
            for (let k = inicio; k < c; k++) h = Math.min(h, altura[k]);
            const chave = `${inicio}:${c}`;
            const antes = achadas.get(chave);
            if (!antes || h > antes.h) achadas.set(chave, { c0: inicio, c1: c, l1: l + 1, h });
          }
          inicio = -1;
        }
      }
    }
    // Trechos que se sobrepõem na horizontal são a mesma faixa: fica o mais largo.
    const ordenadas = [...achadas.values()].sort((a, b) => (b.c1 - b.c0) - (a.c1 - a.c0));
    const faixas: { c0: number; c1: number; l1: number; h: number }[] = [];
    // O vazio que, uns px mais abaixo (`toleranciaDoFim`), já atravessa quase a largura toda é o fim da página com colunas que
    // acabam em alturas um pouco diferentes, não uma faixa.
    const colunaVazia = (c: number, l0: number, l1: number) => { for (let l = l0; l < l1; l++) if (ocupada[l * colunas + c]) return false; return true; };
    const fimDaPaginaRagged = (f: { c0: number; c1: number; l1: number; h: number }) => {
      const l0 = f.l1 - f.h + Math.ceil(toleranciaDoFim / CELULA);
      if (l0 >= f.l1) return false;
      let a = f.c0; let b = f.c1;
      while (a > 0 && colunaVazia(a - 1, l0, f.l1)) a--;
      while (b < colunas && colunaVazia(b, l0, f.l1)) b++;
      return (b - a) * CELULA >= fimDaPagina * (dir - esq);
    };
    for (const f of ordenadas) if (!fimDaPaginaRagged(f) && !faixas.some((g) => f.c0 < g.c1 && f.c1 > g.c0)) faixas.push(f);
    faixas.sort((a, b) => a.c0 - b.c0);
    return {
      faixas: faixas.map((f) => ({ esquerda: f.c0 * CELULA, largura: (f.c1 - f.c0) * CELULA, topo: (f.l1 - f.h) * CELULA, altura: f.h * CELULA })),
      area: Math.round(dir - esq), altura: Math.round(base - topo),
    };
  }, { larguraMinima: LARGURA_MINIMA_DA_FAIXA, alturaMinima: ALTURA_MINIMA_DA_FAIXA, fimDaPagina: FIM_DA_PAGINA, toleranciaDoFim: TOLERANCIA_DO_FIM, raiz: raiz ?? null });
}
