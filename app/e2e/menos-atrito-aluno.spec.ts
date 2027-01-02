import { expect, test, type Locator, type Page } from '@playwright/test';

import type { RegistroEnvio, RegistroSessaoConcluidaEnvio } from '../src/api/tipos';
import { fazerSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * Menos atrito do aluno (`docs/planos/menos-atrito-pacote-a.md`): seguir com o descanso correndo, salvar o treino de ontem, o
 * "Salvar treino" sempre à vista e o "Continuar treino" que volta ao exercício. Como no `menos-cliques-dia-a-dia.spec.ts`, cada
 * caminho é percorrido dos dois jeitos e os toques são contados (digitar não conta). As fotos estão em `ajustar-foto`, os
 * ajustes da máquina em `carga-e-ajustes` e o Histórico em `aluno-layout-historico`. Só dados fictícios.
 */
const DIA = 'data=2026-10-19';

async function abrir(page: Page, largura: number, exercicios: number) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 768 });
  await fixarHoje(page);
  const treino = sessaoFalsa('sx', 'Peito e tríceps', 1, exercicios);
  for (const e of treino.exercicios) e.series = e.series.map((s) => ({ ...s, descansoSegundos: 60 }));
  const conclusoes: RegistroSessaoConcluidaEnvio[] = [];
  const aceitar = (registros: { id: string }[]) => ({ resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [treino])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/dieta': { corpo: { dieta: null } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
    'POST /aluno/execucoes/lote': (p, route) => json(route, aceitar((p.corpo as { registros: RegistroEnvio[] }).registros)),
    'POST /aluno/sessoes-concluidas': (p, route) => {
      const { registros } = p.corpo as { registros: RegistroSessaoConcluidaEnvio[] };
      conclusoes.push(...registros);
      return json(route, aceitar(registros));
    },
  });
  return { ...api, conclusoes };
}

/** Conta os toques de um caminho; digitar não entra na conta. */
function contador() {
  let n = 0;
  return { toque: async (alvo: Locator) => { await alvo.click(); n += 1; }, total: () => n };
}
const TABELA: string[] = [];
const anotar = (caminho: string, largura: number, antes: number, depois: number) => {
  TABELA.push(`| ${caminho} | ${largura} | ${antes} | ${depois} |`);
  expect(depois).toBeLessThan(antes);
};
test.afterAll(() => { if (TABELA.length) console.log(`\n${TABELA.join('\n')}`); });

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const relogio = (page: Page) => page.getByRole('timer', { name: 'Descanso' });
const proximo = (page: Page) => page.getByRole('button', { name: /^Próximo: / });
const concluir = (page: Page) => page.getByRole('button', { name: 'Concluir treino', exact: true }).last();
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar treino', exact: true });
const feita = (page: Page, n: number) => expect(page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) })).toBeChecked();
const naTelaDeSalvar = (page: Page) => expect(page.getByRole('heading', { level: 1, name: 'Salvar treino' })).toBeVisible();
/** A execução não tem a navegação de baixo: sai pela seta e vai ao Início pelo menu. */
async function sairParaOInicio(page: Page) {
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await page.getByRole('link', { name: 'Início', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 }).filter({ hasText: 'Olá' })).toBeVisible();
}

