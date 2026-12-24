import { expect, test, type Page } from '@playwright/test';

import type { SessoesConcluidasResponse } from '../src/api/tipos';
import { dietaFalsa, fazerSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Treino em andamento (pedidos de 30/11, `docs/planos/execucao-e-fim-do-treino-30-11.md`): a navegação de baixo some na
 * execução e volta ao sair (seta, voltar do navegador como o do Android), a barra do treino em andamento aparece acima da
 * navegação em todas as abas, volta ao exercício, descarta com confirmação, o aviso ao começar outro treino e o "Ainda
 * treinando?" depois de 4 h sem série. Dados fictícios; relógio em 19/10/2026, 12:00. Capturas com `E2E_CAPTURAS`.
 */
const BASE = process.env.E2E_CAPTURAS;
const LISTA_A = '/aluno/sessao/sx?data=2026-10-19';
const LISTA_B = '/aluno/sessao/sy?data=2026-10-19';

async function abrir(page: Page, tema: 'ESCURO' | 'CLARO' = 'ESCURO') {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixarHoje(page);
  await page.addInitScript(([usuario, prefs]) => {
    try { localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, { tema, contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA' }] as const);
  const sessoes = [sessaoFalsa('sx', 'Segunda - Costas', 1, 2), sessaoFalsa('sy', 'Quarta - Pernas', 3, 2)];
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, nome: 'Mesa flexora' };
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
    const lote = (p.corpo as { registros: { id: string }[] }).registros;
    return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  };
  return simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessoes)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': aceitar,
    'POST /aluno/sessoes-concluidas': aceitar,
    'POST /aluno/notas-de-exercicio': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    // Dieta e Histórico com conteúdo: as capturas da barra mostram a aba como o aluno a vê, não um erro de dado falso.
    'GET /aluno/dieta': { corpo: dietaFalsa(4, null) },
    'GET /aluno/atualizacoes': { corpo: [] },
  });
}

const barra = (page: Page) => page.getByRole('region', { name: 'Treino em andamento' });
const navegacao = (page: Page) => page.getByRole('menubar');
async function capturar(page: Page, caso: string, tema = 'escuro') {
  if (!BASE) return;
  await page.waitForTimeout(300); // a entrada da barra e dos painéis termina antes da foto
  await page.screenshot({ path: `${BASE}/andamento-${caso}-390-${tema}.png` });
}
async function comecar(page: Page, lista = LISTA_A) {
  await page.goto(lista);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/s[xy]\/s[xy]e1/);
}

for (const tema of ['ESCURO', 'CLARO'] as const) {
  test(`execução sem a navegação de baixo; ao sair, a barra do treino em todas as abas (${tema.toLowerCase()})`, async ({ page }) => {
    await abrir(page, tema);
    await comecar(page);
    // Na execução a navegação some e a barra "Próximo" fica colada no fim, inteira na tela.
    await expect(navegacao(page)).toHaveCount(0);
    await expect(barra(page)).toHaveCount(0);
    const proximo = page.getByRole('button', { name: /^Próximo: / });
    await expect(proximo).toBeInViewport({ ratio: 1 });
    expect((await caixaParada(proximo))!.y + (await caixaParada(proximo))!.height).toBeLessThanOrEqual(844);
    await capturar(page, 'execucao-sem-navegacao', tema.toLowerCase());
    await fazerSerie(page, 1, '40', '8');

    // A seta do topo volta uma tela, para a divisão (01/12), com o "Continuar"; a seta da divisão leva à tela Treino:
    // navegação de volta e a barra do treino, contando.
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\?data=2026-10-19$/);
    await expect(page.getByRole('button', { name: 'Continuar: Mesa flexora' })).toBeVisible();
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/treino/);
    await expect(navegacao(page)).toBeVisible();
    await expect(barra(page)).toBeVisible();
    await expect(barra(page).getByText('Treino', { exact: true })).toBeVisible();
    await expect(barra(page).getByText('Mesa flexora · 1 de 3 séries', { exact: true })).toBeVisible();
    await page.clock.setFixedTime(new Date('2026-10-19T12:07:05-03:00'));
    await expect(barra(page).getByText('7:05', { exact: true })).toBeVisible();
    await capturar(page, 'barra-treino', tema.toLowerCase());

    // Treino rolado até o fim: a barra não cobre o último item.
    await page.mouse.move(195, 400);
    await page.mouse.wheel(0, 3000);
    await capturar(page, 'barra-treino-fim', tema.toLowerCase());
    // Um pouco para cima a navegação volta (R4): no fim, com as duas barras à vista.
    await page.mouse.wheel(0, -60);
    await expect(navegacao(page)).toBeInViewport();
    await capturar(page, 'barra-treino-fim-com-navegacao', tema.toLowerCase());
    await page.mouse.wheel(0, -3000);
    for (const aba of ['Início', 'Dieta', 'Mural', 'Histórico']) {
      await navegacao(page).getByRole('link', { name: new RegExp(`^${aba}`) }).first().click();
      await expect(barra(page)).toBeVisible();
      await capturar(page, `barra-${aba === 'Início' ? 'inicio' : aba === 'Histórico' ? 'historico' : aba.toLowerCase()}`, tema.toLowerCase());
    }
    // A Conta abre pela foto do Início no celular; aqui pelo endereço (recarrega: a barra volta do aparelho).
    await page.goto('/aluno/conta');
    await expect(barra(page)).toBeVisible();
    await capturar(page, 'barra-conta', tema.toLowerCase());

    // Tocar na barra volta ao exercício em que o aluno estava, de novo sem a navegação.
    await page.getByRole('button', { name: 'Voltar ao treino', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1/);
    await expect(navegacao(page)).toHaveCount(0);
  });
}

