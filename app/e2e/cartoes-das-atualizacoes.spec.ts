import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AtualizacaoDaLista } from '../src/api/tipos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { itemDaLista } from './pontos-de-atencao-falsos';

/**
 * Os cartões de "Atualizações para revisar" (15/12): informações em chips de uma linha só (nunca quebram no meio), avatar ao
 * lado do nome (até 2 linhas, o nome inteiro na dica), responsável como miniatura no fim dos chips e a grade com o mesmo
 * cabeçalho em todos os cartões da linha e sem faixa vazia. Só dados fictícios.
 */
const RESPONSAVEL = { id: 'c0000000-0000-4000-8000-0000000000aa', nome: 'Saraiva Fictício' };
const NOME_LONGO = 'Giovanna Ferraz de Arruda Guadagnoli Fictícia de Albuquerque Souza';
const enviada = (dias: number) => new Date(Date.UTC(2026, 11, 15 - dias, 15, 0)).toISOString();
const pasta = { inicioDaPasta: '2026-12-11', fimDaPasta: '2026-12-13' };
const LISTA: AtualizacaoDaLista[] = [
  itemDaLista(1, 'Jéssica Fictícia', null, { enviadaEm: enviada(0), ...pasta, diasComTreino: 1, responsavelId: RESPONSAVEL.id }),
  itemDaLista(2, NOME_LONGO, null, { enviadaEm: enviada(1), ...pasta, diasComTreino: 0, responsavelId: RESPONSAVEL.id }),
  itemDaLista(3, 'Kaique Exemplo', null, { enviadaEm: enviada(3), ...pasta, diasComTreino: 5 }),
  itemDaLista(4, 'Lara Teste', null, { enviadaEm: enviada(0), ...pasta, pastaAnterior: true, diasComTreino: 0, responsavelId: RESPONSAVEL.id }),
  itemDaLista(5, 'Miguel Modelo', null, { enviadaEm: enviada(2), ...pasta }),
  itemDaLista(6, 'Nina Amostra', null, { enviadaEm: enviada(0), ...pasta, diasComTreino: 2 }),
  itemDaLista(7, 'Otávio Simulado', null, { enviadaEm: enviada(5), ...pasta, diasComTreino: 1 }),
];

async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER'] })),
    'GET /responsaveis': { corpo: [RESPONSAVEL] },
    'GET /atualizacoes/pagina': (_p, route) => json(route, { itens: LISTA, total: LISTA.length }),
    'GET /atualizacoes/contagens': (_p, route) => json(route, { PARA_REVISAR: LISTA.length, ATRASADAS: 0, AVISARAM_ATRASO: 0, PROXIMAS: 0 }),
  });
  await page.goto('/treinador/atualizacoes?situacao=PARA_REVISAR');
  await expect(page.getByRole('heading', { level: 1, name: 'Atualizações' })).toBeVisible();
  await expect(page.getByTestId('cartao-da-atualizacao')).toHaveCount(LISTA.length);
  return api;
}

