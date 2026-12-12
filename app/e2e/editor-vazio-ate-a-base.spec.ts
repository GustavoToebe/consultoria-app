import { expect, test, type Locator, type Page } from '@playwright/test';

import { MOBILIDADE_CHEIA_ID, MODELO_NOVO_ID, PLANO_NOVO_ID, ROTAS_DOS_EDITORES_VAZIOS, TREINO_UMA_SESSAO_ID } from './editor-vazio.dados';
import { medirAteABase, SOBRA_NA_BASE } from './sem-faixa-vazia/base-da-janela';
import { abrirRota, type Resolucao } from './sem-faixa-vazia/base';

/**
 * Editor vazio até a base (pedido de 11/12): com o plano novo, a coluna da esquerda da mobilidade não corta o Resumo (altura
 * do conteúdo, sem rolagem própria quando cabe; 01/12: sem caixa vazia embaixo), a área de trabalho vai até a base da janela,
 * o bloco "Adicionar próxima seção" cresce no vazio (com os atalhos "Modelos" e "Colar mobilidade") e volta ao normal com
 * conteúdo; com 10 seções a coluna rola por dentro só quando passa da base da janela, com a barra fina do app; treino e dieta
 * (aluno e modelo) também vão até a base. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const R = (largura: number, altura: number): Resolucao => ({ largura, altura, nome: `${largura}×${altura}` });
const LARGA = R(1920, 1080);
const ULTRA = R(3440, 1440);
const NOTE = R(1280, 720);
const CELULAR = R(390, 844);
/** Notebook baixo (barra do navegador, zoom): o índice de 10 seções passa da janela. */
const BAIXA = R(1280, 600);
/** Ultralarga baixa: o índice de 10 seções e o Resumo, empilhados, passam da janela. */
const ULTRA_BAIXA = R(3440, 800);

async function abrir(page: Page, caminho: string, resolucao: Resolucao, pronta: string | RegExp) {
  const api = await abrirRota(page, { arquivo: '', nome: caminho, caminho, api: ROTAS_DOS_EDITORES_VAZIOS, pronta }, resolucao, false);
  await expect(page.getByText(pronta).first()).toBeVisible();
  await page.waitForTimeout(400);
  return api;
}

/** A caixa no DOM: base, altura e se rola por dentro. */
async function caixa(alvo: Locator) {
  return alvo.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { topo: r.top, base: r.bottom, altura: r.height, rola: el.scrollHeight > el.clientHeight + 1, fina: el.hasAttribute('data-rolagem-fina') };
  });
}

const mobilidadeNova = `/treinador/mobilidades/${PLANO_NOVO_ID.mobilidade}/editar`;

