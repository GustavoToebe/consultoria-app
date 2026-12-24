import { expect, test, type Page } from '@playwright/test';

import type { SessaoConcluidaDoServidor, SessoesConcluidasResponse } from '../src/api/tipos';
import { fazerSerie, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Rodada 2 do APK (01/12): a seta do exercício volta UMA tela, para a divisão (e não empilha outra: a seta da divisão e o
 * voltar do navegador seguem para a lista Treino); o cartão do treino concluído com o selo e o resultado numa linha acima
 * dos botões; o verde de concluído no exercício terminado e na divisão feita na semana ("Fiz em parte" em âmbar). Dados
 * fictícios; relógio na quarta, 21/10/2026: segunda (A) com "Fiz tudo", terça (B) com "Fiz em parte", quarta (C) hoje, sexta (D).
 */
const VERSAO = 't0000000-0000-4000-8000-000000000002';
const LISTA_C = '/aluno/sessao/sc?data=2026-10-21';
const NA_DIVISAO_C = /\/aluno\/sessao\/sc\?data=2026-10-21$/;

const concluida = (sessaoUid: string, data: string, resultado: 'COMPLETA' | 'PARCIAL', minutos: number): SessaoConcluidaDoServidor => ({
  id: `c0000000-0000-4000-8000-${sessaoUid.padStart(12, '0')}`, planoVersaoId: VERSAO, sessaoUid, data, concluida: true, resultado,
  duracaoSegundos: minutos * 60, comentario: null,
});

async function abrir(page: Page, largura = 390, concluidas = [concluida('sa', '2026-10-19', 'COMPLETA', 52), concluida('sb', '2026-10-20', 'PARCIAL', 40)]) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  await page.clock.setFixedTime(new Date('2026-10-21T12:00:00-03:00'));
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
    const lote = (p.corpo as { registros: { id: string }[] }).registros;
    return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  };
  const sessoes = [sessaoFalsa('sa', 'Peito e tríceps', 1, 3), sessaoFalsa('sb', 'Costas e bíceps', 2, 3), sessaoFalsa('sc', 'Pernas e glúteos', 3, 3), sessaoFalsa('sd', 'Ombros', 5, 3)];
  return simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessoes)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': aceitar,
    'POST /aluno/sessoes-concluidas': aceitar,
    'POST /aluno/notas-de-exercicio': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: concluidas.length, sessoes: concluidas } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
  });
}

const voltar = (page: Page) => page.getByRole('button', { name: 'Voltar', exact: true });

