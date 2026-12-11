import { expect, test, type Page } from '@playwright/test';

import { json, simularApi } from './api-falsa';
import { abrirColecoes, QUESTIONARIOS, rotasDaPaginacao, SEMANAS } from './planejamento-paginacao.dados';

/**
 * Paginação das listas do Planejamento (T-006, 01/12): 20 por página, "X–Y de N", pontas desabilitadas, página atual
 * (`aria-current`), a coleção que atravessa a página com o total dela, busca e chip voltam à página 1, `?pagina=` sobrevive a
 * abrir um modelo e voltar (sem passo a mais no histórico), `?pagina=` inválida vai à ponta, lista com até 20 sem paginação e
 * a lista de questionários de atualização. Em 1280 e 390 (compacta). Só dados fictícios.
 */
const navegacao = (page: Page) => page.getByRole('navigation', { name: 'Paginação de semanas de treino' });
const editar = (page: Page) => page.getByRole('button', { name: 'Editar', exact: true });
const pagina = (page: Page) => new URL(page.url()).searchParams.get('pagina');

for (const largura of [1280, 390]) {
  const larga = largura >= 768;
  test(`semanas de treino: páginas de 20, coleções, busca, chip, voltar do editor e ?pagina inválida (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const hipertrofia03 = SEMANAS.find((s) => s.nome === 'Semana de hipertrofia 03')!;
    const { naoTratadas, errosDaPagina } = await simularApi(page, await rotasDaPaginacao(page, {
      'GET /exercicios': { corpo: [] },
      [`GET /receitas/${hipertrofia03.id}`]: (_p, route) => json(route, hipertrofia03),
    }));
    // Um passo antes no histórico: o voltar duplo do fim prova que trocar de página não empilhou passos.
    await page.goto('/treinador/planejamento?aba=dieta');
    await expect(page.getByRole('heading', { level: 1, name: 'Planejamento' })).toBeVisible();
    await page.goto('/treinador/planejamento?aba=treino');
    await expect(navegacao(page)).toBeVisible();
    await abrirColecoes(page);

    // Página 1: Força (18) inteira e 2 da Hipertrofia, que mostra o total dela.
    await expect(editar(page)).toHaveCount(20);
    await expect(navegacao(page).getByText('1–20 de 47')).toBeVisible();
    await expect(page.getByText('14 modelos · 2 nesta página')).toBeVisible();
    await expect(page.getByText('18 modelos', { exact: true })).toBeVisible();
    await expect(page.getByText('Semana avulsa 01', { exact: true })).toHaveCount(0);
    await expect(navegacao(page).getByRole('button', { name: 'Anterior' })).toBeDisabled();
    if (larga) await expect(navegacao(page).locator('[aria-current="page"]')).toHaveText('1');
    else await expect(navegacao(page).getByText('Página 1 de 3')).toBeVisible();

    // Próxima: página 2 no endereço, Hipertrofia continua e Sem coleção começa; o foco vai para o começo da lista.
    await navegacao(page).getByRole('button', { name: 'Próxima' }).click();
    await expect(navegacao(page).getByText('21–40 de 47')).toBeVisible();
    expect(pagina(page)).toBe('2');
    await expect(page.locator('#inicio-dos-modelos')).toBeFocused();
    // A tela rolou até o começo da lista: a faixa da primeira coleção da página está no alto da janela.
    await expect.poll(async () => (await page.getByRole('button', { name: /^Hipertrofia, / }).boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect((await page.getByRole('button', { name: /^Hipertrofia, / }).boundingBox())!.y).toBeLessThan(300);
    await abrirColecoes(page);
    await expect(editar(page)).toHaveCount(20);
    await expect(page.getByText('14 modelos · 12 nesta página')).toBeVisible();
    await expect(page.getByText('15 modelos · 8 nesta página')).toBeVisible();
    await expect(page.getByText('Semana de força 01', { exact: true })).toHaveCount(0);
    if (larga) await expect(navegacao(page).locator('[aria-current="page"]')).toHaveText('2');

    // Abrir um modelo e voltar: a mesma página (as coleções nascem fechadas de novo, 4.8).
    expect(naoTratadas).toEqual([]);
    await editar(page).first().click();
    // O editor mora em `…/editar` desde a Frente 4 (D5); a visualização ficou no `/:id`.
    await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${hipertrofia03.id}/editar`));
    await page.goBack();
    await expect(navegacao(page).getByText('21–40 de 47')).toBeVisible();
    expect(pagina(page)).toBe('2');
    // O passo anterior é a aba Dieta, não a página 1: `setParams` substituiu o passo em vez de empilhar.
    await page.goBack();
    await expect(page).toHaveURL(/aba=dieta/);
    await page.goForward();
    await expect(navegacao(page).getByText('21–40 de 47')).toBeVisible();

    // Busca volta à página 1.
    await page.getByRole('textbox', { name: 'Buscar modelo', exact: true }).fill('semana');
    await expect(navegacao(page).getByText('1–20 de 47')).toBeVisible();
    expect(pagina(page)).toBeNull();
    await page.getByRole('textbox', { name: 'Buscar modelo', exact: true }).fill('avulsa');
    await expect(navegacao(page)).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Buscar modelo', exact: true }).fill('');

    // Trocar de chip volta à página 1; Dias de treino (6) não pagina.
    await navegacao(page).getByRole('button', { name: 'Próxima' }).click();
    expect(pagina(page)).toBe('2');
    await page.getByRole('radio', { name: 'Dias de treino' }).click();
    await expect(page.getByText('Dia fictício 06', { exact: true })).toBeAttached();
    expect(pagina(page)).toBeNull();
    expect(new URL(page.url()).searchParams.get('tipo')).toBe('sessao_treino');
    await expect(page.getByRole('navigation', { name: /^Paginação/ })).toHaveCount(0);

    // `?pagina=` além da última vai à última; texto vale a primeira.
    await page.goto('/treinador/planejamento?aba=treino&pagina=99');
    await expect(navegacao(page).getByText('41–47 de 47')).toBeVisible();
    await expect(navegacao(page).getByRole('button', { name: 'Próxima' })).toBeDisabled();
    await page.goto('/treinador/planejamento?aba=treino&pagina=abc');
    await expect(navegacao(page).getByText('1–20 de 47')).toBeVisible();

    // `?novo=1` abre o formulário e sai do endereço sem levar a página junto.
    await page.goto('/treinador/planejamento?aba=treino&pagina=2&novo=1');
    await expect(page.getByRole('dialog', { name: 'Nova semana de treino' })).toBeVisible();
    await expect.poll(() => new URL(page.url()).searchParams.get('novo')).toBeNull();
    expect(pagina(page)).toBe('2');
    expect(errosDaPagina).toEqual([]);
  });

  test(`questionários de atualização: 24 em duas páginas, busca volta à primeira (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await simularApi(page, await rotasDaPaginacao(page));
    await page.goto('/treinador/planejamento?aba=atualizacao');
    const nav = page.getByRole('navigation', { name: 'Paginação de questionários de atualização' });
    await expect(nav.getByText('1–20 de 24')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mais ações de Check-in/ })).toHaveCount(20);
    await nav.getByRole('button', { name: 'Próxima' }).click();
    await expect(nav.getByText('21–24 de 24')).toBeVisible();
    await expect(page.getByText(QUESTIONARIOS[23].nome, { exact: true })).toBeVisible();
    await expect(page.getByText(QUESTIONARIOS[0].nome, { exact: true })).toHaveCount(0);
    await expect(nav.getByRole('button', { name: 'Próxima' })).toBeDisabled();
    expect(pagina(page)).toBe('2');
    await page.getByRole('textbox', { name: 'Buscar questionário' }).fill('fictício 2');
    await expect(page.getByText('Check-in fictício 20', { exact: true })).toBeVisible();
    expect(pagina(page)).toBeNull();
    await expect(nav).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