test('mobilidade nova em 3440: Resumo inteiro sem rolagem na coluna da esquerda e a área de trabalho até a base', async ({ page }) => {
  const api = await abrir(page, mobilidadeNova, ULTRA, 'Adicionar próxima seção');
  const esquerda = page.getByTestId('coluna-indice-e-resumo');
  const c = await caixa(esquerda);
  expect(c.rola, 'a coluna da esquerda não rola: o conteúdo cabe').toBe(false);
  // Os três números do Resumo inteiros dentro da coluna (antes ela tinha a altura do editor e cortava os cartões).
  for (const nome of ['Seções', 'Itens', 'Com vídeo']) {
    const r = await esquerda.getByText(nome, { exact: true }).last().boundingBox();
    expect(r, nome).not.toBeNull();
    expect(r!.y + r!.height, `${nome} dentro da coluna`).toBeLessThanOrEqual(c.base);
  }
  const janela = ULTRA.altura;
  // A coluna do editor (o bloco crescido) vai até a base; as laterais, na altura do conteúdo, não passam dela.
  expect(janela - (await caixa(page.getByTestId('adicionar-secao'))).base, 'o bloco vai até a base da janela').toBeLessThanOrEqual(SOBRA_NA_BASE);
  for (const coluna of [esquerda, page.getByTestId('coluna-previa-mobilidade')]) expect((await caixa(coluna)).base).toBeLessThanOrEqual(janela);
  expect(await medirAteABase(page)).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('mobilidade nova em 1920: o Resumo da direita inteiro, colunas até a base e o bloco crescido com os atalhos', async ({ page }) => {
  await abrir(page, mobilidadeNova, LARGA, 'Adicionar próxima seção');
  const direita = page.getByTestId('coluna-resumo-mobilidade');
  expect((await caixa(direita)).rola).toBe(false);
  for (const nome of ['Seções', 'Itens', 'Com vídeo']) await expect(direita.getByText(nome, { exact: true }).last()).toBeInViewport({ ratio: 1 });
  expect(await medirAteABase(page)).toEqual([]);
  // O bloco crescido: o botão e, abaixo, os atalhos, que saem da linha "Seções" (um botão de cada na tela).
  const bloco = page.getByTestId('adicionar-secao');
  expect((await caixa(bloco)).altura).toBeGreaterThan(300);
  const adicionar = await bloco.getByRole('button', { name: 'Adicionar seção' }).boundingBox();
  const modelos = await bloco.getByRole('button', { name: 'Modelos' }).boundingBox();
  await expect(bloco.getByRole('button', { name: 'Colar mobilidade (Docs / PDF)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Modelos', exact: true })).toHaveCount(1);
  expect(modelos!.y).toBeGreaterThan(adicionar!.y + adicionar!.height);
  // O botão no centro do bloco (na horizontal).
  const b = (await bloco.boundingBox())!;
  expect(Math.abs(adicionar!.x + adicionar!.width / 2 - (b.x + b.width / 2))).toBeLessThan(4);

  // Com mais conteúdo (itens novos, abertos), o bloco volta ao tamanho normal e os atalhos voltam à linha "Seções".
  for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'Novo item' }).click();
  await expect(bloco.getByRole('button', { name: 'Modelos' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Modelos', exact: true })).toHaveCount(1);
  expect((await caixa(bloco)).altura).toBeLessThan(220);
  const rolagem = await page.evaluate(() => document.querySelector('[data-testid="adicionar-secao"]')!.getBoundingClientRect().bottom > window.innerHeight);
  expect(rolagem, 'a página rola normalmente').toBe(true);
});

test('mobilidade nova em 1280 e 390: nada corta rolando por dentro e o bloco de adicionar à vista', async ({ page }) => {
  for (const resolucao of [NOTE, CELULAR]) {
    await abrir(page, mobilidadeNova, resolucao, 'Adicionar próxima seção');
    expect(await medirAteABase(page), resolucao.nome).toEqual([]);
    await page.getByRole('button', { name: 'Adicionar seção' }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Adicionar seção' })).toBeInViewport();
    if (resolucao === NOTE) expect((await caixa(page.getByRole('navigation', { name: 'Índice da mobilidade' }))).rola).toBe(false);
  }
});

test('mobilidade com 10 seções em 1280×600: o índice gruda e a lista rola dentro dele, com a barra do app, sem passar da base', async ({ page }) => {
  await abrir(page, `/treinador/mobilidades/${MOBILIDADE_CHEIA_ID}/editar`, BAIXA, /Seção fictícia 10/);
  // Com a página no topo o índice começa perto da base (o Resumo compacto vem antes): rola até ele grudar.
  const indice = page.getByRole('navigation', { name: 'Índice da mobilidade' });
  await page.mouse.move(800, 300);
  await page.mouse.wheel(0, (await caixa(indice)).topo - 16);
  await page.waitForTimeout(400);
  const c = await caixa(indice);
  expect(c.topo, 'o índice grudou').toBeLessThan(120);
  expect(c.base).toBeLessThanOrEqual(BAIXA.altura);
  expect(BAIXA.altura - c.base, 'o índice vai até a base da janela').toBeLessThanOrEqual(SOBRA_NA_BASE);
  // A lista do índice (o `ScrollView` do `IndiceDeSecoes`) rola por dentro, com a barra fina do app no próprio elemento que rola.
  const listas = await indice.evaluate((el) => [...el.querySelectorAll('div')]
    .filter((d) => d.scrollHeight > d.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(d).overflowY))
    .map((d) => d.getAttribute('data-rolagem-fina')));
  expect(listas, 'a lista de 10 seções rola dentro do índice, com a barra fina').toEqual(['tema']);
});

test('mobilidade com 10 seções em 3440×800: a coluna índice + Resumo rola por dentro, até a base, com a barra do app', async ({ page }) => {
  await abrir(page, `/treinador/mobilidades/${MOBILIDADE_CHEIA_ID}/editar`, ULTRA_BAIXA, /Seção fictícia 10/);
  const coluna = page.getByTestId('coluna-indice-e-resumo');
  await page.mouse.move(1700, 400);
  await page.mouse.wheel(0, (await caixa(coluna)).topo - 16);
  await page.waitForTimeout(400);
  const c = await caixa(coluna);
  expect(c.topo, 'a coluna grudou').toBeLessThan(120);
  expect(c.rola, 'índice de 10 seções + Resumo passam da janela e rolam por dentro').toBe(true);
  expect(c.base).toBeLessThanOrEqual(ULTRA_BAIXA.altura);
  expect(ULTRA_BAIXA.altura - c.base).toBeLessThanOrEqual(SOBRA_NA_BASE);
  // A barra fina do `global.css` nas cores do tema claro (o Chromium sem janela esconde as barras: a largura não se mede aqui).
  await expect(coluna).toHaveAttribute('data-rolagem-fina', 'tema');
});

test('mobilidade com 10 seções em 3440: a coluna da esquerda gruda e só rola por dentro se passar da janela', async ({ page }) => {
  await abrir(page, `/treinador/mobilidades/${MOBILIDADE_CHEIA_ID}/editar`, ULTRA, /Seção fictícia 10/);
  // A coluna tem no máximo a janela menos o topo (a mesma conta do Resumo do treino e do total do dia da dieta): com a página
  // no topo ela pode passar da base, e encosta nela depois de grudar. Mede grudada.
  const coluna = page.getByTestId('coluna-indice-e-resumo');
  await page.mouse.move(1700, 400);
  await page.mouse.wheel(0, (await caixa(coluna)).topo - 16);
  await page.waitForTimeout(400);
  const c = await caixa(coluna);
  if (c.rola) {
    expect(c.fina).toBe(true);
    expect(ULTRA.altura - c.base).toBeLessThanOrEqual(SOBRA_NA_BASE);
  }
  expect(c.base).toBeLessThanOrEqual(ULTRA.altura);
});

// Treino e dieta, do aluno e dos modelos do Planejamento: a área de trabalho até a base e nada cortando por dentro.
const OUTROS: [string, string, string | RegExp][] = [
  ['treino novo', `/treinador/treinos/${PLANO_NOVO_ID.treino}/editar`, /ainda não tem sessões/],
  ['treino com 1 sessão vazia', `/treinador/treinos/${TREINO_UMA_SESSAO_ID}/editar`, 'Monte esta sessão'],
  ['dieta nova', `/treinador/dietas/${PLANO_NOVO_ID.dieta}/editar`, /Nenhuma refeição ainda/],
  ['modelo novo de mobilidade', `/treinador/planejamento/modelo/${MODELO_NOVO_ID.mobilidade}/editar`, 'Adicionar próxima seção'],
  ['modelo novo de treino', `/treinador/planejamento/modelo/${MODELO_NOVO_ID.treino}/editar`, /ainda não tem sessões/],
  ['modelo novo de dieta', `/treinador/planejamento/modelo/${MODELO_NOVO_ID.dieta}/editar`, /Nenhuma refeição ainda/],
];
for (const [nome, caminho, pronta] of OUTROS) {
  test(`${nome}: até a base em 1280, 1920, 3440 e 390`, async ({ page }) => {
    for (const resolucao of [NOTE, LARGA, ULTRA, CELULAR]) {
      const api = await abrir(page, caminho, resolucao, pronta);
      expect(await medirAteABase(page), `${nome} em ${resolucao.nome}`).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    }
  });
}
