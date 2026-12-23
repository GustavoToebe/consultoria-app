import { expect, test, type Page } from '@playwright/test';

import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { caixaParada } from './layoutEstavel';

/**
 * "Configuração do plano" do treino (proposta de 27/11; arranjo de 10/12): recolhida com o resumo, o seletor da
 * metodologia ("Nenhuma vinculada" ou o nome) que abre a folha "Vincular metodologia"; no PC (22/12, o arranjo comum dos três
 * editores), o bloco Plano (Título, Metodologia com a dica embaixo, Objetivo) e, ao lado, as Orientações gerais, que crescem
 * com o texto e mostram o contador; tudo empilhado no celular. Só dados fictícios.
 * Capturas só com `E2E_CAPTURAS` (fora do git), nos temas escuro e claro.
 */

type Detalhe = ReturnType<typeof planoDetalhe>;

async function abrirPlano(page: Page, largura: number, ajustar?: (d: Detalhe) => void) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    // A folha "Vincular metodologia" lista as receitas do tipo METODOLOGIA.
    'GET /receitas': { corpo: [] },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => {
      const d = planoDetalhe(false);
      ajustar?.(d);
      return json(route, d);
    },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  return api;
}

const comTema = (page: Page, tema: 'ESCURO' | 'CLARO') =>
  page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);

