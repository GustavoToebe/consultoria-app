import { expect, test, type Page } from '@playwright/test';

import type { PainelAluno, SessoesConcluidasResponse } from '../src/api/tipos';
import { abrirSerie, fazerSerie, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * O treinador publica enquanto o aluno treina (28/12): as séries já marcadas continuam na tela, também ao sair e voltar, e
 * a versão nova só entra depois do treino. Dados fictícios; relógio em 19/10/2026.
 */
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const relogio = (page: Page, hora: string) => page.clock.setFixedTime(new Date(`2026-10-19T${hora}:00-03:00`));

async function preparar(page: Page, largura: number, sessoes = [sessaoFalsa('sx', 'Segunda - Costas', 1, 2)], ajustar?: (painel: PainelAluno) => void) {
  await page.setViewportSize({ width: largura, height: 844 });
  await relogio(page, '12:00');
  const respostas = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (respostas['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  ajustar?.(painel);
  const estado = { publicou: false, baixados: 0, versoesEnviadas: [] as string[] };
  const novo: PainelAluno = {
    ...painel,
    treino: { ...painel.treino!, versaoId: 't0000000-0000-4000-8000-000000000009', numero: 2, conteudo: { ...painel.treino!.conteudo, sessoes: [sessaoFalsa('sx', 'Segunda - Costas nova', 1, 2)] } },
  };
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
    const lote = (p.corpo as { registros: { id: string; planoVersaoId: string }[] }).registros;
    estado.versoesEnviadas.push(...lote.map((r) => r.planoVersaoId));
    return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  };
  const api = await simularApi(page, {
    ...respostas,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/painel': (_p: unknown, route: Parameters<typeof json>[0]) => {
      if (estado.publicou) estado.baixados++;
      return json(route, estado.publicou ? novo : painel);
    },
    'POST /aluno/execucoes/lote': aceitar,
    'POST /aluno/sessoes-concluidas': aceitar,
    'POST /aluno/notas-de-exercicio': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
  });
  return { api, estado, antiga: painel.treino!.versaoId };
}

const feita = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^(Marcar|Desmarcar) série ${n}\\b|série ${n} `, 'i') }).first();

for (const largura of [390, 1280]) {
  test(`publicar no meio do treino não apaga da tela o que já foi marcado (${largura} px)`, async ({ page }) => {
    const { api, estado, antiga } = await preparar(page, largura);
    await page.goto(EXERCICIO);
    await fazerSerie(page, 1, '40', '8');
    estado.publicou = true;
    // O envio da série (2 s) baixa o pacote de novo, já com a versão nova.
    await expect.poll(() => estado.baixados, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(feita(page, 1)).toBeChecked();

    // Sair e voltar.
    const antes = estado.baixados;
    await page.reload();
    await expect.poll(() => estado.baixados, { timeout: 15_000 }).toBeGreaterThan(antes);
    await expect(feita(page, 1)).toBeChecked();
    await fazerSerie(page, 2, '40', '8');
    await expect.poll(() => estado.versoesEnviadas.length, { timeout: 15_000 }).toBeGreaterThan(1);
    expect(new Set(estado.versoesEnviadas)).toEqual(new Set([antiga]));

    // Horas depois, sem treinar, a versão nova entra.
    await relogio(page, '17:00');
    await page.goto('/aluno/sessao/sx?data=2026-10-19');
    await expect(page.getByText('Segunda - Costas nova').first()).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('com a versão nova já baixada, outro treino da antiga não começa e o começado continua', async ({ page }) => {
  const { api, estado, antiga } = await preparar(page, 390, [sessaoFalsa('sx', 'Segunda - Costas', 1, 2), sessaoFalsa('sy', 'Quarta - Pernas', 3, 2)]);
  await page.goto(EXERCICIO);
  await fazerSerie(page, 1, '40', '8');
  estado.publicou = true;
  await expect.poll(() => estado.baixados, { timeout: 15_000 }).toBeGreaterThan(0);

  await page.goto('/aluno/sessao/sy?data=2026-10-19');
  await page.getByRole('button', { name: 'Começar treino' }).click();
  await expect(page.getByText('Há um plano novo. Nesta versão dá para terminar só o treino que já estava começado.')).toBeVisible();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sy\?data=2026-10-19$/);

  await page.goto(EXERCICIO);
  await fazerSerie(page, 2, '40', '8');
  await expect.poll(() => estado.versoesEnviadas.length, { timeout: 15_000 }).toBeGreaterThan(1);
  expect(new Set(estado.versoesEnviadas)).toEqual(new Set([antiga]));
  expect(api.errosDaPagina).toEqual([]);
});

test('com o começado concluído, digitar em outro treino da versão antiga avisa e traz a nova', async ({ page }) => {
  const { api, estado } = await preparar(page, 390, [sessaoFalsa('sx', 'Segunda - Costas', 1, 2), sessaoFalsa('sy', 'Quarta - Pernas', 3, 2)]);
  await page.goto(EXERCICIO);
  await fazerSerie(page, 1, '40', '8');
  estado.publicou = true;
  await expect.poll(() => estado.baixados, { timeout: 15_000 }).toBeGreaterThan(0);

  await page.goto('/aluno/sessao/sx?data=2026-10-19');
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Hora do início', exact: true }).fill('11:15');
  await page.getByRole('textbox', { name: 'Duração', exact: true }).fill('40');
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/concluido\?data=2026-10-19$/);

  await page.goto('/aluno/sessao/sy/sye1?data=2026-10-19');
  await abrirSerie(page, 1);
  await page.getByRole('textbox', { name: /^Carga da série 1, em / }).fill('50');
  await expect(page.getByText('Há um plano novo. Nesta versão dá para terminar só o treino que já estava começado.')).toBeVisible();
  await page.goto('/aluno/sessao/sx?data=2026-10-19');
  await expect(page.getByText('Segunda - Costas nova').first()).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('em outro treino da versão antiga, o digitado não é guardado e o ✓ não marca nem avisa recorde', async ({ page }) => {
  const sessoes = [sessaoFalsa('sx', 'Segunda - Costas', 1, 2), sessaoFalsa('sy', 'Quarta - Pernas', 3, 2)];
  sessoes[0]!.exercicios[0]!.exercicioId = 'x1';
  sessoes[1]!.exercicios[0]!.exercicioId = 'x2';
  // Nos dois a sugestão é 60 × 10; em x2 ela já seria recorde, então o aviso só não sai porque o ✓ é recusado antes.
  const { api, estado } = await preparar(page, 390, sessoes, (painel) => {
    const ultima = { carga: 60, repeticoes: 10, data: '2026-10-16' };
    painel.ultimasCargas = { x1: ultima, x2: ultima };
    painel.recordes = { ate: '2026-10-19', exercicios: {
      x1: { maiorCarga: 60, maiorVolume: 600, repeticoesPorCarga: [{ carga: 60, repeticoes: 10 }] },
      x2: { maiorCarga: 50, maiorVolume: 400, repeticoesPorCarga: [{ carga: 50, repeticoes: 8 }] },
    } };
  });
  const recorde = page.getByRole('status', { name: /^Recorde pessoal em / });
  const carga = page.getByRole('textbox', { name: /^Carga da série 1, em / });
  await page.goto(EXERCICIO);
  // Controle: no treino começado o aviso de recorde sai.
  await fazerSerie(page, 1, '62,5', '10');
  await expect(recorde).toBeVisible();
  await page.getByRole('button', { name: 'Fechar aviso de recorde' }).click();
  estado.publicou = true;
  await expect.poll(() => estado.baixados, { timeout: 15_000 }).toBeGreaterThan(0);
  await expect.poll(() => estado.versoesEnviadas.length).toBe(1);

  const aviso = page.getByText('Há um plano novo. Nesta versão dá para terminar só o treino que já estava começado.');
  await page.goto('/aluno/sessao/sy/sye1?data=2026-10-19');
  await abrirSerie(page, 1);
  await carga.fill('55');
  await expect(aviso).toBeVisible();
  await page.reload();
  await abrirSerie(page, 1);
  await expect(carga).not.toHaveValue('55');

  const ok = page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ });
  await ok.click();
  await expect(aviso).toBeVisible();
  await expect(ok).not.toBeChecked();
  await expect(recorde).toHaveCount(0);
  expect(estado.versoesEnviadas).toHaveLength(1);
  expect(api.errosDaPagina).toEqual([]);
});
