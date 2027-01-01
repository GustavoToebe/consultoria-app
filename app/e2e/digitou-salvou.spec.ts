import { expect, test, type Page } from '@playwright/test';

import type { RegistroEnvio } from '../src/api/tipos';
import { abrirSerie, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * "Digitou, salvou" (28/12, `docs/planos/digitou-salvou.md`): o aluno preencheu, não tocou em nada e saiu; as séries chegam ao
 * servidor. Só o peso espera o ✓; o de outro dia espera a revisão. Treino fictício de dois exercícios de três séries.
 */
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';

async function abrir(page: Page, dia = '2026-10-19', exercicios = 2) {
  await page.clock.setFixedTime(new Date(`${dia}T12:00:00-03:00`));
  const enviados: RegistroEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Peito e tríceps', 1, exercicios)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      enviados.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  return { ...api, enviados, valores: () => enviados.map((r) => [r.data, r.carga, r.repeticoes, r.concluida]) };
}
const carga = (page: Page, n: number) => page.getByRole('textbox', { name: new RegExp(`^Carga da série ${n}, em `) });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
async function digitar(page: Page, n: number, kg: string, r?: string) {
  await abrirSerie(page, n);
  await carga(page, n).fill(kg);
  if (r) await reps(page, n).fill(r);
}
/** Bloquear o celular ou trocar de app: a página fica escondida. */
const esconder = (page: Page) => page.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
});

test('digitou tudo, não tocou no ✓ e bloqueou o celular: as séries são enviadas uma vez', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await digitar(page, 1, '40', '10');
  await digitar(page, 2, '42', '8');
  await esconder(page);
  await expect.poll(() => api.valores()).toEqual([['2026-10-19', 40, 10, true], ['2026-10-19', 42, 8, true]]);
  expect(new Set(api.enviados.map((r) => r.id)).size).toBe(2);
  expect(api.errosDaPagina).toEqual([]);
});

test('trocar de série salva a anterior e avisa; "Desfazer" desmarca e ela não volta a se salvar', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await digitar(page, 1, '40', '10');
  await abrirSerie(page, 2);
  await expect(page.getByText('Série 1 salva', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(() => api.enviados.at(-1)?.concluida).toBe(false);
  await esconder(page);
  await page.waitForTimeout(500);
  expect(api.enviados.at(-1)?.concluida).toBe(false);
});

test('fechado à força logo depois de digitar: ao abrir de novo a série é enviada', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  // Sem `pagehide` nem `visibilitychange`: o processo morreu, só ficou o que cada tecla guardou.
  await page.evaluate(() => { for (const t of ['pagehide', 'visibilitychange']) window.addEventListener(t, (e) => e.stopImmediatePropagation(), true); });
  await digitar(page, 1, '40', '10');
  await page.goto('/aluno');
  await expect.poll(() => api.valores()).toEqual([['2026-10-19', 40, 10, true]]);
});

test('só o peso não se salva; o ✓ grava sem repetições', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await digitar(page, 1, '40');
  await expect(page.getByText('Faltam as repetições. Se não quiser anotar, toque no ✓', { exact: true })).toBeVisible();
  await abrirSerie(page, 2);
  await page.waitForTimeout(500);
  expect(api.enviados).toEqual([]);
  await abrirSerie(page, 1);
  await marcar(page, 1).click();
  await expect.poll(() => api.valores()).toEqual([['2026-10-19', 40, null, true]]);
});

