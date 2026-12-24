import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Teste-guarda "layout estável" (15/12, pedido do Gustavo: Aparência e preferências piscava e os buracos entre os cartões
 * mudavam de tamanho). Três conferências para as telas de cartões em colunas:
 * - `conferirLayoutEstavel`: depois de assentar, nenhum cartão se mexe por ~2 s sem interação (posição e tamanho, 1 px).
 * - `conferirVaosEntreCartoes`: na mesma coluna, o espaço entre um cartão e o de baixo é o vão padrão (nunca a sobra da
 *   coluna espalhada entre eles: a diferença de altura entre as colunas fica no fim da coluna).
 * - `vigiarConsole`: guarda os avisos de `ResizeObserver loop` e os erros da página para o teste afirmar que não houve.
 */
export interface CaixaDoCartao { chave: string; left: number; top: number; width: number; height: number }

/**
 * `alvo`: o prefixo de um testID (`preferencias-`: cada elemento `[data-testid^="preferencias-"]`, a chave é o resto) ou, com
 * `css:` na frente, um seletor qualquer (a chave é o testID ou o começo do texto).
 */
const seletorDe = (alvo: string) => (alvo.startsWith('css:') ? alvo.slice(4) : `[data-testid^="${alvo}"]`);

/** As caixas dos elementos do `alvo`, sem os de altura 0. */
export async function lerCartoes(page: Page, alvo: string): Promise<CaixaDoCartao[]> {
  return page.evaluate(({ sel, prefixo }) => [...document.querySelectorAll<HTMLElement>(sel)]
    .map((el, i) => {
      const r = el.getBoundingClientRect();
      const chave = prefixo !== null ? el.dataset.testid!.slice(prefixo.length) : el.dataset.testid ?? `${i}:${(el.textContent ?? '').trim().slice(0, 25)}`;
      return { chave, left: r.left, top: r.top, width: r.width, height: r.height };
    })
    .filter((c) => c.height >= 1), { sel: seletorDe(alvo), prefixo: alvo.startsWith('css:') ? null : alvo });
}

const retrato = (cs: readonly CaixaDoCartao[]) => JSON.stringify(cs.map((c) => [c.chave, Math.round(c.left), Math.round(c.top), Math.round(c.width), Math.round(c.height)]));

/** Espera os cartões aparecerem (pelo menos `minimo`) e ficarem 500 ms parados (as medidas e os dados chegam em mais de um quadro). */
export async function esperarAssentar(page: Page, prefixo: string, minimo = 1) {
  let antes = '';
  let parado = 0;
  await expect.poll(async () => {
    const agora = await lerCartoes(page, prefixo);
    const r = retrato(agora);
    parado = agora.length >= minimo && r === antes ? parado + 1 : 0;
    antes = r;
    return parado >= 5;
  }, { timeout: 15_000, intervals: [100] }).toBe(true);
}

/**
 * `boundingBox()` de quem já parou: duas leituras iguais com 100 ms entre elas. Medir logo depois de abrir ou tocar pega a
 * página ainda rolando para o topo ou a grade ainda em 1 coluna, e posições lidas uma a uma assim não se comparam.
 */
export async function caixaParada(alvo: Locator) {
  let caixa: Awaited<ReturnType<Locator['boundingBox']>> = null;
  let antes: string | undefined;
  await expect.poll(async () => {
    caixa = await alvo.boundingBox();
    const agora = JSON.stringify(caixa);
    const parou = agora === antes;
    antes = agora;
    return parou;
  }, { intervals: [100] }).toBe(true);
  return caixa as Awaited<ReturnType<Locator['boundingBox']>>;
}

/** Amostra as caixas a cada 100 ms por `ms` e falha se algum cartão se mexeu (posição ou tamanho, 1 px ou mais). */
export async function conferirLayoutEstavel(page: Page, prefixo: string, ms = 2000) {
  const mexeram = await page.evaluate(async ({ sel, ms }) => {
    const ler = () => new Map([...document.querySelectorAll<HTMLElement>(sel)].map((el, i) => {
      const r = el.getBoundingClientRect();
      return [el.dataset.testid ?? `${i}:${(el.textContent ?? '').trim().slice(0, 25)}`, [r.left, r.top, r.width, r.height]] as const;
    }));
    const inicio = ler();
    const achados = new Set<string>();
    for (let t = 0; t < ms; t += 100) {
      await new Promise((r) => setTimeout(r, 100));
      const agora = ler();
      for (const [k, v] of agora) {
        const a = inicio.get(k);
        if (!a || v.some((x, i) => Math.abs(x - a[i]) >= 1)) achados.add(`${k} ${a ? a.map(Math.round).join(',') : 'novo'} → ${v.map(Math.round).join(',')}`);
      }
      for (const k of inicio.keys()) if (!agora.has(k)) achados.add(`${k} sumiu`);
    }
    return [...achados];
  }, { sel: seletorDe(prefixo), ms });
  expect(mexeram, 'cartões que se mexeram sem interação').toEqual([]);
}

