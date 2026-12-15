import type { Page } from '@playwright/test';

/**
 * Terceira medida do teste-guarda "sem faixa vazia" (09/12): colunas lado a lado que terminam antes da base da linha. A
 * segunda medida (`faixas.ts`) só olha a parte VISÍVEL da área (sem rolar) e exige que a faixa atravesse 60% da altura dela:
 * a faixa embaixo de uma coluna que acaba cedo fica no fim da página, abaixo da dobra, e é mais baixa que isso (a Marca em
 * 1920×1080 e 2560×1080 passava com a coluna da esquerda e a do meio acabando centenas de px antes da prévia).
 *
 * Aqui se mede a página INTEIRA (rolada ou não): todo contêiner largo e alto da área cujos filhos formam colunas lado a lado
 * (agrupados pela posição na horizontal, o que pega tanto a linha flex quanto a alvenaria com `position: absolute`). Em cada
 * coluna, a base da última peça desenhada (texto, campo, imagem, caixa com borda ou fundo) não pode ficar mais de
 * `SOBRA_MAXIMA_NA_BASE` px acima da base do contêiner (descontados o recuo e a borda dele).
 * - Grade (linhas alinhadas: cada filho começa na mesma altura de um filho das outras colunas e alguma coluna tem dois ou
 *   mais) fica de fora: a última linha incompleta de uma lista não é coluna que acaba cedo.
 * - Peça `position: fixed`, escondida ou transparente não conta; o que um ancestral com `overflow` escondido corta, também não.
 * - Coluna que gruda ao rolar (`position: sticky` nela ou num invólucro até 3 níveis abaixo, mais baixa que a janela: índice
 *   "Nesta página", prévia fixa dos editores) fica de fora: ela acompanha a rolagem até a base do contêiner, então nunca
 *   deixa faixa vazia na tela; medida com a página no topo, pareceria acabar cedo.
 * - Contêiner marcado `data-colunas-livres` (15/12, regra do Gustavo: "a diferença de altura entre as colunas fica no fim da
 *   coluna, nunca espalhada entre os cartões") fica de fora: colunas de cartões com o vão fixo (Aparência e preferências,
 *   Marca, Contato, ficha do aluno) podem acabar em alturas diferentes. O que se cobra delas é o vão padrão entre os cartões
 *   e a estabilidade (`e2e/layoutEstavel.ts`, `layout-estavel.spec.ts`), não que terminem juntas.
 */
export const SOBRA_MAXIMA_NA_BASE = 24;
/** Contêiner que conta: pelo menos esta largura e esta altura (abaixo disso é linha de controles, não colunas). */
export const CONTEINER_MINIMO = { largura: 480, altura: 240 } as const;
/** Cada coluna tem pelo menos esta largura (ícone, botão ou rótulo ao lado de um bloco não é coluna). */
export const COLUNA_MINIMA = 200;

export interface ColunaQueAcabaCedo {
  /** Quem é o contêiner (marca, testID e o começo do texto). */
  conteiner: string;
  /** Distância da borda esquerda da área até a coluna. */
  esquerda: number;
  largura: number;
  /** Quanto falta da base da última peça da coluna até a base do contêiner. */
  sobra: number;
}

