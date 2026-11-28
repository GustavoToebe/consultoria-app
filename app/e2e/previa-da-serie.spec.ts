import { expect, test, type Locator, type Page } from '@playwright/test';
import path from 'node:path';

import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * Prévia do aluno na série aberta do editor de treino (28/11, `dominio/lugarDaPrevia`): "Minimizar prévia" no título dela
 * e "Prévia" no canto do corpo quando minimizada, os dois com `aria-expanded` e `aria-controls` e o foco passando de um ao
 * outro; o clique grava "Sempre aberta"/"Sempre minimizada" (a preferência de Aparência) e vale para as outras séries. Na
 * Automática a prévia abre ao lado só com a série de 1360 px ou mais (3440) e começa minimizada em 1366 e 1920; aberta com
 * menos de 1100 px ela desce para baixo do formulário, à direita, acima de "Excluir série". Só dados fictícios.
 * Capturas em `E2E_CAPTURAS` (padrão: a pasta do teste): 1366, 1920 e 3440, aberta e minimizada, claro e escuro.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const capturas = process.env.E2E_CAPTURAS;
async function capturar(page: Page, nome: string, saida: string) {
  await page.screenshot({ path: capturas ? path.join(capturas, nome) : path.join(saida, nome), fullPage: false });
}

type Previa = 'AUTOMATICA' | 'SEMPRE_ABERTA' | 'SEMPRE_MINIMIZADA';

async function abrir(page: Page, largura: number, tema: 'CLARO' | 'ESCURO', previa?: Previa) {
  await page.setViewportSize({ width: largura, height: largura >= 3440 ? 1440 : 1000 });
  const preferencias = previa ? { tema, previaNoEditor: previa } : { tema };
  // Só na 1ª carga: o script roda a cada navegação e apagaria o que o clique gravou.
  await page.addInitScript(([id, p]) => {
    const chave = `treinos:${id}:preferencias`;
    if (!localStorage.getItem(chave)) localStorage.setItem(chave, JSON.stringify(p));
  }, [TREINADOR.id, preferencias] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}`);
  await expect(page.getByText('Peito e tríceps', { exact: true }).first()).toBeVisible();
  // O Supino abre com a 1ª série (FS) aberta; no celular, depois de tocar nele (como em `cor-das-series.spec.ts`).
  if (largura < 960) await page.getByRole('button', { name: 'Editar Supino reto com barra', exact: true }).click();
  await expect(page.getByTestId('bloco-aberto')).toBeVisible();
  return api;
}

const aberta = (page: Page) => page.getByRole('region', { name: /^Editando série \d/ });
const previa = (page: Page) => page.getByRole('group', { name: 'Prévia para o aluno' });
const minimizar = (page: Page) => page.getByRole('button', { name: 'Minimizar prévia', exact: true });
const mostrar = (page: Page) => page.getByRole('button', { name: 'Mostrar prévia para o aluno', exact: true });
const gravada = (page: Page) => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`), TREINADOR.id);
const caixa = async (l: Locator) => (await l.boundingBox())!;

/** O botão aponta para a caixa da prévia, que existe também minimizada (vazia). */
async function controlaAPrevia(page: Page, botao: Locator) {
  const id = await botao.getAttribute('aria-controls');
  expect(id).toBeTruthy();
  await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
}