/** Colunas pela borda esquerda (±3 px), cada uma de cima para baixo. */
export function colunasDosCartoes(cs: readonly CaixaDoCartao[]): CaixaDoCartao[][] {
  const colunas: CaixaDoCartao[][] = [];
  for (const c of [...cs].sort((a, b) => a.left - b.left || a.top - b.top)) {
    const col = colunas.find((k) => Math.abs(k[0].left - c.left) < 3);
    if (col) col.push(c); else colunas.push([c]);
  }
  return colunas.map((k) => k.sort((a, b) => a.top - b.top));
}

/** Na mesma coluna, o espaço entre cada cartão e o de baixo é `vao` (±1 px). Devolve as colunas (chaves) para o relatório. */
export async function conferirVaosEntreCartoes(page: Page, prefixo: string, vao: number) {
  const colunas = colunasDosCartoes(await lerCartoes(page, prefixo));
  const errados = colunas.flatMap((col) => col.slice(1).map((c, i) => ({ de: col[i].chave, ate: c.chave, vao: Math.round((c.top - (col[i].top + col[i].height)) * 10) / 10 })))
    .filter((v) => Math.abs(v.vao - vao) > 1);
  expect(errados, `vãos diferentes de ${vao} px · colunas: ${colunas.map((k) => k.map((c) => c.chave).join('+')).join(' | ')}`).toEqual([]);
  return colunas.map((k) => k.map((c) => c.chave));
}

/** Liga a escuta do console e dos erros da página (chamar antes do `goto`). */
export function vigiarConsole(page: Page) {
  const resizeObserver: string[] = [];
  const erros: string[] = [];
  page.on('console', (m) => {
    if (/ResizeObserver/i.test(m.text())) resizeObserver.push(m.text());
    if (m.type() === 'error') erros.push(m.text());
  });
  page.on('pageerror', (e) => { if (/ResizeObserver/i.test(e.message)) resizeObserver.push(e.message); erros.push(e.message); });
  return { resizeObserver, erros };
}

/**
 * Quantas mudanças de estilo e de filhos acontecem dentro de `seletor` em `ms` parado (16/12, a lista de compras piscava:
 * medir → mudar a largura → medir de novo). É o guarda de "medições e renders por segundo": o export de produção não expõe
 * a contagem de renders, mas cada volta do laço de medida regrava o `style` de alguém.
 */
export async function contarMutacoes(page: Page, seletor: string, ms = 2000): Promise<number> {
  return page.evaluate(async ({ seletor, ms }) => {
    const raiz = document.querySelector(seletor);
    if (!raiz) throw new Error(`sem ${seletor}`);
    let n = 0;
    const obs = new MutationObserver((lista) => { n += lista.length; });
    obs.observe(raiz, { attributes: true, attributeFilter: ['style', 'class'], childList: true, subtree: true });
    await new Promise((r) => setTimeout(r, ms));
    obs.disconnect();
    return n;
  }, { seletor, ms });
}

/**
 * Liga a amostra de cada quadro (`requestAnimationFrame`) e devolve a função que a para e diz quantos quadros houve e
 * quantos ficaram sem nenhum elemento visível de `seletor` (corpo vazio). A sondagem de 100 ms perderia um piscar de 1 quadro.
 */
export async function vigiarQuadros(page: Page, seletor: string): Promise<() => Promise<{ quadros: number; vazios: number }>> {
  await page.evaluate((seletor) => {
    const w = window as unknown as { __quadros?: { quadros: number; vazios: number; parar: boolean } };
    const q = { quadros: 0, vazios: 0, parar: false };
    w.__quadros = q;
    const amostrar = () => {
      if (q.parar) return;
      q.quadros++;
      const visiveis = [...document.querySelectorAll<HTMLElement>(seletor)].filter((el) => el.getBoundingClientRect().height >= 1
        && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      if (!visiveis.length) q.vazios++;
      requestAnimationFrame(amostrar);
    };
    requestAnimationFrame(amostrar);
  }, seletor);
  return () => page.evaluate(() => {
    const q = (window as unknown as { __quadros: { quadros: number; vazios: number; parar: boolean } }).__quadros;
    q.parar = true;
    return { quadros: q.quadros, vazios: q.vazios };
  });
}