/** `raiz`: seletor de uma folha ou modal aberto; mede a rolagem de dentro dele (ou ele mesmo) em vez da página. */
export async function medirColunasQueAcabamCedo(page: Page, raiz?: string): Promise<ColunaQueAcabaCedo[]> {
  return page.evaluate(({ sobraMaxima, conteinerMinimo, colunaMinima, raiz }) => {
    const menu = document.querySelector('[role="menubar"]') as HTMLElement | null;
    let direitaDoMenu = 0;
    if (menu) {
      let el: HTMLElement = menu;
      while (el.parentElement && el.parentElement !== document.body && el.parentElement.getBoundingClientRect().width < 420) el = el.parentElement;
      direitaDoMenu = el.getBoundingClientRect().right;
    }
    // A mesma rolagem principal do `medirSobra` e do `medirFaixasInternas`.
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
    if (!rolagem) return [];
    const area = rolagem.getBoundingClientRect();
    const fundoDaArea = getComputedStyle(rolagem).backgroundColor;
    const transparente = (cor: string) => cor === 'transparent' || /rgba\(.*,\s*0\)$/.test(cor);
    const escondido = (estilo: CSSStyleDeclaration) => estilo.display === 'none' || estilo.visibility === 'hidden' || estilo.opacity === '0' || estilo.position === 'fixed';
    type Caixa = { left: number; right: number; top: number; bottom: number };
    const quem = (el: Element) => `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''} ${(el.textContent ?? '').trim().slice(0, 40)}`;

    /** A base da última peça desenhada dentro de `el` (ele incluído), recortada pelos ancestrais com `overflow` escondido. */
    const baseDesenhada = (raiz: HTMLElement): number => {
      let base = -Infinity;
      const visitar = (el: HTMLElement, recorte: Caixa) => {
        const estilo = getComputedStyle(el);
        if (escondido(estilo)) return;
        const r = el.getBoundingClientRect();
        const corta = estilo.overflowX !== 'visible' || estilo.overflowY !== 'visible';
        const recorteDosFilhos = corta ? { left: Math.max(recorte.left, r.left), right: Math.min(recorte.right, r.right), top: Math.max(recorte.top, r.top), bottom: Math.min(recorte.bottom, r.bottom) } : recorte;
        const marcar = (c: Caixa, rec: Caixa) => {
          const fundo = Math.min(c.bottom, rec.bottom);
          if (Math.min(c.right, rec.right) - Math.max(c.left, rec.left) > 0 && fundo - Math.max(c.top, rec.top) > 0) base = Math.max(base, fundo);
        };
        if (r.width > 0 && r.height > 0) {
          const midia = ['IMG', 'SVG', 'CANVAS', 'VIDEO', 'INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName.toUpperCase());
          const borda = ['top', 'right', 'bottom', 'left'].some((l) => parseFloat(estilo.getPropertyValue(`border-${l}-width`)) > 0 && !transparente(estilo.getPropertyValue(`border-${l}-color`)));
          const fundo = !transparente(estilo.backgroundColor) && estilo.backgroundColor !== fundoDaArea;
          if (midia || borda || fundo) marcar(r, recorte);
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
      visitar(raiz, { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity });
      return base;
    };

    const achadas: { conteiner: string; esquerda: number; largura: number; sobra: number }[] = [];
    const visitar = (el: HTMLElement) => {
      const estilo = getComputedStyle(el);
      if (escondido(estilo)) return;
      const r = el.getBoundingClientRect();
      if (r.width >= conteinerMinimo.largura && r.height >= conteinerMinimo.altura && !el.hasAttribute('data-colunas-livres')) {
        const filhos = (Array.from(el.children) as HTMLElement[]).filter((f) => {
          const ef = getComputedStyle(f);
          const rf = f.getBoundingClientRect();
          return !escondido(ef) && rf.width > 0 && rf.height > 0;
        });
        // Colunas: filhos que se sobrepõem na horizontal são a mesma coluna.
        const grupos: { left: number; right: number; filhos: HTMLElement[] }[] = [];
        for (const f of filhos.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)) {
          const rf = f.getBoundingClientRect();
          const g = grupos.find((x) => rf.left < x.right - 1 && rf.right > x.left + 1);
          if (g) { g.left = Math.min(g.left, rf.left); g.right = Math.max(g.right, rf.right); g.filhos.push(f); } else grupos.push({ left: rf.left, right: rf.right, filhos: [f] });
        }
        const gruda = (f: HTMLElement, nivel = 0): boolean => {
          if (getComputedStyle(f).position === 'sticky' && f.getBoundingClientRect().height <= window.innerHeight) return true;
          return nivel < 3 && (Array.from(f.children) as HTMLElement[]).some((filho) => gruda(filho, nivel + 1));
        };
        const colunas = grupos.filter((g) => g.right - g.left >= colunaMinima);
        if (colunas.length >= 2) {
          const topos = colunas.map((g) => g.filhos.map((f) => f.getBoundingClientRect().top));
          // A última linha incompleta (o topo mais baixo da coluna, que as colunas já terminadas não têm) não desfaz a grade.
          const ultimaLinha = (t: number, i: number, outros: number[]) => t === Math.max(...topos[i]) && Math.max(...outros) < t - 2;
          const alinhado = (t: number, i: number) =>
            topos.every((outros, j) => j === i || outros.some((u) => Math.abs(u - t) <= 2) || ultimaLinha(t, i, outros));
          const grade = colunas.some((g) => g.filhos.length >= 2) && topos.every((ts, i) => ts.every((t) => alinhado(t, i)));
          if (!grade) {
            const fim = r.bottom - parseFloat(estilo.paddingBottom) - parseFloat(estilo.borderBottomWidth);
            for (const g of colunas) {
              if (g.filhos.some((f) => gruda(f))) continue;
              const base = Math.max(...g.filhos.map(baseDesenhada));
              if (!Number.isFinite(base)) continue;
              const sobra = Math.round(fim - base);
              if (sobra > sobraMaxima) achadas.push({ conteiner: quem(el), esquerda: Math.round(g.left - area.left), largura: Math.round(g.right - g.left), sobra });
            }
          }
        }
      }
      for (const filho of Array.from(el.children) as HTMLElement[]) visitar(filho);
    };
    visitar(rolagem);
    return achadas;
  }, { sobraMaxima: SOBRA_MAXIMA_NA_BASE, conteinerMinimo: CONTEINER_MINIMO, colunaMinima: COLUNA_MINIMA, raiz: raiz ?? null });
}
