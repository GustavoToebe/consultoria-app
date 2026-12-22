import { expect, test, type Page } from '@playwright/test';

import type { PainelAluno, RecordesDoPacote, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa, fazerSerie } from './aluno';
import { CLARO, ESCURO, PALETA_DE_DESTAQUE } from '../src/tema/tokens';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * Recordes pessoais (frente Engajamento, passo 0.2): o pacote traz os melhores de antes de hoje e o app decide, na hora
 * em que a série é marcada, se é recorde. Exercício fictício da biblioteca ("x1") com três séries simples, relógio em
 * segunda, 19/10/2026. Antes: 60 kg × 10 (600 de volume).
 */
const LISTA = '/aluno/sessao/sx?data=2026-10-19';
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const RECORDES: RecordesDoPacote = {
  ate: '2026-10-19',
  exercicios: { x1: { maiorCarga: 60, maiorVolume: 600, repeticoesPorCarga: [{ carga: 60, repeticoes: 10 }] } },
};

async function abrir(page: Page, ligada: boolean) {
  await fixarHoje(page);
  const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 1)];
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, exercicioId: 'x1', nome: 'Supino de teste' };
  const base = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  return simularApi(page, {
    ...base,
    ...(ligada ? await sessao(page, ALUNO, { retornoHabilitado: true }) : {}),
    'GET /aluno/painel': { corpo: { ...painel, ultimasCargas: { x1: { carga: 60, repeticoes: 10, data: '2026-10-16' } }, ...(ligada ? { recordes: RECORDES } : {}) } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...(ligada ? { 'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse } } : {}),
  });
}

const peso = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => fazerSerie(page, n);
// Pelo nome acessível (o que o leitor de tela anuncia); o texto visível é o selo "Recorde" e o nome do exercício.
const aviso = (page: Page) => page.getByRole('status', { name: /^Recorde pessoal em / });

/**
 * Abre a tela do exercício já assentada. Na web larga ela troca para duas colunas depois de medir a própria largura e os
 * campos são montados de novo: o que o teste digitasse antes disso caía no campo descartado (a carga sumia e o ✓ usava a
 * sugestão).
 */
async function abrirExercicio(page: Page) {
  await page.goto(EXERCICIO);
  if (page.viewportSize()!.width >= 1280) await expect(page.getByRole('complementary', { name: 'Sobre o exercício' })).toBeVisible();
}

for (const largura of [390, 1280]) {
  test(`chave ligada (${largura} px): aviso no topo ao marcar, medalha na série e contagem no resumo`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, true);
    await abrirExercicio(page);

    // Série 1: 62,5 kg × 10 bate a maior carga e o maior volume.
    await peso(page, 1).fill('62,5');
    await reps(page, 1).fill('10');
    await marcar(page, 1);
    await expect(aviso(page)).toBeVisible();
    await expect(aviso(page)).toContainText('Supino de teste');
    await expect(aviso(page)).toContainText('Maior carga · 62,5 kg');
    await expect(aviso(page)).toContainText('Maior volume · 625 kg');
    await expect(page.getByLabel(/Série 1, recorde pessoal: Maior carga · 62,5 kg/)).toBeVisible();
    await page.getByRole('button', { name: 'Fechar aviso de recorde' }).click();
    await expect(aviso(page)).toHaveCount(0);

    // Série 2: 60 kg × 9 não bate nada (nem a série 1 de hoje): sem aviso e sem medalha.
    await peso(page, 2).fill('60');
    await reps(page, 2).fill('9');
    await marcar(page, 2);
    await expect(page.getByRole('checkbox', { name: /^Marcar série 2 como feita/ })).toBeChecked();
    await expect(aviso(page)).toHaveCount(0);
    await expect(page.getByText('Série 2', { exact: true })).toBeVisible();
    await expect(page.getByText(/2 de 3 séries feitas neste treino\. 1 recorde pessoal\./)).toBeVisible();

    await page.goto(LISTA);
    await expect(page.getByText('1 recorde pessoal neste treino', { exact: true })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

// O selo "Recorde" do aviso usa a cor de conquista (`docs/planos/hierarquia-visual-tres-temas.md`, D9, 17/11); a medalha,
// o selo da série e a contagem da lista do dia seguem o violeta de indicador (`docs/planos/cores-de-destaque.md`, D6); o
// ✓ da série feita continua verde (conclusão; a linha fechada da sanfona não tem mais o selo "Feita", 15/12). Claro e escuro, com captura em 390 px (aviso aberto, sobre o vidro).
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`recorde em violeta e o ✓ da feita em verde (${tema.toLowerCase()})`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
    const api = await abrir(page, true);
    const violeta = rgb(PALETA_DE_DESTAQUE[tema === 'CLARO' ? 'claro' : 'escuro'].violeta);
    const { sucesso: verde, conquista } = tema === 'CLARO' ? CLARO : ESCURO;
    const sucesso = rgb(verde);
    const cor = (l: ReturnType<Page['getByText']>) => l.evaluate((e) => getComputedStyle(e).color);
    await abrirExercicio(page);
    await peso(page, 1).fill('62,5');
    await reps(page, 1).fill('10');
    await marcar(page, 1);
    await expect(aviso(page)).toBeVisible();
    expect(await cor(aviso(page).getByText('Recorde', { exact: true }))).toBe(rgb(conquista));
    await page.screenshot({ path: testInfo.outputPath(`recorde-${tema.toLowerCase()}-390.png`) });
    await page.getByRole('button', { name: 'Fechar aviso de recorde' }).click();
    // Fechado, o único "Recorde" é o selo da série (com o aviso aberto seriam dois).
    await expect(aviso(page)).toHaveCount(0);
    await expect(page.getByText('Recorde', { exact: true })).toBeVisible();
    expect(await cor(page.getByText('Recorde', { exact: true }))).toBe(violeta);
    await expect(page.getByText('Feita', { exact: true })).toHaveCount(0);
    expect(await page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ }).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(sucesso);
    const medalha = page.getByLabel(/Série 1, recorde pessoal: /).locator('svg');
    expect((await medalha.getAttribute('stroke'))?.toLowerCase()).toBe(PALETA_DE_DESTAQUE[tema === 'CLARO' ? 'claro' : 'escuro'].violeta.toLowerCase());
    await page.goto(LISTA);
    const contagem = page.getByText('1 recorde pessoal neste treino', { exact: true });
    await expect(contagem).toBeVisible();
    expect(await cor(contagem)).toBe(violeta);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('sem internet o aviso aparece do mesmo jeito (decisão no aparelho, P10)', async ({ page }) => {
  await abrir(page, true);
  await abrirExercicio(page);
  await expect(peso(page, 1)).toBeVisible();
  await page.context().setOffline(true);
  await peso(page, 1).fill('65');
  await reps(page, 1).fill('5');
  await marcar(page, 1);
  await expect(aviso(page)).toContainText('Maior carga · 65 kg');
  await page.context().setOffline(false);
});

test('chave desligada: o pacote não traz a lista e nada de recorde aparece', async ({ page }) => {
  const api = await abrir(page, false);
  await abrirExercicio(page);
  await peso(page, 1).fill('80');
  await reps(page, 1).fill('10');
  await marcar(page, 1);
  await expect(page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ })).toBeChecked();
  await expect(aviso(page)).toHaveCount(0);
  await expect(page.getByText('Recorde', { exact: true })).toHaveCount(0);
  await page.goto(LISTA);
  await expect(page.getByText(/recorde pessoal/)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});
