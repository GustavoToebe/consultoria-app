import { expect, test, type Page } from '@playwright/test';

import { sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Aviso de versão nova da web (D20/D21, 14/12): o export grava a versão em `/version.json` e na meta
 * `overtraining-version`; o app compara as duas ao abrir, ao trocar de tela, ao voltar o foco e a cada 5 minutos.
 * Desde 28/12 a troca é automática (`troca-automatica-28-12.spec.ts`) e a barra só aparece depois de 30 minutos sem poder
 * trocar. Aqui o HTML não muda (só o `/version.json`), então a troca automática nunca acontece e a barra é o que se confere.
 * Aqui o `/version.json` é trocado por `page.route` para simular um deploy novo. Só dados fictícios.
 */
const OUTRA_VERSAO = 'ffffffffffff';
const ROTAS = {
  'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
  'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
  'GET /alunos': { corpo: { itens: [], total: 0 } },
};
const barra = (page: Page) => page.getByTestId('barra-atualizacao-pwa');

/** Meia hora sem a troca ser possível: a barra aparece. */
const passarMeiaHora = async (page: Page) => {
  await page.waitForTimeout(500);
  await page.clock.fastForward('31:00');
};

/** `versao`: a publicada; nula = a mesma embutida na página (nada de novo). */
async function publicar(page: Page, versao: string | null, status = 200) {
  await page.unroute('**/version.json');
  await page.route('**/version.json', async (rota) => {
    if (status !== 200) return rota.fulfill({ status, body: 'erro' });
    const embutida = versao ?? (await page.locator('meta[name="overtraining-version"]').getAttribute('content'));
    return rota.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ versao: embutida, versaoMinima: null }) });
  });
}

for (const largura of [390, 1280]) {
  test(`sem deploy novo (ou com o /version.json fora do ar) não há aviso (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await simularApi(page, { ...(await sessao(page, TREINADOR)), ...ROTAS });
    await publicar(page, null);
    await page.goto('/treinador/alunos/novo');
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    await expect(page.locator('meta[name="overtraining-version"]')).toHaveAttribute('content', /^[0-9a-f]{12}$/);
    await expect(barra(page)).toHaveCount(0);

    await publicar(page, null, 500);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(barra(page)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`deploy novo: aviso, "Depois" até a próxima tela e "Atualizar" pela guarda de saída (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.clock.install();
    const { errosDaPagina } = await simularApi(page, { ...(await sessao(page, TREINADOR)), ...ROTAS });
    await publicar(page, null);
    await page.goto('/treinador/alunos/novo');
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    await expect(barra(page)).toHaveCount(0);

    // O deploy sai com a aba aberta: a volta do foco confere de novo.
    await publicar(page, OUTRA_VERSAO);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(barra(page)).toHaveCount(0);
    await passarMeiaHora(page);
    await expect(barra(page)).toBeVisible();
    await expect(barra(page)).toContainText('Nova versão do Overtraining disponível');
    await expect(barra(page).getByRole('button', { name: 'Ver o que mudou' })).toHaveCount(0);
    await page.screenshot({ path: `test-results/versao-do-app-barra-${largura}.png` });

    // "Depois" esconde nesta tela.
    await barra(page).getByRole('button', { name: 'Lembrar depois da versão nova' }).click();
    await expect(barra(page)).toHaveCount(0);

    // Com alteração não salva, "Atualizar" pergunta antes; "Continuar editando" não perde nada.
    await page.goto('/treinador/alunos/novo');
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    await passarMeiaHora(page);
    await expect(barra(page)).toBeVisible();
    const nome = page.getByLabel('Nome', { exact: true });
    await nome.fill('Aluno Fictício da Versão');
    await barra(page).getByRole('button', { name: 'Atualizar para a versão nova' }).click();
    await expect(page.getByText('Sair sem salvar?', { exact: true })).toBeVisible();
    await page.screenshot({ path: `test-results/versao-do-app-guarda-${largura}.png` });
    await page.getByRole('button', { name: 'Continuar editando', exact: true }).click();
    await expect(page.getByText('Sair sem salvar?', { exact: true })).toHaveCount(0);
    await expect(nome).toHaveValue('Aluno Fictício da Versão');

    // "Sair sem salvar" recarrega na versão nova, sem o aviso do navegador por cima.
    let avisoDoNavegador = false;
    page.on('dialog', (d) => { avisoDoNavegador = true; void d.dismiss(); });
    await barra(page).getByRole('button', { name: 'Atualizar para a versão nova' }).click();
    await publicar(page, null);
    const recarregou = page.waitForEvent('load');
    await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await recarregou;
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('');
    await expect(barra(page)).toHaveCount(0);
    expect(avisoDoNavegador).toBe(false);
    expect(errosDaPagina).toEqual([]);
  });

  test(`"Atualizar" que volta na versão antiga não deixa o aviso voltando a cada recarregar (${largura}px)`, async ({ page }) => {
    // Hotfix de 15/12: o navegador recarregava a página antiga e o aviso voltava em seguida, sem fim.
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await simularApi(page, { ...(await sessao(page, TREINADOR)), ...ROTAS });
    await page.clock.install();
    await publicar(page, OUTRA_VERSAO);
    await page.goto('/treinador/alunos/novo');
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    await passarMeiaHora(page);
    await expect(barra(page)).toBeVisible();
    const recarregou = page.waitForEvent('load');
    await barra(page).getByRole('button', { name: 'Atualizar para a versão nova' }).click();
    await recarregou;
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    // O servidor segue publicando a outra versão e a página voltou com a mesma: o aviso não insiste nesta aba.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForTimeout(500);
    await expect(barra(page)).toHaveCount(0);
    // Um deploy mais novo que esse volta a avisar.
    await publicar(page, 'eeeeeeeeeeee');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await passarMeiaHora(page);
    await expect(barra(page)).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}