for (const largura of [390, 1366]) {
  const celular = largura < 768;

  test(`${largura} px: exercício completo segue com o descanso correndo; a última série do treino não inicia descanso`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, 3);
    await page.goto(`/aluno/sessao/sx/sxe1?${DIA}`);
    await fazerSerie(page, 1);
    // No meio do exercício a barra é a de sempre: só o descanso.
    await expect(relogio(page)).toBeVisible();
    await expect(proximo(page)).toHaveCount(0);
    await fazerSerie(page, 2);
    await fazerSerie(page, 3);

    const antes = contador();
    await antes.toque(page.getByRole('button', { name: 'Pular descanso', exact: true }));
    await expect(relogio(page)).toHaveCount(0);
    await antes.toque(proximo(page));
    await expect(page).toHaveURL(/\/sx\/sxe2\?/);

    for (const n of [1, 2, 3]) await fazerSerie(page, n);
    await expect(relogio(page)).toBeVisible();
    for (const nome of ['Diminuir 15 segundos', 'Aumentar 15 segundos', 'Pular descanso']) await expect(page.getByRole('button', { name: nome, exact: true })).toBeInViewport({ ratio: 1 });
    await expect(proximo(page)).toBeInViewport({ ratio: 1 });
    expect(await semRolagemLateral(page)).toBe(true);
    const depois = contador();
    await depois.toque(proximo(page));
    await expect(page).toHaveURL(/\/sx\/sxe3\?/);
    // O descanso continua contando na tela seguinte.
    await expect(relogio(page)).toBeVisible();
    anotar('Próximo exercício com descanso correndo', largura, antes.total(), depois.total());

    for (const n of [1, 2, 3]) await fazerSerie(page, n);
    await expect(relogio(page)).toHaveCount(0);
    await concluir(page).click();
    await naTelaDeSalvar(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: treino de ontem aberto sai pela barra e salva no dia dele`, async ({ page }) => {
    const { conclusoes, errosDaPagina } = await abrir(page, largura, 2);
    // Pelo "Começar treino", o caminho comum: a duração até hoje passa do limite, fica em branco e não impede de salvar.
    await page.goto(`/aluno/sessao/sx?${DIA}`);
    await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
    await page.clock.setFixedTime(new Date('2026-10-19T12:40:00-03:00'));
    await fazerSerie(page, 1);
    await feita(page, 1);

    await page.clock.setFixedTime(new Date('2026-10-20T09:00:00-03:00'));
    await page.goto('/aluno/treino');
    await page.getByRole('alertdialog', { name: 'Ainda treinando?' }).getByRole('button', { name: 'Continuar', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar o treino de ontem', exact: true }).click();
    await expect(page).toHaveURL(`/aluno/sessao/sx/salvar?${DIA}`);
    await naTelaDeSalvar(page);
    await salvar(page).click();
    await expect(page).toHaveURL(`/aluno/sessao/sx/concluido?${DIA}`);
    await expect.poll(() => conclusoes.map((c) => c.data)).toEqual(['2026-10-19']);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: "Salvar treino" à vista do começo ao fim da tela; "Descartar treino" discreto, com a mesma confirmação`, async ({ page }) => {
    const { conclusoes, errosDaPagina } = await abrir(page, largura, 2);
    await page.goto(`/aluno/sessao/sx/sxe1?${DIA}`);
    await fazerSerie(page, 1);
    await feita(page, 1);
    await page.goto(`/aluno/sessao/sx/salvar?${DIA}`);
    await naTelaDeSalvar(page);
    await expect(salvar(page)).toHaveCount(1);
    await expect(salvar(page)).toBeInViewport({ ratio: 1 });
    const descartar = page.getByRole('button', { name: 'Descartar treino', exact: true });
    await descartar.scrollIntoViewIfNeeded();
    await expect(descartar).toBeInViewport({ ratio: 1 });
    if (celular) await expect(salvar(page)).toBeInViewport({ ratio: 1 });
    expect(await semRolagemLateral(page)).toBe(true);
    // Mesma confirmação de sempre.
    await descartar.click();
    await page.getByRole('alertdialog', { name: 'Descartar treino?' }).getByRole('button', { name: 'Cancelar' }).click();
    expect(conclusoes).toEqual([]);
    await salvar(page).click();
    await expect(page).toHaveURL(`/aluno/sessao/sx/concluido?${DIA}`);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: "Continuar treino" volta ao exercício em que o aluno estava`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, 3);
    await page.goto(`/aluno/sessao/sx/sxe2?${DIA}`);
    await fazerSerie(page, 1);
    await sairParaOInicio(page);
    const depois = contador();
    await depois.toque(page.getByRole('button', { name: 'Continuar treino: Peito e tríceps', exact: true }));
    await expect(page).toHaveURL(`/aluno/sessao/sx/sxe2?${DIA}`);

    await sairParaOInicio(page);
    const antes = contador();
    await antes.toque(page.getByRole('button', { name: 'Ver a lista: Peito e tríceps', exact: true }));
    await expect(page).toHaveURL(`/aluno/sessao/sx?${DIA}`);
    await antes.toque(page.getByRole('button', { name: /^Continuar: / }));
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe\d\?/);
    anotar('Continuar o treino em andamento', largura, antes.total(), depois.total());
    expect(errosDaPagina).toEqual([]);
  });
}