test('voltar do navegador (como o do Android) devolve a navegação e mostra a barra', async ({ page }) => {
  await abrir(page);
  await comecar(page);
  await expect(navegacao(page)).toHaveCount(0);
  await page.goBack();
  await expect(navegacao(page)).toBeVisible();
  await expect(barra(page)).toBeVisible();
});

for (const tema of ['ESCURO', 'CLARO'] as const) test(`descartar pela barra pede confirmação e tira só o andamento (${tema.toLowerCase()})`, async ({ page }) => {
  await abrir(page, tema);
  await comecar(page);
  await fazerSerie(page, 1, '40', '8');
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await page.getByRole('button', { name: 'Descartar treino', exact: true }).click();
  const painel = page.getByRole('alertdialog', { name: 'Descartar o treino em andamento?' });
  await expect(painel.getByText('O treino deixa de ficar em andamento. As séries já marcadas continuam registradas.')).toBeVisible();
  await capturar(page, 'descartar', tema.toLowerCase());
  // "Continuar treinando" não descarta.
  await painel.getByText('Continuar treinando', { exact: true }).click();
  await expect(barra(page)).toBeVisible();
  await page.getByRole('button', { name: 'Descartar treino', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^Descartar treino$/ }).click();
  await expect(barra(page)).toHaveCount(0);
  // As séries marcadas continuam registradas (15/12): só o andamento saiu.
  await page.goto(LISTA_A);
  await expect(page.getByLabel('1 série feita', { exact: true })).toBeVisible();
});

for (const tema of ['ESCURO', 'CLARO'] as const) test(`começar outro treino com um em andamento: continuar esse ou descartar e começar o novo (${tema.toLowerCase()})`, async ({ page }) => {
  await abrir(page, tema);
  await comecar(page);
  await page.goto(LISTA_B);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  const painel = page.getByRole('alertdialog', { name: 'Treino em andamento' });
  await expect(painel.getByText('Você tem um treino em andamento (Segunda - Costas, menos de 1 min).')).toBeVisible();
  await capturar(page, 'comecar-outro', tema.toLowerCase());
  await painel.getByText('Continuar esse treino', { exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1/);

  await page.goto(LISTA_B);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Descartar e começar o novo' }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sy\/sye1/);
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(barra(page).getByText(/^Exercício sye1 · /)).toBeVisible();
});

for (const tema of ['ESCURO', 'CLARO'] as const) test(`"Ainda treinando?" depois de 4 h sem série: concluir usa a última série como fim (${tema.toLowerCase()})`, async ({ page }) => {
  await abrir(page, tema);
  await comecar(page);
  await page.clock.setFixedTime(new Date('2026-10-19T12:20:00-03:00'));
  await fazerSerie(page, 1, '40', '8');
  await page.clock.setFixedTime(new Date('2026-10-19T16:30:00-03:00'));
  await page.goto('/aluno/treino');
  const painel = page.getByRole('alertdialog', { name: 'Ainda treinando?' });
  await expect(painel.getByText(/A última série foi marcada às 12:20/)).toBeVisible();
  await capturar(page, 'ainda-treinando', tema.toLowerCase());
  await painel.getByRole('button', { name: 'Concluir treino' }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/concluido/);
});

test('"Ainda treinando?": continuar fecha e a barra segue; antes de 90 min não pergunta', async ({ page }) => {
  await abrir(page);
  await comecar(page);
  await fazerSerie(page, 1, '40', '8');
  await page.clock.setFixedTime(new Date('2026-10-19T13:00:00-03:00'));
  await page.goto('/aluno/treino');
  await expect(barra(page)).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-10-19T14:00:00-03:00'));
  await page.reload();
  await page.getByRole('alertdialog', { name: 'Ainda treinando?' }).getByText('Continuar', { exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(barra(page)).toBeVisible();
});