test('do exercício a seta volta à divisão; da divisão, à lista Treino; o voltar do navegador não cai no exercício', async ({ page }) => {
  await abrir(page);
  await page.goto('/aluno/treino');
  await page.getByRole('link', { name: /^Divisão C, Pernas e glúteos/ }).click();
  await expect(page).toHaveURL(NA_DIVISAO_C);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/sce1/);
  // Andar para o próximo troca o exercício (não empilha); a seta continua voltando uma tela só.
  await fazerSerie(page, 1, '40', '8');
  await page.getByRole('button', { name: /^Próximo: / }).first().click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/sce2/);
  await voltar(page).click();
  await expect(page).toHaveURL(NA_DIVISAO_C);
  // Treino em andamento: "Continuar", o progresso e a barra do treino; nada de "Começar treino".
  await expect(page.getByRole('button', { name: 'Continuar: Exercício sce1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Começar treino', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Treino em andamento' })).toBeVisible();
  // Voltar do navegador (como o do Android na web): a lista Treino, nunca o exercício de novo.
  await page.goBack();
  await expect(page).toHaveURL(/\/aluno\/treino$/);

  // De novo pela divisão: a seta da divisão leva à lista Treino.
  await page.getByRole('link', { name: /^Divisão C, Pernas e glúteos/ }).click();
  await page.getByRole('button', { name: /^Continuar: / }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/sce1/);
  await voltar(page).click();
  await expect(page).toHaveURL(NA_DIVISAO_C);
  await voltar(page).click();
  await expect(page).toHaveURL(/\/aluno\/treino$/);
});

test('pela barra do treino em andamento: a seta do exercício abre a divisão e a da divisão volta à tela de onde veio', async ({ page }) => {
  await abrir(page);
  await page.goto(LISTA_C);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/sce1/);
  await voltar(page).click();
  await expect(page).toHaveURL(NA_DIVISAO_C);
  // Começado e sem série marcada: já é "Continuar" (antes dizia "Começar treino" de novo).
  await expect(page.getByRole('button', { name: 'Continuar: Exercício sce1' })).toBeVisible();
  await voltar(page).click();
  await page.goto('/aluno/dieta');
  await page.getByRole('button', { name: 'Voltar ao treino', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/sce1/);
  await voltar(page).click();
  await expect(page).toHaveURL(NA_DIVISAO_C);
  await voltar(page).click();
  await expect(page).not.toHaveURL(/\/aluno\/sessao\//);
});

// Desde 15/12 o principal ("Ver resumo") fica dentro do cartão do dia, antes da linha do concluído; o "Reabrir" vem embaixo dela.
for (const largura of [360, 390]) test(`treino concluído: selo e resultado numa linha, entre o "Ver resumo" e o "Reabrir" (${largura})`, async ({ page }) => {
  await abrir(page, largura, [concluida('sc', '2026-10-21', 'PARCIAL', 45)]);
  await page.goto(LISTA_C);
  const selo = page.getByText('Treino concluído', { exact: true }).first();
  const resumo = page.getByText('Fiz em parte · 45 min', { exact: true }).first();
  const verResumo = page.getByRole('button', { name: 'Ver o resumo do treino' }).first();
  const reabrir = page.getByRole('button', { name: 'Reabrir o treino' }).first();
  const [s, r, v, b] = [await caixaParada(selo), await caixaParada(resumo), await caixaParada(verResumo), await caixaParada(reabrir)];
  if (!s || !r || !v || !b) throw new Error('sem caixa');
  expect(v.y + v.height).toBeLessThanOrEqual(Math.min(s.y, r.y));
  // Uma linha só (16 px de altura de linha): o selo nunca quebra palavra.
  expect(s.height).toBeLessThan(24);
  // Mesma linha: o resultado ao lado do selo, e os botões embaixo dos dois.
  expect(Math.abs((s.y + s.height / 2) - (r.y + r.height / 2))).toBeLessThan(8);
  expect(r.x).toBeGreaterThan(s.x + s.width);
  expect(b.y).toBeGreaterThan(Math.max(s.y + s.height, r.y + r.height));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

for (const largura of [390, 1280]) test(`treino de hoje concluído: o principal é "Ver resumo" e "Treinar de novo" fica secundário (${largura})`, async ({ page }) => {
  await abrir(page, largura, [concluida('sc', '2026-10-21', 'PARCIAL', 45)]);
  await page.goto(LISTA_C);
  const verResumo = page.getByRole('button', { name: 'Ver o resumo do treino' });
  const deNovo = page.getByRole('button', { name: 'Treinar de novo', exact: true });
  // Um "Ver resumo" só perto do selo (o do cartão sai; o do rodapé da lista fica) e nada de "Começar"/"Continuar".
  await expect(verResumo).toHaveCount(2);
  await expect(deNovo).toBeVisible();
  await expect(page.getByRole('button', { name: 'Começar treino', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Continuar: / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reabrir o treino' }).first()).toBeVisible();
  // O principal vem antes do secundário e os dois têm alvo de toque de 44 px ou mais. Na web o resumo fica no apoio, que
  // vem depois da lista no DOM: o principal é o "Ver resumo" de lá (o outro é o do rodapé da lista).
  const area = largura < 768 ? page : page.getByRole('complementary', { name: 'Resumo do treino' });
  const [p, s] = [await caixaParada(area.getByRole('button', { name: 'Ver o resumo do treino' }).first()), await caixaParada(deNovo)];
  if (!p || !s) throw new Error('sem caixa');
  expect(s.y).toBeGreaterThan(p.y);
  expect(Math.min(p.height, s.height)).toBeGreaterThanOrEqual(44);
  // "Treinar de novo" faz o que o "Começar treino" fazia: abre o primeiro exercício por fazer, sem desfazer a conclusão.
  await deNovo.click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/sce1/);
  await voltar(page).click();
  await expect(page).toHaveURL(NA_DIVISAO_C);
  await expect(page.getByText('Treino concluído', { exact: true }).first()).toBeVisible();
  await area.getByRole('button', { name: 'Ver o resumo do treino' }).first().click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/concluido\?data=2026-10-21$/);
});

test('web larga, treino da divisão concluído hoje: selo, "Ver resumo" principal e "Treinar de novo"; outro dia segue "Começar"', async ({ page }) => {
  await abrir(page, 1280, [concluida('sc', '2026-10-21', 'COMPLETA', 50), concluida('sa', '2026-10-19', 'COMPLETA', 52)]);
  await page.goto('/aluno/treino?divisao=sc');
  const regiao = page.getByRole('region', { name: 'Treino da divisão' });
  await expect(regiao.getByText('Treino concluído', { exact: true })).toBeVisible();
  await expect(regiao.getByRole('button', { name: 'Treinar de novo', exact: true })).toBeVisible();
  await expect(regiao.getByRole('button', { name: 'Começar treino', exact: true })).toHaveCount(0);
  await regiao.getByRole('button', { name: 'Ver o resumo do treino' }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/concluido\?data=2026-10-21$/);
  // A divisão A foi concluída na segunda: o próximo dia dela é outro, então o principal continua "Começar treino".
  await page.goto('/aluno/treino?divisao=sa');
  await expect(regiao.getByRole('button', { name: 'Começar treino', exact: true })).toBeVisible();
  await expect(regiao.getByRole('button', { name: 'Treinar de novo', exact: true })).toHaveCount(0);
});

test('verde de concluído: o exercício terminado na lista do dia; começado e não terminado fica neutro', async ({ page }) => {
  await abrir(page);
  await page.goto(LISTA_C);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  for (const n of [1, 2, 3]) await fazerSerie(page, n, '40', '8');
  await page.getByRole('button', { name: /^Próximo exercício: / }).first().click();
  await fazerSerie(page, 1, '40', '8');
  await voltar(page).click();
  await expect(page).toHaveURL(NA_DIVISAO_C);
  await expect(page.getByRole('link', { name: 'Abrir Exercício sce1, 3 de 3 séries feitas, concluído' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir Exercício sce2, 1 de 3 séries feitas' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Abrir Exercício sce3, 0 de 3 séries feitas' })).toBeVisible();
  // O terminado tem a borda verde (sucesso); o começado mantém a borda neutra.
  const borda = (nome: string) => page.getByRole('link', { name: nome }).evaluate((el) => getComputedStyle(el).borderTopColor);
  expect(await borda('Abrir Exercício sce1, 3 de 3 séries feitas, concluído')).not.toBe(await borda('Abrir Exercício sce2, 1 de 3 séries feitas'));
});

for (const largura of [390, 1280]) test(`divisões da semana: "Fiz tudo" em verde, "Fiz em parte" em âmbar, sempre com o texto e o dia (${largura})`, async ({ page }) => {
  await abrir(page, largura);
  await page.goto('/aluno/treino');
  await expect(page.getByText('Concluído · seg. 19/10', { exact: true })).toBeVisible();
  await expect(page.getByText('Feito em parte · ter. 20/10', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Concluído · |^Feito em parte · /)).toHaveCount(2);
});

test('a semana vira na segunda: o treino da semana passada não marca a divisão', async ({ page }) => {
  // Domingo, 18/10, é da semana anterior à de 19/10.
  await abrir(page, 390, [concluida('sa', '2026-10-18', 'COMPLETA', 50)]);
  await page.goto('/aluno/treino');
  await expect(page.getByRole('link', { name: /^Divisão A, Peito e tríceps/ })).toBeVisible();
  await expect(page.getByText(/^Concluído · /)).toHaveCount(0);
});
