import { expect, test } from '@playwright/test';

import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { caixaParada } from './layoutEstavel';

const prazoTeste = { terminaEm: '2026-12-22T03:00:00Z', servidorEm: '2026-12-15T03:00:00Z' };
const permissoes = [...new Set([...PERMISSOES_TREINADOR, 'ALUNO_LER', 'CONTA_LER'])];

for (const width of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`reserva espaço para a tarja e abre os detalhes em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, {
        prazoTeste, permissoes, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true },
      })),
      'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0, tamanho: 20 } },
      'GET /minha-conta': erroApi(404, 'Conta ainda indisponível.'),
      'GET /minha-conta/consumo': erroApi(404, 'Conta ainda indisponível.'),
      'GET /minha-conta/planos': { corpo: [] },
    });
    await page.goto('/treinador/alunos');
    const tarja = page.getByTestId('rodape-teste-gratis');
    const ativa = tarja.getByRole('button', { name: 'Teste grátis · faltam 7 dias' });
    await expect(ativa).toBeVisible();
    const areaDaTarja = (await caixaParada(tarja))!;
    const titulo = (await caixaParada(page.getByRole('heading', { name: 'Alunos', exact: true }).first()))!;
    expect(titulo.y + titulo.height).toBeLessThan(areaDaTarja.y);
    expect(areaDaTarja.y + areaDaTarja.height).toBeLessThanOrEqual(850);
    if (width === 390) {
      const menu = (await caixaParada(page.getByRole('menubar')))!;
      expect(areaDaTarja.y + areaDaTarja.height).toBeLessThanOrEqual(menu.y + 1);
    }
    await expect(tarja.getByRole('progressbar')).toBeVisible();
    await expect(tarja.getByRole('button', { name: 'Recolher teste grátis' })).toHaveCount(0);
    await ativa.click();
    const detalhes = page.getByRole('dialog', { name: 'Detalhes do teste grátis' });
    await expect(detalhes.getByText('Seu teste vai até 21/12.')).toBeVisible();
    if (width === 390) {
      await detalhes.getByRole('button', { name: 'Escolher plano' }).click();
      await expect(page).toHaveURL(/\/treinador\/minha-conta/);
    }
  });
}

test('o relógio chega ao fim com hora do servidor e nova leitura do plano pago remove a tarja', async ({ page }) => {
  await page.clock.install();
  let pago = false;
  // O servidor manda a hora dele a cada `/eu`: depois do salto, ela também já passou do fim (o app relê na hora em que zera).
  let passou = false;
  const base = await sessao(page, TREINADOR, {
    prazoTeste: { ...prazoTeste, servidorEm: '2026-12-22T02:59:30Z' }, permissoes,
    perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true },
  });
  const eu = (base['GET /eu'] as { corpo: Record<string, unknown> }).corpo;
  await simularApi(page, {
    ...base,
    'GET /eu': (_p, route) => json(route, pago ? { ...eu, prazoTeste: undefined }
      : passou ? { ...eu, prazoTeste: { ...prazoTeste, servidorEm: '2026-12-22T03:00:01Z' } } : eu),
    'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0, tamanho: 20 } },
    'GET /minha-conta': erroApi(404, 'Conta ainda indisponível.'),
    'GET /minha-conta/consumo': erroApi(404, 'Conta ainda indisponível.'),
    'GET /minha-conta/planos': { corpo: [] },
  });
  await page.goto('/treinador/alunos');
  await expect(page.getByRole('button', { name: /^Teste grátis · 00:00:/ })).toBeVisible();
  passou = true;
  await page.clock.fastForward(31_000);
  // O `fastForward` às vezes não leva o `Date.now()` junto, e o `/eu` só é relido 10 s depois da última leitura: acerta a hora.
  await page.clock.setSystemTime(new Date((await page.evaluate(() => Date.now())) + 31_000));
  await expect(page.getByRole('button', { name: 'Teste grátis terminou' })).toBeVisible();
  pago = true;
  await page.getByRole('button', { name: 'Teste grátis terminou' }).click();
  await page.getByRole('button', { name: 'Escolher plano' }).click();
  await expect(page).toHaveURL(/\/treinador\/minha-conta/);
  await expect(page.getByTestId('rodape-teste-gratis')).toHaveCount(0);
});

test('aluno e treinador sem permissão de consultar a conta não veem a tarja', async ({ page }) => {
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { prazoTeste, permissoes: ['ALUNO_LER'] })),
    'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0, tamanho: 20 } },
  });
  await page.goto('/treinador/alunos');
  await expect(page.getByRole('heading', { name: 'Alunos', exact: true }).first()).toBeVisible();
  await expect(page.getByTestId('rodape-teste-gratis')).toHaveCount(0);

  await simularApi(page, { ...(await sessaoDeAluno(page)), ...(await sessao(page, ALUNO, { prazoTeste })) });
  await page.goto('/aluno/treino');
  await expect(page).toHaveURL(/\/aluno\/treino/);
  await expect(page.getByTestId('rodape-teste-gratis')).toHaveCount(0);
});
