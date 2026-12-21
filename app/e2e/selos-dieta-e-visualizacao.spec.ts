import { expect, test, type Locator, type Page } from '@playwright/test';

import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID as ALUNO_DO_TREINO, BIBLIOTECA, PLANO_ID as PLANO_DE_TREINO, planoDetalhe } from './editor-inspetor.dados';
import { ALUNO_ID, detalhe, DIETA, PLANO_ID } from './modo-somente-leitura-dieta.dados';
import { esperarSelos, linhaDoCabecalho, totaisDoCabecalho, totaisDoResumo } from './selosDeContagem';

/**
 * Selos de contagem na dieta e na visualização (12/12, `docs/planos/selos-de-contagem-11-12.md`, "Dieta e visualização"):
 * - visualização do treino: o cabeçalho da sessão fica "Segunda · Treino" em texto e os totais em selos, os mesmos números
 *   do editor (a 1ª sessão do plano fictício: 7 exercícios, 18 séries, 12 de trabalho); em duas colunas, o Resumo também;
 * - visualização do treino: o cartão "Resumo da semana" do editor (12/12), entre o "Plano" e as abas das sessões, com os
 *   mesmos totais que o editor mostra para o mesmo plano e os três blocos (por grupo, por tipo, cardio);
 * - editor da dieta em duas colunas: a coluna da lista recolhe num trilho com os números das refeições, lembrado no aparelho;
 * - dieta: a refeição fechada do editor troca "2 itens · 2 opções" por um selo por número ("2 itens" e "2 opções"; com uma
 *   opção só, só "2 itens"); o título "Refeições" do editor e da visualização segue com os mesmos selos (2 refeições, 5 itens).
 * Só dados fictícios.
 */

const TOTAIS_DA_SESSAO = ['7 exercícios', '18 séries', '12 de trabalho'];
const TOTAIS_DA_DIETA = ['2 refeições', '5 itens'];

async function abrirTreino(page: Page, editar = false, semDiaFixo = false) {
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'BIBLIOTECA_LER', ...(editar ? ['TREINO_ALTERAR', 'TREINO_PUBLICAR'] : [])] })),
    [`GET /alunos/${ALUNO_DO_TREINO}`]: { corpo: { id: ALUNO_DO_TREINO, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_DO_TREINO}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_DE_TREINO}`]: (_p, route) => {
      const d = planoDetalhe(false);
      // Uma sessão sem dia fixo: o "Resumo da semana" ganha o ⓘ "Como a semana é contada".
      if (semDiaFixo) d.rascunho.sessoes[2].diaSemana = null;
      return json(route, d);
    },
  });
  await page.goto(`/treinador/treinos/${PLANO_DE_TREINO}${editar ? '/editar' : ''}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Treino de Aluna Fictícia' })).toBeVisible();
  return api;
}

async function abrirDieta(page: Page, editar: boolean) {
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'BIBLIOTECA_LER'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos/fatores': { corpo: [] },
    [`GET /planos-dieta/${PLANO_ID}`]: (_p, route) => json(route, detalhe(DIETA)),
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}${editar ? '/editar' : ''}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Dieta de Aluna Fictícia' })).toBeVisible();
  return api;
}

/** O título "Refeições" e os selos ao lado: um selo por número, com o texto exato. */
async function esperarTitulo(page: Page) {
  const titulo = page.getByRole('heading', { name: 'Refeições', exact: true }).locator('..');
  for (const t of TOTAIS_DA_DIETA) await expect(titulo.getByText(t, { exact: true })).toBeVisible();
}

