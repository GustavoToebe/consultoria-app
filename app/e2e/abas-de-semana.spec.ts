import { expect, test, type Page } from '@playwright/test';

import type { ConteudoTreino, PlanoDetalhe } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, conteudoDoPlano, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { caixaParada } from './layoutEstavel';

/**
 * Abas de semana do treino (14/12, `docs/planos/abas-de-semana-14-12.md`): a faixa das opções da dieta.
 * Plano de exemplo (`editor-inspetor.dados`): Peito e tríceps (18 séries), Costas e bíceps (4) e Pernas (2), 24 no total.
 * - uma semana: "① Semana 1 · 24 séries" e "+ Nova semana" no topo, sem o "…";
 * - criar pelo chip copia a semana aberta (a regra de hoje), com a dica dizendo isso;
 * - a métrica de cada aba (a conta do Resumo da semana);
 * - no limite de 8, o chip desabilitado com "Máximo de 8 semanas";
 * - remover pelo "…" com a confirmação;
 * - a visualização (somente leitura) sem o chip e sem o "…";
 * - teclado: setas entre as abas, Tab chega ao "…".
 * Só dados fictícios.
 */
const PERMISSOES = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'ALUNO_LER', 'BIBLIOTECA_LER'];

/** O plano com as semanas dadas (lista de sessões por semana, pelos nomes do exemplo); sem lista, uma semana só. */
function plano(semanas?: string[][]): PlanoDetalhe<ConteudoTreino> {
  const base = planoDetalhe(false);
  if (!semanas) return base;
  const todas = conteudoDoPlano(false).sessoes;
  const daSemana = (nomes: string[], w: number) => todas.filter((s) => nomes.includes(s.nome ?? ''))
    .map((s) => ({ ...s, uid: `${s.uid}-w${w}`, exercicios: s.exercicios.map((e) => ({ ...e, uid: `${e.uid}-w${w}`, series: e.series.map((x) => ({ ...x, uid: `${x.uid}-w${w}` })) })) }));
  return { ...base, rascunho: { ...base.rascunho, sessoes: [], semanas: semanas.map((nomes, w) => ({ sessoes: daSemana(nomes, w) })) } };
}

const TUDO = ['Peito e tríceps', 'Costas e bíceps', 'Pernas'];

async function abrir(page: Page, detalhe: PlanoDetalhe<ConteudoTreino>, { largura = 1280, leitura = false } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [] },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, detalhe),
  });
  await page.goto(leitura ? `/treinador/treinos/${PLANO_ID}` : `/treinador/treinos/${PLANO_ID}/editar`);
  await expect(semanas(page)).toBeVisible();
  return api;
}

const semanas = (page: Page) => page.getByRole('tablist', { name: 'Semanas do treino' });
const aba = (page: Page, nome: RegExp | string) => semanas(page).getByRole('tab', { name: nome });
const nova = (page: Page) => page.getByRole('button', { name: 'Nova semana', exact: true });
const mais = (page: Page, n: number) => page.getByRole('button', { name: `Mais ações da Semana ${n}`, exact: true });