test('dois dias depois: revisa e salva na data do treino', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await digitar(page, 1, '40');
  await page.clock.setFixedTime(new Date('2026-10-21T12:00:00-03:00'));
  await page.goto('/aluno');
  await expect(page.getByText('Você tem um treino de segunda-feira sem salvar', { exact: true })).toBeVisible();
  expect(api.enviados).toEqual([]);
  await page.getByRole('button', { name: 'Revisar e salvar', exact: true }).click();
  await expect(page.getByText(/série 1: 40 kg, sem repetições$/)).toBeVisible();
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect.poll(() => api.valores()).toEqual([['2026-10-19', 40, null, true]]);
  await expect(page.getByText(/sem salvar$/)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('digitou tudo e foi direto concluir: as séries se salvam e a tela diz "Fiz tudo"', async ({ page }) => {
  const api = await abrir(page, '2026-10-19', 1);
  await page.goto(EXERCICIO);
  for (const n of [1, 2, 3]) await digitar(page, n, '40', '10');
  await page.getByRole('button', { name: /^(Revisar e concluir|Concluir) treino$/ }).last().click();
  await expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
  await expect(page.getByLabel('Fiz tudo', { exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel('Fiz em parte', { exact: true }).click();
  await expect(page.getByLabel('Fiz em parte', { exact: true })).toHaveAttribute('aria-checked', 'true');
  expect(api.errosDaPagina).toEqual([]);
});

test('"Marcar todas" sem internet grava só o digitado, uma vez por série, e "Desfazer" volta', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  // Só o peso na série 1; as outras duas em branco, mesmo com sugestão na tela.
  await digitar(page, 1, '40');
  await page.context().setOffline(true);
  await page.getByRole('button', { name: /^Marcar as 3 séries por fazer/ }).click();
  await expect(page.getByText('3 séries marcadas', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Marcar as / })).toHaveCount(0);
  await page.context().setOffline(false);
  await expect.poll(() => api.valores()).toEqual([['2026-10-19', 40, null, true], ['2026-10-19', null, null, true], ['2026-10-19', null, null, true]]);
  const ids = new Set(api.enviados.map((r) => r.id));
  expect(ids.size).toBe(3);
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(() => api.enviados.slice(3).map((r) => r.concluida)).toEqual([false, false, false]);
  expect(new Set(api.enviados.map((r) => r.id))).toEqual(ids);
  await expect(page.getByRole('button', { name: /^Marcar as 3 séries por fazer/ })).toBeVisible();
  await expect(carga(page, 1)).toHaveValue('40');
  // O desfeito continua desfeito: trocar de série, sair do exercício, esconder a página e recarregar não marcam de novo.
  await abrirSerie(page, 2);
  await page.getByRole('button', { name: /^Próximo/ }).click();
  await esconder(page);
  await page.goto(EXERCICIO);
  await expect(carga(page, 1)).toHaveValue('40');
  await esconder(page);
  await page.waitForTimeout(500);
  expect(api.enviados.map((r) => r.concluida)).toEqual([true, true, true, false, false, false]);
  expect(api.errosDaPagina).toEqual([]);
});

/** O último envio de cada série, na ordem em que as séries chegaram: repetições e se ficou feita. */
const ultimos = (enviados: RegistroEnvio[]) => [...new Map(enviados.map((r) => [r.serieUid, r])).values()].map((r) => [r.repeticoes, r.concluida]);

test('"Desfazer" de "Marcar todas" não mexe na série corrigida depois', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await page.getByRole('button', { name: /^Marcar as 3 séries por fazer/ }).click();
  await expect.poll(() => api.enviados.length).toBe(3);
  await page.getByRole('button', { name: 'Editar série 1', exact: true }).click();
  await reps(page, 1).fill('12');
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(() => ultimos(api.enviados)).toEqual([[12, true], [null, false], [null, false]]);
  await expect(reps(page, 1)).toHaveValue('12');
  expect(api.errosDaPagina).toEqual([]);
});

test('"Desfazer" de "Marcar todas" não apaga o digitado na série desmarcada depois', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await page.getByRole('button', { name: /^Marcar as 3 séries por fazer/ }).click();
  await expect.poll(() => api.enviados.length).toBe(3);
  await marcar(page, 2).click();
  await carga(page, 2).fill('50');
  await reps(page, 2).fill('8');
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(() => ultimos(api.enviados).map(([, feita]) => feita)).toEqual([false, false, false]);
  await expect(carga(page, 2)).toHaveValue('50');
  await expect(reps(page, 2)).toHaveValue('8');
  await esconder(page);
  await expect.poll(() => ultimos(api.enviados)).toEqual([[null, false], [8, true], [null, false]]);
  expect(api.errosDaPagina).toEqual([]);
});

test('"Desfazer" de "Série 1 salva" não mexe na série corrigida depois', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await digitar(page, 1, '40', '10');
  await abrirSerie(page, 2);
  await expect(page.getByText('Série 1 salva', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Editar série 1', exact: true }).click();
  await reps(page, 1).fill('12');
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await page.waitForTimeout(3000);
  expect(ultimos(api.enviados)).toEqual([[12, true]]);
  await expect(reps(page, 1)).toHaveValue('12');
  expect(api.errosDaPagina).toEqual([]);
});

test('"Usar nas próximas" preenche as seguintes sem marcar: nada delas é enviado', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await digitar(page, 1, '40', '10');
  await page.getByRole('button', { name: 'Usar nas próximas: 40 kg × 10 nas séries 2 e 3, sem marcar', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Usar nas próximas/ })).toHaveCount(0);
  await abrirSerie(page, 2);
  await expect(carga(page, 2)).toHaveValue('40');
  await expect(reps(page, 2)).toHaveValue('10');
  await esconder(page);
  await page.waitForTimeout(500);
  // Só a série 1, que o aluno digitou, virou registro.
  await expect.poll(() => api.valores()).toEqual([['2026-10-19', 40, 10, true]]);
  expect(api.errosDaPagina).toEqual([]);
});

test('a dica da primeira vez some no "Entendi" e não volta', async ({ page }) => {
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  const dica = page.getByRole('heading', { name: 'Digitou, salvou', exact: true });
  await expect(dica).toBeVisible();
  await page.getByRole('button', { name: 'Entendi', exact: true }).click();
  await expect(dica).toHaveCount(0);
  await page.reload();
  await expect(carga(page, 1)).toBeVisible();
  await expect(dica).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});
