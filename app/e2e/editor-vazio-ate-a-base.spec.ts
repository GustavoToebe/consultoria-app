import { expect, test, type Locator, type Page } from '@playwright/test';

import { MOBILIDADE_CHEIA_ID, MODELO_NOVO_ID, PLANO_NOVO_ID, ROTAS_DOS_EDITORES_VAZIOS, TREINO_UMA_SESSAO_ID } from './editor-vazio.dados';
import { medirAteABase, SOBRA_NA_BASE } from './sem-faixa-vazia/base-da-janela';
import { abrirRota, type Resolucao } from './sem-faixa-vazia/base';

/**
 * Editor vazio até a base (pedido de 11/12): com o plano novo, o Resumo da direita da mobilidade não corta (altura do
 * conteúdo, sem rolagem própria quando cabe), a área de trabalho vai até a base da janela e, sem seções, o bloco "O plano
 * ainda não tem seções" cresce no vazio com os atalhos "Modelos" e "Colar mobilidade" (14/12, a mobilidade na estrutura do
 * treino); com 10 seções nada corta; treino e dieta (aluno e modelo) também vão até a base. Só dados fictícios.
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
/** O plano novo de mobilidade já nasce com uma seção e um item em branco (`normalizarMobilidade`): o bloco do fim da lista. */
const PRONTA_DA_MOBILIDADE = 'Adicionar próximo item';

/** O bloco tracejado (o ancestral do título com borda `dashed`): a caixa e os botões dele. */
async function blocoTracejado(page: Page, titulo: string) {
  return page.getByText(titulo, { exact: true }).first().evaluate((t) => {
    let b: HTMLElement | null = t as HTMLElement;
    while (b && getComputedStyle(b).borderTopStyle !== 'dashed') b = b.parentElement;
    const r = b!.getBoundingClientRect();
    const botoes = Array.from(b!.querySelectorAll('[role="button"], button')).map((e) => e.getAttribute('aria-label') ?? (e.textContent ?? '').trim());
    return { topo: r.top, base: r.bottom, altura: r.height, x: r.left, largura: r.width, botoes };
  });
}

for (const resolucao of [ULTRA, LARGA]) {
  test(`mobilidade nova em ${resolucao.largura}: o Resumo da direita inteiro, sem rolar por dentro, e a área de trabalho até a base`, async ({ page }) => {
    const api = await abrir(page, mobilidadeNova, resolucao, PRONTA_DA_MOBILIDADE);
    const direita = page.getByTestId('coluna-resumo-mobilidade');
    const c = await caixa(direita);
    expect(c.rola, 'a coluna do Resumo não rola: o conteúdo cabe').toBe(false);
    // Na estrutura do treino (14/12) as colunas começam abaixo da seção: rolada a página até o Resumo, os números aparecem
    // inteiros, sem corte da coluna (que gruda abaixo da barra e não rola por dentro).
    // Seções e itens ficam só no título "Seções" (15/12): o Resumo mostra o que ele não diz, os vídeos e os itens por seção.
    for (const nome of ['Com vídeo', 'Itens por seção']) {
      const rotulo = direita.getByText(nome, { exact: true }).last();
      await rotulo.scrollIntoViewIfNeeded();
      await expect(rotulo).toBeInViewport({ ratio: 1 });
    }
    expect(await medirAteABase(page)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('mobilidade sem seções em 1920: o bloco "O plano ainda não tem seções" cresce até a base com os atalhos e sai com a seção nova', async ({ page }) => {
  const api = await abrir(page, mobilidadeNova, LARGA, PRONTA_DA_MOBILIDADE);
  // Sem seções só depois de excluir a última (com o item em branco ela pergunta antes).
  await page.getByRole('button', { name: /^Excluir seção: / }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir seção' }).click();
  const titulo = 'O plano ainda não tem seções';
  await expect(page.getByText(titulo, { exact: true })).toBeVisible();
  await page.waitForTimeout(400);
  const bloco = await blocoTracejado(page, titulo);
  expect(bloco.botoes).toEqual(['Nova seção', 'Modelos', 'Colar mobilidade (Docs / PDF)']);
  expect(LARGA.altura - bloco.base, 'o bloco vai até a base da janela').toBeLessThanOrEqual(SOBRA_NA_BASE);
  // Um botão de cada na tela (nada repetido fora do bloco).
  await expect(page.getByRole('button', { name: 'Modelos', exact: true })).toHaveCount(1);
  expect(await medirAteABase(page)).toEqual([]);
  await page.getByRole('button', { name: 'Nova seção', exact: true }).click();
  await expect(page.getByText(titulo, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: /^Seção 1, / })).toHaveAttribute('aria-selected', 'true');
  expect(api.errosDaPagina).toEqual([]);
});

test('mobilidade nova em 1280 e 390: nada corta rolando por dentro e o bloco de adicionar à vista', async ({ page }) => {
  for (const resolucao of [NOTE, CELULAR]) {
    await abrir(page, mobilidadeNova, resolucao, PRONTA_DA_MOBILIDADE);
    expect(await medirAteABase(page), resolucao.nome).toEqual([]);
    const novoItem = page.getByRole('button', { name: 'Novo item', exact: true }).first();
    await novoItem.scrollIntoViewIfNeeded();
    await expect(novoItem).toBeInViewport();
    if (resolucao === NOTE) expect((await caixa(page.getByTestId('lista-de-itens'))).rola).toBe(false);
  }
});

test('mobilidade com 10 seções em 1280×600 e 3440×800: nada corta; a lista dos itens gruda e só rola por dentro, com a barra do app, se passar da janela', async ({ page }) => {
  for (const resolucao of [BAIXA, ULTRA_BAIXA]) {
    await abrir(page, `/treinador/mobilidades/${MOBILIDADE_CHEIA_ID}/editar`, resolucao, /Seção fictícia 10/);
    expect(await medirAteABase(page), resolucao.nome).toEqual([]);
    // Rola a página até a lista grudar e mede grudada (a coluna tem no máximo a janela menos o topo).
    const lista = page.getByTestId('lista-de-itens');
    await page.mouse.move(resolucao.largura / 2, 300);
    await page.mouse.wheel(0, (await caixa(lista)).topo - 16);
    await page.waitForTimeout(400);
    const c = await caixa(lista);
    expect(c.base, resolucao.nome).toBeLessThanOrEqual(resolucao.altura);
    if (c.rola) expect(c.fina, `${resolucao.nome}: a barra fina do app`).toBe(true);
  }
});

// Treino e dieta, do aluno e dos modelos do Planejamento: a área de trabalho até a base e nada cortando por dentro.
const OUTROS: [string, string, string | RegExp][] = [
  ['treino novo', `/treinador/treinos/${PLANO_NOVO_ID.treino}/editar`, /ainda não tem sessões/],
  ['treino com 1 sessão vazia', `/treinador/treinos/${TREINO_UMA_SESSAO_ID}/editar`, 'Monte esta sessão'],
  ['dieta nova', `/treinador/dietas/${PLANO_NOVO_ID.dieta}/editar`, /Nenhuma refeição ainda/],
  ['modelo novo de mobilidade', `/treinador/planejamento/modelo/${MODELO_NOVO_ID.mobilidade}/editar`, PRONTA_DA_MOBILIDADE],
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