test('uma semana: "① Semana 1 · 24 séries" e "+ Nova semana" no topo, sem o "…" nem o botão solto', async ({ page }) => {
  const api = await abrir(page, plano());
  await expect(semanas(page).getByRole('tab')).toHaveCount(1);
  await expect(aba(page, 'Semana 1, 24 séries')).toHaveAttribute('aria-selected', 'true');
  await expect(aba(page, 'Semana 1, 24 séries').getByTestId('marcador-de-opcao')).toHaveText('1');
  await expect(nova(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Adicionar semana' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Mais ações da Semana/ })).toHaveCount(0);
  // No topo da área de sessões: acima do Resumo da semana e das abas das sessões.
  const y = async (l: ReturnType<Page['getByRole']>) => (await caixaParada(l.first()))!.y;
  expect(await y(semanas(page))).toBeLessThan(await y(page.getByRole('heading', { name: 'Resumo da semana', exact: true })));
  expect(await y(semanas(page))).toBeLessThan(await y(page.getByRole('heading', { name: 'Sessões', exact: true })));
  // O chip fica logo depois da última aba, não na ponta da tela.
  const ultima = (await caixaParada(aba(page, /^Semana 1/)))!;
  const chip = (await caixaParada(nova(page)))!;
  expect(chip.x - (ultima.x + ultima.width)).toBeLessThan(40);
  expect(api.errosDaPagina).toEqual([]);
});

test('criar pelo chip: a nova semana copia a aberta e abre selecionada', async ({ page }) => {
  const api = await abrir(page, plano([TUDO, ['Costas e bíceps', 'Pernas']]));
  await aba(page, /^Semana 2/).click();
  await expect(nova(page)).toHaveAttribute('title', 'Começa como cópia da Semana 2');
  await nova(page).click();
  await expect(semanas(page).getByRole('tab')).toHaveCount(3);
  await expect(aba(page, 'Semana 3, 6 séries')).toHaveAttribute('aria-selected', 'true');
  await expect(nova(page)).toHaveAttribute('title', 'Começa como cópia da Semana 3');
  expect(api.errosDaPagina).toEqual([]);
});

test('a métrica de cada aba é a conta do Resumo da semana', async ({ page }) => {
  const api = await abrir(page, plano([TUDO, ['Costas e bíceps', 'Pernas'], ['Pernas']]));
  await expect(aba(page, 'Semana 1, 24 séries')).toBeVisible();
  await expect(aba(page, 'Semana 2, 6 séries')).toBeVisible();
  await expect(aba(page, 'Semana 3, 2 séries')).toBeVisible();
  await aba(page, /^Semana 2/).click();
  await expect(page.getByRole('group', { name: 'Totais da semana' })).toContainText('6 séries');
  expect(api.errosDaPagina).toEqual([]);
});

test('no limite de 8 o chip fica desabilitado com a dica "Máximo de 8 semanas"', async ({ page }) => {
  const api = await abrir(page, plano(Array.from({ length: 8 }, () => ['Pernas'])));
  await expect(semanas(page).getByRole('tab')).toHaveCount(8);
  await expect(nova(page)).toHaveAttribute('aria-disabled', 'true');
  await nova(page).hover();
  await expect(page.getByTestId('dica-do-botao')).toHaveText('Máximo de 8 semanas');
  await expect(page.getByText('Máximo de 8 semanas.', { exact: true })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('remover pelo "…" da aba aberta, com a confirmação', async ({ page }) => {
  const api = await abrir(page, plano([TUDO, ['Costas e bíceps', 'Pernas']]));
  await expect(mais(page, 1)).toBeVisible();
  await expect(mais(page, 2)).toHaveCount(0);
  await aba(page, /^Semana 2/).click();
  await mais(page, 2).click();
  await page.getByText('Remover semana 2', { exact: true }).click();
  const dialogo = page.getByRole('alertdialog', { name: 'Remover a Semana 2?' });
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('button', { name: 'Remover semana' }).click();
  await expect(semanas(page).getByRole('tab')).toHaveCount(1);
  await expect(aba(page, 'Semana 1, 24 séries')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: /^Mais ações da Semana/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remover semana 2' })).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('visualização: as abas sem o "+ Nova semana" e sem o "…"', async ({ page }) => {
  const api = await abrir(page, plano([TUDO, ['Costas e bíceps', 'Pernas']]), { leitura: true });
  await expect(aba(page, 'Semana 1, 24 séries')).toHaveAttribute('aria-selected', 'true');
  await aba(page, 'Semana 2, 6 séries').click();
  await expect(aba(page, 'Semana 2, 6 séries')).toHaveAttribute('aria-selected', 'true');
  await expect(nova(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Mais ações da Semana/ })).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('teclado: setas entre as abas e o Tab chega ao "…"', async ({ page }) => {
  const api = await abrir(page, plano([TUDO, ['Costas e bíceps', 'Pernas']]));
  await aba(page, /^Semana 1/).focus();
  await page.keyboard.press('ArrowRight');
  await expect(aba(page, /^Semana 2/)).toBeFocused();
  await expect(aba(page, /^Semana 2/)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(aba(page, /^Semana 1/)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Tab');
  await expect(mais(page, 1)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(nova(page)).toBeFocused();
  expect(api.errosDaPagina).toEqual([]);
});

test('celular (390): uma semana com o chip, sem rolar a página de lado', async ({ page }) => {
  const api = await abrir(page, plano(), { largura: 390 });
  await expect(aba(page, 'Semana 1, 24 séries')).toBeVisible();
  await expect(nova(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});
