import { expect, test, type Page } from '@playwright/test';

import { sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, sessao, simularApi } from './api-falsa';

/**
 * Pacote da web dividido por área (30/12, docs/planos/pacote-por-area-30-12.md): a entrada não baixa as telas de ninguém, cada
 * pessoa baixa só a própria área, o aluno segue abrindo tudo sem internet e um pedaço que sumiu do servidor não deixa a tela
 * em branco.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const pedaco = (nome: string) => new RegExp(`/_expo/static/js/web/${nome}-[0-9a-f]+\\.js$`);

function anotarPedacos(page: Page): string[] {
  const baixados: string[] = [];
  page.on('request', (pedido) => {
    const caminho = new URL(pedido.url()).pathname;
    if (caminho.startsWith('/_expo/static/js/web/')) baixados.push(caminho);
  });
  return baixados;
}
const baixou = (lista: string[], nome: string) => lista.some((caminho) => pedaco(nome).test(caminho));

async function simularAluno(page: Page) {
  return simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO)),
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
  });
}

test('a escolha da entrada não baixa nenhuma área; a entrada do aluno adianta só a dele', async ({ page }) => {
  await simularApi(page, { 'POST /auth/refresh': erroApi(401, 'Sem sessão.', 'NAO_AUTENTICADO') });
  const baixados = anotarPedacos(page);
  await page.goto('/entrar');
  await expect(page.getByText('Área do aluno')).toBeVisible();
  await page.waitForTimeout(1200);
  for (const nome of ['aluno', 'treinador', 'publicas', '__common']) expect([nome, baixou(baixados, nome)]).toEqual([nome, false]);

  await page.getByText('Área do aluno').click();
  await expect(page).toHaveURL(/\/aluno\/entrar$/);
  await expect.poll(() => baixou(baixados, 'aluno')).toBe(true);
  expect(baixou(baixados, 'treinador')).toBe(false);
});

test('o aluno não baixa o painel do treinador', async ({ page }) => {
  const { errosDaPagina } = await simularAluno(page);
  const baixados = anotarPedacos(page);
  await page.goto('/aluno');
  await expect(page.getByRole('link', { name: 'Treino', exact: true }).first()).toBeVisible();
  expect(baixou(baixados, 'aluno')).toBe(true);
  expect(baixou(baixados, 'treinador')).toBe(false);
  expect(errosDaPagina).toEqual([]);
});

test('pedaço que não chega: explica na tela e "Tentar de novo" abre', async ({ page }) => {
  await simularAluno(page);
  let fora = true;
  await page.route(pedaco('aluno'), (rota) => (fora ? rota.abort() : rota.continue()));
  await page.goto('/aluno');
  // Recarrega uma vez sozinha (versão nova publicada com a página aberta) e, se não resolver, para e explica.
  await expect(page.getByText('Não deu para abrir esta tela')).toBeVisible({ timeout: 20_000 });
  fora = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('link', { name: 'Treino', exact: true }).first()).toBeVisible();
});

test.describe('sem internet', () => {
  test.use({ serviceWorkers: 'allow' });

  test('depois da primeira visita, o aluno abre telas que nunca tinha aberto', async ({ page, context }) => {
    const { errosDaPagina } = await simularAluno(page);
    await page.goto('/aluno');
    await expect(page.getByRole('link', { name: 'Treino', exact: true }).first()).toBeVisible();
    const guardados = () =>
      page.evaluate(async () => {
        const listas = await Promise.all((await caches.keys()).map(async (nome) => (await caches.open(nome)).keys()));
        return listas.flat().map((pedido) => new URL(pedido.url).pathname);
      });
    await expect
      .poll(async () => (await guardados()).filter((caminho) => /\/(?:aluno|__common|entry)-[0-9a-f]+\.js$/.test(caminho)).length, { timeout: 15_000 })
      .toBe(3);
    expect((await guardados()).some((caminho) => pedaco('treinador').test(caminho))).toBe(false);

    await context.setOffline(true);
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('link', { name: 'Histórico', exact: true }).first().click();
      await expect(page).toHaveURL(/\/aluno\/historico/);
      await expect(page.getByText('Não deu para abrir esta tela')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Histórico', level: 1 })).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
    expect(errosDaPagina).toEqual([]);
  });
});