const abrirConfiguracao = (page: Page) => page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
const objetivo = (page: Page) => page.getByRole('textbox', { name: 'Objetivo (opcional)' });
const orientacoes = (page: Page) => page.getByRole('textbox', { name: 'Orientações gerais (opcional)' });
const seletor = (page: Page) => page.getByRole('button', { name: /^Metodologia: / });
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [390, 1280]) {
  test(`recolhida com o resumo; aberta, o seletor mostra o nome e abre a folha "Vincular metodologia" (${largura}px)`, async ({ page }) => {
    const api = await abrirPlano(page, largura);
    await expect(page.getByTestId('resumo-da-configuracao').getByText('Metodologia: Metodologia de teste', { exact: true })).toBeVisible();
    await expect(objetivo(page)).toHaveCount(0);
    await abrirConfiguracao(page);
    await expect(page.getByRole('button', { name: 'Configuração do plano, expandido', exact: true })).toBeVisible();
    // O seletor: rótulo em cima (como os campos vizinhos), o nome como valor; sem o botão "Trocar" nem o texto longo.
    await expect(seletor(page)).toHaveAccessibleName('Metodologia: Metodologia de teste. Trocar.');
    await expect(seletor(page)).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(seletor(page).getByText('Metodologia de teste', { exact: true })).toBeVisible();
    await expect(page.getByText('Orienta as novas séries; as que já existem continuam editáveis.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Trocar', exact: true })).toHaveCount(0);
    await expect(page.getByText(/^Uma cópia das regras acompanha/)).toHaveCount(0);
    expect((await caixaParada(seletor(page)))!.height).toBeGreaterThanOrEqual(44);

    await seletor(page).click();
    await expect(page.getByRole('dialog', { name: 'Vincular metodologia' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Vincular metodologia' })).toHaveCount(0);
    // O foco volta ao seletor que abriu a folha.
    await expect(seletor(page)).toBeFocused();
    expect(await semRolagemLateral(page)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('sem metodologia: o resumo diz "Sem metodologia" e o seletor "Nenhuma vinculada", que também abre a folha (1280px)', async ({ page }) => {
  const api = await abrirPlano(page, 1280, (d) => { d.rascunho.metodologia = null; });
  await expect(page.getByTestId('resumo-da-configuracao').getByText('Sem metodologia', { exact: true })).toBeVisible();
  await abrirConfiguracao(page);
  await expect(seletor(page)).toHaveAccessibleName('Metodologia: Nenhuma vinculada. Vincular.');
  await expect(page.getByRole('button', { name: 'Vincular', exact: true })).toHaveCount(0);
  await seletor(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Vincular metodologia' })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

for (const largura of [1280, 1366, 1920, 2560, 3440]) {
  test(`PC: o bloco Plano (Título, Metodologia, Objetivo, até 640 px) e as Orientações ao lado, na sobra, que crescem com o texto (${largura}px)`, async ({ page }) => {
  const api = await abrirPlano(page, largura);
  await abrirConfiguracao(page);
  const titulo = (await caixaParada(page.getByRole('textbox', { name: 'Título' })))!;
  const [m, o, g] = [(await caixaParada(seletor(page)))!, (await caixaParada(objetivo(page)))!, (await caixaParada(orientacoes(page)))!];
  for (const c of [titulo, m, o]) {
    expect(Math.abs(c.x - titulo.x)).toBeLessThanOrEqual(1);
    expect(c.width).toBeLessThanOrEqual(640);
  }
  expect(o.height).toBeGreaterThanOrEqual(44);
  // A dica da metodologia embaixo do seletor.
  const dica = (await caixaParada(page.getByText('Orienta as novas séries; as que já existem continuam editáveis.', { exact: true })))!;
  expect(dica.y).toBeGreaterThanOrEqual(m.y + m.height);
  // As Orientações ao lado, começando no topo dos campos e indo até o fim do cartão.
  expect(g.x).toBeGreaterThan(titulo.x + titulo.width);
  expect(Math.abs(g.y - titulo.y)).toBeLessThanOrEqual(2);
  const blocos = (await caixaParada(page.getByTestId('blocos-da-configuracao')))!;
  expect(Math.abs(g.x + g.width - (blocos.x + blocos.width))).toBeLessThanOrEqual(1);
  // As Orientações nascem com 4 linhas e mostram o contador do limite que já existia (8.000).
  expect(g.height).toBeGreaterThan(3 * o.height - 40);
  await expect(page.getByText('0 / 8.000 caracteres', { exact: true })).toBeVisible();

  await orientacoes(page).fill(Array.from({ length: 8 }, (_, i) => `Orientação fictícia ${i + 1}`).join('\n'));
  await expect.poll(async () => (await orientacoes(page).boundingBox())!.height).toBeGreaterThan(g.height + 40);
  await expect(page.getByText(/^\d+ \/ 8\.000 caracteres$/)).not.toHaveText('0 / 8.000 caracteres');
  // Sem a alça de redimensionar.
  expect(await orientacoes(page).evaluate((e) => getComputedStyle(e).resize)).toBe('none');
  // Até ~60% da janela (900 px); dali rola por dentro.
  await orientacoes(page).fill(Array.from({ length: 60 }, (_, i) => `Orientação fictícia ${i + 1}`).join('\n'));
  await expect.poll(async () => (await orientacoes(page).boundingBox())!.height).toBeGreaterThan(400);
  expect((await caixaParada(orientacoes(page)))!.height).toBeLessThanOrEqual(0.6 * 900 + 30);
  expect(await orientacoes(page).evaluate((e) => getComputedStyle(e).overflowY)).toBe('auto');
  // O Objetivo não estica junto.
  expect((await caixaParada(objetivo(page)))!.height).toBe(o.height);

  // O objetivo é uma linha: a quebra vira espaço e, recolhida, o chip mostra o texto.
  await objetivo(page).fill('Força fictícia com técnica');
  await page.getByRole('button', { name: 'Configuração do plano, expandido', exact: true }).click();
  await expect(page.getByTestId('resumo-da-configuracao')).toHaveText('Força fictícia com técnicaMetodologia: Metodologia de teste');
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
  });
}

test('celular: Metodologia, a dica, Objetivo e Orientações empilham na largura toda (390px)', async ({ page }) => {
  const api = await abrirPlano(page, 390);
  await abrirConfiguracao(page);
  const [m, o, g] = [(await caixaParada(seletor(page)))!, (await caixaParada(objetivo(page)))!, (await caixaParada(orientacoes(page)))!];
  expect(o.y).toBeGreaterThan(m.y + m.height);
  expect(g.y).toBeGreaterThan(o.y + o.height);
  expect(Math.abs(o.width - g.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(m.width - g.width)).toBeLessThanOrEqual(1);
  const dica = (await caixaParada(page.getByText('Orienta as novas séries; as que já existem continuam editáveis.', { exact: true })))!;
  expect(dica.y).toBeGreaterThanOrEqual((await caixaParada(seletor(page)))!.y + 44);
  expect(await semRolagemLateral(page)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

for (const largura of [390, 1280, 1920]) {
  for (const tema of ['ESCURO', 'CLARO'] as const) {
    test(`capturas da configuração aberta (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
      const pasta = process.env.E2E_CAPTURAS;
      test.skip(!pasta, 'só com E2E_CAPTURAS');
      await comTema(page, tema);
      await abrirPlano(page, largura, (d) => { d.rascunho.metodologia = null; });
      const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('button', { name: /^Configuração do plano, / }) }).last();
      await cartao.screenshot({ path: `${pasta}/config-plano-recolhida-${largura}-${tema.toLowerCase()}.png` });
      await abrirConfiguracao(page);
      await orientacoes(page).fill('Beba água durante o treino.\nAnote como se sentiu ao fim de cada sessão.');
      await page.waitForTimeout(300);
      await cartao.screenshot({ path: `${pasta}/config-plano-aberta-${largura}-${tema.toLowerCase()}.png` });
    });
  }
}