for (const tema of ['ESCURO', 'CLARO'] as const) {
  const t = tema.toLowerCase();

  test(`1366 Automática (${t}): começa minimizada; "Prévia" abre embaixo, à direita, e grava; "Minimizar" fecha e grava; vale para a outra série`, async ({ page }, testInfo) => {
    const api = await abrir(page, 1366, tema);
    const saida = testInfo.outputPath();
    await expect(previa(page)).toHaveCount(0);
    await expect(minimizar(page)).toHaveCount(0);
    await expect(mostrar(page)).toBeVisible();
    await expect(mostrar(page)).toHaveAttribute('aria-expanded', 'false');
    await controlaAPrevia(page, mostrar(page));
    // No canto de cima à direita do corpo, abaixo da linha da série.
    const corpo = await caixa(aberta(page));
    const botao = await caixa(mostrar(page));
    expect(botao.y - corpo.y).toBeLessThan(20);
    expect(corpo.x + corpo.width - (botao.x + botao.width)).toBeLessThan(24);
    await capturar(page, `previa-1366-minimizada-${t}.png`, saida);

    await mostrar(page).click();
    await expect.poll(() => gravada(page)).toContain('"previaNoEditor":"SEMPRE_ABERTA"');
    await expect(previa(page)).toBeVisible();
    await expect(minimizar(page)).toBeFocused();
    await expect(minimizar(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(minimizar(page)).toHaveAttribute('title', 'Minimizar prévia');
    await controlaAPrevia(page, minimizar(page));
    // Menos de 1100 px de série: a prévia desce para baixo do formulário, alinhada à direita e acima do rodapé.
    const cartoes = await caixa(previa(page));
    const excluir = await caixa(aberta(page).getByRole('button', { name: /^Remover série \d/ }));
    const tipo = await caixa(page.getByRole('button', { name: /^Tipo da série: / }));
    const regiao = await caixa(aberta(page));
    expect(cartoes.y).toBeGreaterThan(tipo.y + tipo.height);
    expect(cartoes.y + cartoes.height).toBeLessThanOrEqual(excluir.y);
    expect(regiao.x + regiao.width - (cartoes.x + cartoes.width)).toBeLessThan(24);
    expect(cartoes.x - regiao.x).toBeGreaterThan(100);
    await capturar(page, `previa-1366-aberta-${t}.png`, saida);

    await minimizar(page).click();
    await expect.poll(() => gravada(page)).toContain('"previaNoEditor":"SEMPRE_MINIMIZADA"');
    await expect(previa(page)).toHaveCount(0);
    await expect(mostrar(page)).toBeFocused();

    // Outra série abre no mesmo estado (a escolha é uma preferência, não do bloco).
    await page.getByRole('group', { name: 'Blocos do exercício' }).getByRole('button', { name: /^Série 2 · WS/ }).click();
    await expect(aberta(page)).toHaveAccessibleName(/^Editando série 2/);
    await expect(previa(page)).toHaveCount(0);
    await expect(mostrar(page)).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`1920 Automática (${t}): começa minimizada; Sempre aberta fica embaixo (a série tem menos de 1100 px)`, async ({ page }, testInfo) => {
    const api = await abrir(page, 1920, tema);
    const saida = testInfo.outputPath();
    await expect(previa(page)).toHaveCount(0);
    await expect(mostrar(page)).toBeVisible();
    await capturar(page, `previa-1920-minimizada-${t}.png`, saida);
    await mostrar(page).click();
    await expect(previa(page)).toBeVisible();
    const cartoes = await caixa(previa(page));
    const tipo = await caixa(page.getByRole('button', { name: /^Tipo da série: / }));
    expect(cartoes.y).toBeGreaterThan(tipo.y + tipo.height);
    await capturar(page, `previa-1920-aberta-${t}.png`, saida);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`3440 Automática (${t}): a prévia abre ao lado; minimizada, o formulário usa a largura toda`, async ({ page }, testInfo) => {
    const api = await abrir(page, 3440, tema);
    const saida = testInfo.outputPath();
    await expect(previa(page)).toBeVisible();
    await expect(minimizar(page)).toBeVisible();
    const cartoes = await caixa(previa(page));
    const tipo = await caixa(page.getByRole('button', { name: /^Tipo da série: / }));
    // Ao lado: à direita do formulário, na altura das primeiras linhas.
    expect(cartoes.x).toBeGreaterThan(tipo.x + tipo.width);
    expect(cartoes.y).toBeLessThan(tipo.y + 120);
    // O "Minimizar" à direita do título da prévia, acima dos cartões.
    const botao = await caixa(minimizar(page));
    expect(botao.y + botao.height).toBeLessThanOrEqual(cartoes.y + 1);
    expect(Math.abs(botao.x + botao.width - (cartoes.x + cartoes.width))).toBeLessThan(12);
    await capturar(page, `previa-3440-aberta-${t}.png`, saida);

    await minimizar(page).click();
    await expect.poll(() => gravada(page)).toContain('"previaNoEditor":"SEMPRE_MINIMIZADA"');
    await expect(previa(page)).toHaveCount(0);
    await expect(mostrar(page)).toBeFocused();
    await capturar(page, `previa-3440-minimizada-${t}.png`, saida);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('3440 com Sempre minimizada gravada: abre minimizada; Automática em Aparência volta a abrir ao lado', async ({ page }) => {
  await abrir(page, 3440, 'ESCURO', 'SEMPRE_MINIMIZADA');
  await expect(previa(page)).toHaveCount(0);
  await expect(mostrar(page)).toBeVisible();
  await page.goto('/treinador/ajustes');
  await page.getByRole('radiogroup', { name: 'Prévia do aluno no editor de séries' }).getByRole('radio', { name: 'Automática', exact: true }).click();
  await expect.poll(() => gravada(page)).toContain('"previaNoEditor":"AUTOMATICA"');
  await page.goto(`/treinador/treinos/${PLANO_ID}`);
  await expect(page.getByTestId('bloco-aberto')).toBeVisible();
  await expect(previa(page)).toBeVisible();
});

test('celular (390) Sempre aberta: a prévia embaixo do formulário, sem rolagem lateral', async ({ page }) => {
  const api = await abrir(page, 390, 'ESCURO', 'SEMPRE_ABERTA');
  await expect(previa(page)).toBeVisible();
  await expect(minimizar(page)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});
