import { expect, type Locator, type Page } from '@playwright/test';

import { caixaParada } from './layoutEstavel';
import { maiorVazioNosCartoes } from './sem-faixa-vazia/vazio-nos-cartoes';

/**
 * Colunas empilhadas sem buraco (auditoria de 27/11, Início e Dieta do aluno no computador): mede as peças posicionadas
 * pelas `ColunasMedidas` (testID `<prefixo>-<chave>`), agrupa pela borda esquerda (cada grupo é uma coluna) e devolve o fim
 * de cada coluna, da esquerda para a direita. Peça de altura 0 (bloco sem nada a mostrar) não conta.
 */
export interface Coluna { x: number; fim: number; pecas: string[] }

async function lerColunas(page: Page, prefixo: string): Promise<{ visiveis: boolean; colunas: Coluna[] }> {
  return page.evaluate((p) => {
    const pecas = [...document.querySelectorAll<HTMLElement>(`[data-testid^="${p}-"]`)];
    const visiveis = pecas.length > 0 && pecas.every((el) => getComputedStyle(el.parentElement!).opacity === '1');
    const colunas: { x: number; fim: number; pecas: string[] }[] = [];
    for (const el of pecas) {
      const r = el.getBoundingClientRect();
      if (r.height < 1) continue;
      const nome = el.dataset.testid!.slice(p.length + 1);
      const c = colunas.find((k) => Math.abs(k.x - r.left) < 3);
      if (c) { c.fim = Math.max(c.fim, r.bottom); c.pecas.push(nome); } else colunas.push({ x: r.left, fim: r.bottom, pecas: [nome] });
    }
    return { visiveis, colunas: colunas.sort((a, b) => a.x - b.x) };
  }, prefixo);
}

/** Espera as colunas aparecerem e pararem de mudar (as medidas chegam em mais de um quadro). */
export async function colunasEstaveis(page: Page, prefixo: string): Promise<Coluna[]> {
  let antes = '';
  let atual: Coluna[] = [];
  await expect.poll(async () => {
    const lidas = await lerColunas(page, prefixo);
    atual = lidas.colunas;
    const agora = JSON.stringify(atual.map((c) => [Math.round(c.x), Math.round(c.fim)]));
    const parou = lidas.visiveis && agora === antes;
    antes = agora;
    return parou;
  }, { timeout: 10_000, intervals: [200] }).toBe(true);
  return atual;
}

/** Diferença entre o fim de cada coluna e o da vizinha, da esquerda para a direita. */
export const diferencasVizinhas = (colunas: readonly Coluna[]): number[] => colunas.slice(1).map((c, i) => Math.abs(c.fim - colunas[i].fim));

/**
 * Afirma que nenhuma coluna termina mais de `limite` px antes da vizinha (e que há `colunasEsperadas` colunas). Devolve as
 * colunas para o relatório.
 */
export async function conferirAlturasDeColunas(page: Page, o: { prefixo: string; colunasEsperadas: number; limite?: number }): Promise<Coluna[]> {
  const { prefixo, colunasEsperadas, limite = 80 } = o;
  const colunas = await colunasEstaveis(page, prefixo);
  expect(colunas.map((c) => c.pecas), 'colunas medidas').toHaveLength(colunasEsperadas);
  const diferencas = diferencasVizinhas(colunas);
  expect(Math.max(0, ...diferencas), `fim das colunas: ${colunas.map((c) => `${c.pecas.join('+')}=${Math.round(c.fim)}`).join(' | ')}`).toBeLessThan(limite);
  return colunas;
}

/** Maior vazio dentro dos cartões das peças `<prefixo>-*` (a medida e o limite moram em `sem-faixa-vazia/vazio-nos-cartoes.ts`). */
export const maiorVazioDentroDosCartoes = (page: Page, prefixo: string) => maiorVazioNosCartoes(page, `[data-testid^="${prefixo}-"] [data-testid="cartao"]`);

/**
 * `ListaComIcones` em colunas (22/12): os itens ficam juntos à esquerda, com `vao` fixo e até 420 px cada, todos da mesma
 * largura; numa lista estreita (ou de uma coluna) eles a enchem, e a linha incompleta segue as colunas da de cima.
 */
export async function conferirItensJuntos(lista: Locator, vao: number) {
  const { x, width } = (await caixaParada(lista))!;
  const itens: { x: number; y: number; width: number }[] = await lista.getByRole('listitem').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  const linhas = [...Map.groupBy(itens, (c) => Math.round(c.y)).values()];
  const colunas = Math.max(...linhas.map((l) => l.length));
  const celula = colunas === 1 ? width : Math.min(420, (width - vao * (colunas - 1)) / colunas);
  for (const linha of linhas) for (const [i, c] of linha.entries()) {
    expect(Math.abs(c.width - celula), `largura do item ${i + 1} da linha`).toBeLessThan(2);
    expect(Math.abs(c.x - (x + i * (celula + vao))), `borda esquerda do item ${i + 1} da linha`).toBeLessThan(2);
  }
}