/** O cabeçalho da refeição fechada (o botão de abrir): os selos dela e nenhum texto corrido "· N opções". */
const cabecalhoFechado = (page: Page, titulo: string): Locator => page.getByRole('button', { name: `${titulo}, fechado`, exact: true });

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: 900 }); });

    test('visualização do treino: o cabeçalho da sessão com os totais em selos, os números do editor', async ({ page }) => {
      const api = await abrirTreino(page);
      await expect(linhaDoCabecalho(page)).toContainText(/^Segunda · Treino/);
      await esperarSelos(totaisDoCabecalho(page), TOTAIS_DA_SESSAO);
      // A linha corrida de antes ("Segunda · Treino · 7 exercícios · …") não existe mais.
      await expect(page.getByText(/· Treino · \d+ exercícios/)).toHaveCount(0);
      // Em duas colunas o Resumo da sessão fica ao lado, com os mesmos selos; numa coluna, só no cabeçalho.
      if (largura >= 1280) await esperarSelos(totaisDoResumo(page), TOTAIS_DA_SESSAO);
      else await expect(totaisDoResumo(page)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('visualização da dieta: "Refeições" com os selos de refeições e itens', async ({ page }) => {
      const api = await abrirDieta(page, false);
      await esperarTitulo(page);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('editor da dieta: "Refeições" em selos e, numa coluna, a refeição fechada com um selo por número', async ({ page }) => {
      const api = await abrirDieta(page, true);
      await esperarTitulo(page);
      if (largura < 1280) {
        // Café: 2 itens na opção A e 2 opções; almoço: 2 itens e uma opção só (sem selo de opções).
        const cafe = cabecalhoFechado(page, '07:00 · Café da manhã');
        await expect(cafe.getByText('2 itens', { exact: true })).toBeVisible();
        await expect(cafe.getByText('2 opções', { exact: true })).toBeVisible();
        // A linha corrida de antes ("2 itens · 2 opções") não existe mais.
        await expect(cafe.getByText(/itens · \d+ opções/)).toHaveCount(0);
        const almoco = cabecalhoFechado(page, '12:30 · Almoço');
        await expect(almoco.getByText('2 itens', { exact: true })).toBeVisible();
        await expect(almoco.getByText(/opç/)).toHaveCount(0);
        // Aberta, a contagem sai do cabeçalho (os valores da opção A ficam embaixo, como antes).
        await cafe.click();
        await expect(page.getByRole('button', { name: '07:00 · Café da manhã, aberto', exact: true }).getByText('2 opções', { exact: true })).toHaveCount(0);
      } else {
        // Em duas colunas não há refeição fechada: o índice da esquerda segue com a linha de texto (decisão de 12/12).
        await expect(page.getByRole('button', { name: /^Refeição 1 de 2: 07:00 · Café da manhã\. .*2 itens · 2 opções$/ })).toBeVisible();
      }
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

/** O texto dos selos de "Totais da semana", um por selo, na ordem da tela. */
const totaisDaSemana = (page: Page) => page.getByRole('group', { name: 'Totais da semana', exact: true });

for (const largura of [390, 1280]) {
  test(`visualização do treino: o "Resumo da semana" do editor, com os mesmos números, antes das sessões (${largura}px)`, async ({ page: editor, context }) => {
    await editor.setViewportSize({ width: largura, height: 900 });
    await abrirTreino(editor, true);
    await expect(totaisDaSemana(editor)).toBeVisible();
    const doEditor = (await totaisDaSemana(editor).innerText()).replace(/\s+/g, ' ').trim();
    expect(doEditor).toMatch(/\d+ sessões de treino/);
    await editor.close();

    // O mesmo plano na visualização, noutra aba (API simulada própria).
    const page = await context.newPage();
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrirTreino(page);
    await expect(totaisDaSemana(page)).toBeVisible();
    expect((await totaisDaSemana(page).innerText()).replace(/\s+/g, ' ').trim()).toBe(doEditor);
    const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Resumo da semana' }) });
    for (const bloco of ['Séries de trabalho por grupo', 'Séries por tipo', 'Cardio']) await expect(cartao.getByText(bloco, { exact: true })).toBeVisible();
    // Entre o cartão "Plano" e as abas das sessões.
    const y = async (l: Locator) => (await l.boundingBox())?.y ?? NaN;
    const plano = await y(page.getByRole('heading', { name: 'Plano', exact: true }));
    const resumo = await y(page.getByRole('heading', { name: 'Resumo da semana' }));
    const abas = await y(page.getByRole('tab', { name: /Peito e tríceps/ }));
    expect(plano).toBeLessThan(resumo);
    expect(resumo).toBeLessThan(abas);
    // Recolher só esconde o corpo (preferência do aparelho): nenhuma escrita na API.
    await page.getByRole('button', { name: 'Resumo da semana, expandido', exact: true }).click();
    await expect(cartao.getByText('Séries por tipo', { exact: true })).toHaveCount(0);
    await expect(totaisDaSemana(page)).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/'))).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [1280, 1920]) {
  test(`editor da dieta: a coluna da lista recolhe num trilho e a refeição fica com a largura (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrirDieta(page, true);
    const inspetor = page.locator('[id="inspetor-da-dieta"]');
    const antes = (await inspetor.boundingBox())?.width ?? 0;
    await page.getByRole('button', { name: 'Recolher lista de refeições', exact: true }).click();
    const trilho = page.getByRole('group', { name: 'Lista de refeições recolhida', exact: true });
    await expect(trilho).toBeVisible();
    await expect(page.getByRole('button', { name: 'Expandir lista de refeições', exact: true })).toBeFocused();
    await expect(page.getByRole('group', { name: 'Refeições do plano' })).toHaveCount(0);
    await expect.poll(async () => (await inspetor.boundingBox())?.width ?? 0).toBeGreaterThan(antes + 150);
    // O número abre a refeição, como o item da lista.
    await trilho.getByRole('button', { name: 'Refeição 2 de 2: 12:30 · Almoço', exact: true }).click();
    await expect(trilho.getByRole('button', { name: 'Refeição 2 de 2: 12:30 · Almoço', exact: true })).toHaveAttribute('aria-current', 'true');
    await expect(page.getByRole('textbox', { name: 'Nome' }).first()).toHaveValue('Almoço');
    // Lembrado neste aparelho: recarregar mantém recolhida.
    await page.reload();
    await expect(page.getByRole('group', { name: 'Lista de refeições recolhida', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Expandir lista de refeições', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Refeições do plano' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Recolher lista de refeições', exact: true })).toBeFocused();
    expect(api.errosDaPagina).toEqual([]);
  });
}

/** Clica num ponto vazio da faixa do cartão (à direita, na altura do título), fora de botão. */
async function clicarNaBarra(cartao: Locator, fracao = 0.7) {
  const caixa = await cartao.boundingBox();
  await cartao.click({ position: { x: (caixa?.width ?? 0) * fracao, y: 28 } });
}

for (const [onde, editar] of [['editor', true], ['visualização', false]] as const) {
  test(`${onde}: o "Resumo da semana" recolhe e expande pela barra inteira e pelo título; o ⓘ não recolhe (1280px)`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const api = await abrirTreino(page, editar, true);
    const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Resumo da semana' }) });
    const titulo = page.getByRole('button', { name: /^Resumo da semana, / });
    await expect(titulo).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: /^(Recolher|Expandir) resumo da semana$/ })).toHaveCount(0);
    // O meio da barra recolhe; os totais ficam na faixa.
    await clicarNaBarra(cartao);
    await expect(titulo).toHaveAttribute('aria-expanded', 'false');
    await expect(cartao.getByText('Séries por tipo', { exact: true })).toHaveCount(0);
    await expect(totaisDaSemana(page)).toBeVisible();
    // O título expande (e o teclado também: Enter no título recolhe de novo).
    await titulo.click();
    await expect(titulo).toHaveAttribute('aria-expanded', 'true');
    await titulo.focus();
    await page.keyboard.press('Enter');
    await expect(titulo).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press(' ');
    await expect(titulo).toHaveAttribute('aria-expanded', 'true');
    // O ⓘ abre a dica e não mexe no cartão.
    const info = cartao.getByRole('button', { name: 'Como a semana é contada' });
    await info.hover();
    await expect(page.locator('text=Considera cada sessão uma vez na semana. >> visible=true').first()).toBeVisible();
    await info.click();
    await expect(titulo).toHaveAttribute('aria-expanded', 'true');
    if (editar) {
      // A "Configuração do plano" (a mesma peça) também recolhe e expande pela barra, com o resumo à vista.
      const config = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Configuração do plano' }) });
      const botaoDaConfig = page.getByRole('button', { name: /^Configuração do plano, / });
      const antes = await botaoDaConfig.getAttribute('aria-expanded');
      await clicarNaBarra(config, 0.45);
      await expect(botaoDaConfig).not.toHaveAttribute('aria-expanded', antes ?? '');
      await clicarNaBarra(config, 0.45);
      await expect(botaoDaConfig).toHaveAttribute('aria-expanded', antes ?? '');
    }
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [1920, 2560]) {
  test(`Resumo da sessão na coluna: os três totais numa linha só, com os mesmos números (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const api = await abrirTreino(page, true);
    const grupo = totaisDoResumo(page);
    await esperarSelos(grupo, TOTAIS_DA_SESSAO);
    const ys = await Promise.all(TOTAIS_DA_SESSAO.map(async (t) => Math.round((await grupo.getByText(t, { exact: true }).boundingBox())?.y ?? -1)));
    expect(new Set(ys).size).toBe(1);
    // A faixa ocupa a largura do painel: a última coluna termina rente à borda direita do grupo.
    const caixa = await grupo.boundingBox();
    const ultima = await grupo.getByText(TOTAIS_DA_SESSAO[2], { exact: true }).boundingBox();
    expect((caixa?.x ?? 0) + (caixa?.width ?? 0) - ((ultima?.x ?? 0) + (ultima?.width ?? 0))).toBeLessThan(40);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const [onde, editar] of [['editor', true], ['visualização', false]] as const) {
  test(`dieta, ${onde}: o "Resumo da semana" com o total e a média por dia, e recolhe pela barra (1280px)`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const api = await abrirDieta(page, editar);
    const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Resumo da semana' }) });
    // Mesma dieta todos os dias: o dia (471 kcal, o almoço com um item sem valor) × 7, média 471 por dia.
    const selos = page.getByRole('group', { name: 'Totais da semana da dieta', exact: true });
    for (const t of ['2 refeições', '5 itens', '471 kcal/dia']) await expect(selos.getByText(t, { exact: true })).toBeVisible();
    await expect(cartao.getByRole('listitem', { name: 'Calorias na semana: 3297 kcal, 471 kcal/dia · parcial', exact: true })).toBeVisible();
    await expect(cartao.getByText(/^Água: 21(,0)? L na semana \(3(,0)? L por dia\)$/)).toBeVisible();
    // Antes das Refeições.
    const y = async (l: Locator) => (await l.boundingBox())?.y ?? NaN;
    expect(await y(page.getByRole('heading', { name: 'Resumo da semana' }))).toBeLessThan(await y(page.getByRole('heading', { name: 'Refeições', exact: true })));
    // A barra recolhe; os selos ficam; o título expande.
    await clicarNaBarra(cartao);
    await expect(cartao.getByTestId('cartoes-da-semana')).toHaveCount(0);
    await expect(selos).toBeVisible();
    await page.getByRole('button', { name: 'Resumo da semana, recolhido', exact: true }).click();
    await expect(cartao.getByTestId('cartoes-da-semana')).toBeVisible();
    // O ⓘ explica a conta sem recolher. O texto passa de 2 linhas: é popover (15/12), que abre no clique e fecha no Esc.
    const info = cartao.getByRole('button', { name: 'Como a semana é contada' });
    await info.click();
    await expect(page.getByRole('dialog', { name: 'Como a semana é contada' }).getByText(/Soma o Total do dia de cada dia da semana/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Como a semana é contada' })).toHaveCount(0);
    await expect(cartao.getByTestId('cartoes-da-semana')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}