const caixa = async (l: Locator) => (await l.boundingBox())!;

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`cartões: chips de uma linha, nome com dica, responsável e grade sem faixa vazia (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const cartoes = page.getByTestId('cartao-da-atualizacao');

    // Nenhum chip quebra no meio: o texto tem uma linha só e o chip não passa da altura de uma linha mais o respiro.
    const chips = page.getByTestId('chip-da-atualizacao');
    expect(await chips.count()).toBeGreaterThanOrEqual(LISTA.length * 2);
    for (const chip of await chips.all()) {
      expect((await caixa(chip)).height).toBeLessThanOrEqual(30);
      expect(await chip.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }

    // Tempo relativo com a data completa na dica; a pasta com travessão; "em 15/12" não se repete.
    const jessica = cartoes.filter({ hasText: 'Jéssica Fictícia' });
    await expect(jessica.getByText('Enviada hoje', { exact: true })).toBeVisible();
    await expect(jessica.getByText('Pasta 11/12 – 13/12', { exact: true })).toBeVisible();
    await expect(jessica.getByText('1 dia com treino', { exact: true })).toBeVisible();
    await expect(jessica.getByTestId('chip-da-atualizacao').first()).toHaveAttribute('title', /^Enviada em 15\/12\/2026 às /);
    await expect(jessica).not.toContainText('em 15/12');
    await expect(cartoes.filter({ hasText: 'Kaique Exemplo' }).getByText('Enviada há 3 dias', { exact: true })).toBeVisible();
    await expect(cartoes.filter({ hasText: 'Lara Teste' }).getByText('Plano anterior', { exact: true })).toBeVisible();

    // 0 dias em âmbar, 1 ou mais neutro, e sem o número nada é inventado.
    const fundo = (c: Locator) => c.evaluate((el) => getComputedStyle(el).backgroundColor);
    const zerado = cartoes.filter({ hasText: 'Lara Teste' }).getByText('Nenhum treino registrado', { exact: true }).locator('xpath=ancestor::*[@data-testid="chip-da-atualizacao"][1]');
    const comTreino = cartoes.filter({ hasText: 'Kaique Exemplo' }).getByText('5 dias com treino', { exact: true }).locator('xpath=ancestor::*[@data-testid="chip-da-atualizacao"][1]');
    await expect(zerado).toBeVisible();
    expect(await fundo(zerado)).not.toBe(await fundo(comTreino));
    await expect(cartoes.filter({ hasText: 'Miguel Modelo' })).not.toContainText('treino');

    // Nome longo: até 2 linhas, o nome inteiro na dica.
    const nome = cartoes.filter({ hasText: 'Giovanna' }).getByTestId('nome-da-atualizacao');
    await expect(nome).toHaveAttribute('title', NOME_LONGO);
    const texto = nome.locator('xpath=.//*[normalize-space()][last()]');
    expect((await caixa(texto)).height).toBeLessThanOrEqual(22 * 2 + 2);

    // Responsável: miniatura com dica no fim dos chips; quem não tem não ganha nada.
    await expect(jessica.locator('[title="Responsável: Saraiva Fictício"]')).toHaveCount(1);
    await expect(cartoes.filter({ hasText: 'Kaique Exemplo' }).locator('[title^="Responsável"]')).toHaveCount(0);

    // Grade: sem rolagem lateral; em cada linha a mesma altura de cabeçalho (os chips começam à mesma distância do topo) e a
    // mesma altura de cartão; a última linha ocupa a largura toda (sem faixa vazia à direita).
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const medidas = await Promise.all((await cartoes.all()).map(async (c) => {
      const b = await caixa(c);
      const primeiro = await caixa(c.getByTestId('chip-da-atualizacao').first());
      return { topo: Math.round(b.y), direita: b.x + b.width, altura: b.height, aoChip: primeiro.y - b.y };
    }));
    const linhas = new Map<number, typeof medidas>();
    for (const m of medidas) linhas.set(m.topo, [...(linhas.get(m.topo) ?? []), m]);
    const direitas = [...linhas.values()].map((l) => Math.max(...l.map((m) => m.direita)));
    for (const l of linhas.values()) {
      for (const m of l) {
        expect(Math.abs(m.aoChip - l[0].aoChip)).toBeLessThanOrEqual(1);
        expect(Math.abs(m.altura - l[0].altura)).toBeLessThanOrEqual(1);
      }
    }
    for (const d of direitas) expect(Math.abs(d - direitas[0])).toBeLessThanOrEqual(2);
    if (largura >= 1280) expect(linhas.size).toBeLessThan(LISTA.length);

    // O cartão todo é o link, com o mesmo nome acessível de antes.
    await expect(page.getByRole('link', { name: /^Abrir atualização de Jéssica Fictícia, .*Para revisar, responsável Saraiva Fictício$/ })).toHaveCount(1);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
