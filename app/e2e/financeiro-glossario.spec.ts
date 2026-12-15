import { expect, test, type Page } from '@playwright/test';

import { simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { estadoFinanceiro, INADIMPLENTE, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';

/**
 * Financeiro › Visão geral (14/12, `docs/planos/glossario-de-metricas-15-12.md`): o ⓘ de cada número com a definição de
 * sempre e o "Como calculamos estes números" no glossário de métricas (recolhido, lembrado, "ver mais", sem buraco, com os
 * "Períodos e limites dos dados"). Só dados fictícios.
 */

/** As definições de antes do pedido (copiadas da `main` de 14/12), palavra por palavra. */
const DEFINICOES: [string, string][] = [
  ['Recebido no período', 'Soma das cobranças pagas no período, pela data do pagamento.'],
  ['A receber', 'Cobranças em aberto com vencimento de hoje em diante.'],
  ['Vencidas', 'Todas as cobranças em aberto com vencimento anterior a hoje (horário de Brasília), de qualquer data: não muda com o período. É o mesmo número do Início.'],
  ['Venceu neste período', 'Das vencidas, só as que têm o vencimento dentro do período escolhido. É a base da inadimplência.'],
  ['Inadimplência', 'Entre as cobranças que já venceram no período e não foram canceladas, a parte do valor que segue em aberto.'],
  ['Receita recorrente mensal', 'Contratações ativas, sem parcela única, com o valor dividido pelos meses da periodicidade do plano.'],
];
const TERMOS = ['Recebido', 'A receber', 'Vencidas', 'Venceu neste período', 'Inadimplência', 'Receita recorrente mensal'];

async function abrir(page: Page, largura = 1920) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await fixarHoje(page);
  const estado = estadoFinanceiro({ inadimplentes: [INADIMPLENTE] });
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
  await page.goto('/treinador/financeiro');
  await expect(page.getByLabel(/^Recebido no período: /)).toBeVisible();
  return api;
}

async function textoDaDica(page: Page, rotulo: string) {
  const botao = page.getByRole('button', { name: `Sobre ${rotulo}`, exact: true }).first();
  const id = await botao.getAttribute('aria-describedby');
  return page.evaluate((i) => document.getElementById(i!)?.textContent, id);
}

test('o ⓘ de cada número tem a definição de sempre', async ({ page }) => {
  const { errosDaPagina } = await abrir(page);
  for (const [rotulo, definicao] of DEFINICOES) expect(await textoDaDica(page, rotulo), rotulo).toBe(definicao);
  // Pagantes e valor médio não têm definição no glossário: sem ⓘ (nada inventado).
  await expect(page.getByRole('button', { name: 'Sobre Alunos pagantes' })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [1920, 1280, 390]) {
  test(`${largura}px: "Como calculamos" usa o glossário (recolhido, lembrado), com todas as definições e os limites`, async ({ page }) => {
    await abrir(page, largura);
    const botao = page.getByRole('button', { name: /^Como calculamos estes números, / });
    await expect(botao).toHaveAttribute('aria-expanded', 'false');
    await botao.click();
    const glossario = page.getByTestId('glossario-financeiro');
    await expect(glossario).toBeVisible();
    while (await glossario.getByRole('button', { name: /^Ver mais: / }).count()) await glossario.getByRole('button', { name: /^Ver mais: / }).first().click();
    for (const t of TERMOS) await expect(glossario.getByText(t, { exact: true })).toBeVisible();
    for (const [, d] of DEFINICOES) await expect(glossario.getByText(d, { exact: true })).toBeVisible();
    await expect(glossario.getByRole('heading', { name: 'Períodos e limites dos dados', level: 3 })).toBeVisible();
    // Sem buraco: os itens de cada linha cobrem a largura da lista.
    const lista = glossario.getByRole('list').first();
    const largo = (await lista.boundingBox())!.width;
    const itens = await lista.getByRole('listitem').evaluateAll((els) => els.map((e) => e.parentElement!.getBoundingClientRect().toJSON()));
    const porLinha = new Map<number, number[]>();
    for (const c of itens) porLinha.set(Math.round(c.y), [...(porLinha.get(Math.round(c.y)) ?? []), c.width]);
    for (const w of porLinha.values()) expect(w.reduce((a, b) => a + b, 0) + 24 * (w.length - 1)).toBeGreaterThan(largo - 4);
    await page.reload();
    await expect(page.getByRole('button', { name: /^Como calculamos estes números, / })).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`), TREINADOR.id)).toContain('glossario-aberto:financeiro');
  });
}
