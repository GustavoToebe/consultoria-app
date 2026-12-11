import { expect, test, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { abrirPasta, cartaoDoModo, comContaDoModo, consultoriaComPadrao, contaDoModo, novoNaPasta, PLANO_NOVO_ID, radioDoModo } from './modo-simples.dados';

/**
 * "Novo treino" com a escolha do modo do editor (`docs/planos/modo-simples-do-editor.md`, D5, D6 e D16, e P2/P5 de
 * `modo-simples-padrao-e-conta.md`): sem preferência, pré-marca o padrão da consultoria e o selo "Recomendado" do Simples
 * aparece só com o padrão Simples; "Usar este modo nos próximos treinos" grava a preferência (no aparelho e na conta) e o
 * editor abre com `?modo=`; dieta e mobilidade não têm a seção; "Aparência e preferências" tem a linha "Modo do editor de
 * treino" e o "Restaurar padrão" a volta a "Usar o padrão da consultoria". Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const preferencias = (page: Page) => page.evaluate((u) => localStorage.getItem(`treinos:${u}:preferencias`) ?? '', TREINADOR.id);

for (const largura of [390, 1280]) {
  test(`sem preferência e padrão Simples: Simples recomendado; Avançado com o interruptor grava e o próximo já abre no Avançado (${largura}px)`, async ({ page }) => {
    const { api, pasta } = await abrirPasta(page, largura, 'CLARO', {}, 'SIMPLES');
    const folha = await novoNaPasta(page, pasta);
    const simples = cartaoDoModo(folha, 'Simples');
    const avancado = cartaoDoModo(folha, 'Avançado');
    await expect(simples).toBeChecked();
    await expect(simples).toHaveAccessibleName(/^Simples, recomendado\. Uma linha por exercício: séries, repetições e descanso/);
    await expect(simples.getByText('Recomendado', { exact: true })).toBeVisible();
    await expect(avancado).not.toBeChecked();
    await expect(folha.getByText('Tabela completa: aquecimento, feeder, back off, técnicas e % de carga.', { exact: true })).toBeVisible();
    await expect(folha.getByText('Dá para abrir um treino simples no avançado depois, sem perder nada.', { exact: true })).toBeVisible();
    const lembrar = folha.getByRole('switch', { name: /^Usar este modo nos próximos treinos/ });
    await expect(lembrar).not.toBeChecked();

    // Teclado: só o marcado no Tab; seta para a direita marca o Avançado, para a esquerda volta.
    await expect(simples).toHaveAttribute('tabindex', '0');
    await expect(avancado).toHaveAttribute('tabindex', '-1');
    await simples.focus();
    await page.keyboard.press('ArrowRight');
    await expect(avancado).toBeChecked();
    await expect(avancado).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(simples).toBeChecked();

    await avancado.click();
    await expect(avancado).toBeChecked();
    await lembrar.click();
    await expect(lembrar).toBeChecked();
    await folha.getByRole('button', { name: 'Criar e abrir', exact: true }).click();

    // O editor mora em `…/editar` desde a Frente 4 (D5); a visualização ficou no `/:id`.
    await expect(page).toHaveURL(new RegExp(`/treinador/treinos/${PLANO_NOVO_ID}/editar\\?modo=avancado`));
    await expect.poll(() => preferencias(page)).toContain('"modoDoEditor":"AVANCADO"');
    await expect.poll(() => contaDoModo(page)?.envios).toEqual(['AVANCADO']);
    await expect(radioDoModo(page, 'Avançado')).toBeChecked();

    // O próximo "Novo treino" já vem no Avançado (a preferência vence o padrão) e com o interruptor ligado; o selo segue o
    // padrão da consultoria (P2), então continua no Simples.
    const segunda = await abrirPasta(page, largura, 'CLARO', {}, 'SIMPLES');
    const outra = await novoNaPasta(page, segunda.pasta);
    await expect(cartaoDoModo(outra, 'Avançado')).toBeChecked();
    await expect(cartaoDoModo(outra, 'Simples')).not.toBeChecked();
    await expect(cartaoDoModo(outra, 'Simples')).toHaveAccessibleName(/^Simples, recomendado\. /);
    await expect(outra.getByRole('switch', { name: /^Usar este modo nos próximos treinos/ })).toBeChecked();
    expect(api.errosDaPagina).toEqual([]);
    expect(segunda.api.errosDaPagina).toEqual([]);
  });
}

test('sem o interruptor: abre no Simples pela URL e a preferência continua nula', async ({ page }) => {
  const { api, pasta } = await abrirPasta(page, 1280, 'CLARO', {}, 'SIMPLES');
  const folha = await novoNaPasta(page, pasta);
  await folha.getByRole('button', { name: 'Criar e abrir', exact: true }).click();
  // O editor mora em `…/editar` desde a Frente 4 (D5); a visualização ficou no `/:id`.
  await expect(page).toHaveURL(new RegExp(`/treinador/treinos/${PLANO_NOVO_ID}/editar\\?modo=simples`));
  await expect(radioDoModo(page, 'Simples')).toBeChecked();
  expect(await preferencias(page)).not.toMatch(/"modoDoEditor":"(SIMPLES|AVANCADO)"/);
  const post = api.pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/planos-treino'));
  expect(post?.corpo).not.toHaveProperty('modo');
  expect(contaDoModo(page)?.envios).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem preferência e sem o padrão na API: Avançado marcado, sem o selo', async ({ page }) => {
  const { api, pasta } = await abrirPasta(page, 1280);
  const folha = await novoNaPasta(page, pasta);
  await expect(cartaoDoModo(folha, 'Avançado')).toBeChecked();
  await expect(cartaoDoModo(folha, 'Simples')).toHaveAccessibleName(/^Simples\. /);
  await expect(folha.getByText('Recomendado', { exact: true })).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`nova dieta e nova mobilidade não perguntam o modo (${largura}px)`, async ({ page }) => {
    const { api, pasta } = await abrirPasta(page, largura);
    for (const [aba, botao] of [[/^Dieta/, 'Nova dieta'], [/^Mobilidade/, 'Nova mobilidade']] as const) {
      const folha = await novoNaPasta(page, pasta, botao, aba);
      await expect(folha.getByRole('button', { name: 'Criar e abrir', exact: true })).toBeVisible();
      await expect(folha.getByRole('radiogroup', { name: 'Como você quer montar' })).toHaveCount(0);
      await expect(folha.getByRole('switch', { name: /^Usar este modo nos próximos treinos/ })).toHaveCount(0);
      await folha.getByRole('button', { name: 'Cancelar', exact: true }).click();
      await expect(folha).toHaveCount(0);
    }
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('Aparência e preferências: "Modo do editor de treino" e o Restaurar padrão volta a "Usar o padrão da consultoria"', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript((u) => {
    if (localStorage.getItem(`treinos:${u}:preferencias`) === null) localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: 'CLARO', modoDoEditor: 'AVANCADO' }));
  }, TREINADOR.id);
  const { errosDaPagina } = await simularApi(page, {
    ...comContaDoModo(page, await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR }), 'AVANCADO'),
    ...consultoriaComPadrao('AVANCADO'),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
  });
  await page.goto('/treinador/ajustes', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();
  await expect(page.getByText('Modo do editor de treino', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Como o editor abre os treinos, na sua conta e em todos os aparelhos. O treino é o mesmo nos dois modos.', { exact: true })).toBeVisible();
  const grupo = page.getByRole('radiogroup', { name: 'Modo do editor de treino' });
  await expect(grupo.getByRole('radio')).toHaveCount(3);
  await expect(grupo.getByRole('radio', { name: 'Avançado', exact: true })).toBeChecked();

  await grupo.getByRole('radio', { name: 'Simples', exact: true }).click();
  await expect.poll(() => preferencias(page)).toContain('"modoDoEditor":"SIMPLES"');

  await page.getByRole('button', { name: 'Restaurar padrão' }).click();
  await page.getByRole('alertdialog', { name: 'Restaurar as preferências?' }).getByRole('button', { name: 'Restaurar', exact: true }).click();
  await expect(grupo.getByRole('radio', { name: 'Usar o padrão da consultoria (Avançado)', exact: true })).toBeChecked();
  await expect.poll(() => contaDoModo(page)?.envios).toEqual(['SIMPLES', null]);
  await expect.poll(() => preferencias(page)).not.toMatch(/"modoDoEditor":"(SIMPLES|AVANCADO)"/);
  expect(errosDaPagina).toEqual([]);
});
