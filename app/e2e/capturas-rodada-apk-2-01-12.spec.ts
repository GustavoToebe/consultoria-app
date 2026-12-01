import { expect, test, type Page } from '@playwright/test';

import type { SessaoConcluidaDoServidor, SessoesConcluidasResponse } from '../src/api/tipos';
import { fazerSerie, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * Capturas da rodada 2 do APK (01/12): a tela da divisão com o treino concluído ("Treino concluído", "Fiz em parte", "Ver
 * resumo", "Reabrir") em 360 e 390, escuro e claro; a divisão com o treino em andamento; e o verde de concluído na lista do
 * dia e nas "Divisões da semana". Só roda com `CAPTURAS_PASTA=<pasta>`; grava `apk2-<estado>-<largura>-<tema>.png`. Dados
 * fictícios; relógio fixo em outubro de 2026.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só com CAPTURAS_PASTA');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const VERSAO = 't0000000-0000-4000-8000-000000000002';
const TEMAS = ['ESCURO', 'CLARO'] as const;
const LARGURAS = [{ largura: 360, altura: 780 }, { largura: 390, altura: 844 }] as const;

const concluida = (sessaoUid: string, data: string, resultado: 'COMPLETA' | 'PARCIAL', minutos: number): SessaoConcluidaDoServidor => ({
  id: `c0000000-0000-4000-8000-${sessaoUid.padStart(12, '0')}`, planoVersaoId: VERSAO, sessaoUid, data, concluida: true, resultado,
  duracaoSegundos: minutos * 60, comentario: null,
});

async function abrir(page: Page, opcoes: { tema: typeof TEMAS[number]; largura: number; altura: number; tamanhoTexto?: 'PADRAO' | 'EXTRA'; agora: string; concluidas: SessaoConcluidaDoServidor[]; sessoes: ReturnType<typeof sessaoFalsa>[] }) {
  await page.setViewportSize({ width: opcoes.largura, height: opcoes.altura });
  await page.clock.setFixedTime(new Date(opcoes.agora));
  await page.addInitScript(([usuario, prefs]) => {
    try { localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, { tema: opcoes.tema, contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA', tamanhoTexto: opcoes.tamanhoTexto ?? 'PADRAO' }] as const);
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
    const lote = (p.corpo as { registros: { id: string }[] }).registros;
    return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  };
  return simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, opcoes.sessoes)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': aceitar,
    'POST /aluno/sessoes-concluidas': aceitar,
    'POST /aluno/notas-de-exercicio': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: opcoes.concluidas.length, sessoes: opcoes.concluidas } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/atualizacoes': { corpo: [] },
  });
}

async function capturar(page: Page, nome: string) {
  await page.waitForTimeout(400); // entrada dos cartões e do selo termina antes da foto
  await page.screenshot({ path: `${PASTA}/apk2-${nome}.png` });
}

for (const tema of TEMAS) for (const { largura, altura } of LARGURAS) {
  test(`divisão com o treino concluído em parte, ${largura} ${tema.toLowerCase()}`, async ({ page }) => {
    await abrir(page, { tema, largura, altura, agora: '2026-10-19T12:00:00-03:00', sessoes: [sessaoFalsa('sx', 'Segunda - Costas', 1, 3)], concluidas: [concluida('sx', '2026-10-19', 'PARCIAL', 45)] });
    await page.goto('/aluno/sessao/sx?data=2026-10-19');
    const selo = page.getByText('Treino concluído', { exact: true }).first();
    await expect(selo).toBeVisible();
    await expect(page.getByText('Fiz em parte · 45 min').first()).toBeVisible();
    // Uma linha só: o selo nunca quebra palavra (12 px de fonte, 16 de linha).
    console.log(`[apk2] ${largura} ${tema}: altura do texto do selo = ${(await selo.boundingBox())?.height}`);
    await capturar(page, `concluido-${largura}-${tema === 'ESCURO' ? 'escuro' : 'claro'}`);
  });

  test(`divisão com o treino em andamento, ${largura} ${tema.toLowerCase()}`, async ({ page }) => {
    await abrir(page, { tema, largura, altura, agora: '2026-10-19T12:00:00-03:00', sessoes: [sessaoFalsa('sx', 'Segunda - Costas', 1, 3)], concluidas: [] });
    await page.goto('/aluno/sessao/sx?data=2026-10-19');
    await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1/);
    await fazerSerie(page, 1, '40', '8');
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    // Antes desta rodada a seta caía na lista Treino; a foto é sempre a da divisão.
    if (!/\/aluno\/sessao\/sx\?/.test(page.url())) await page.goto('/aluno/sessao/sx?data=2026-10-19');
    await expect(page.getByRole('button', { name: /^Continuar/ })).toBeVisible();
    await capturar(page, `andamento-${largura}-${tema === 'ESCURO' ? 'escuro' : 'claro'}`);
  });
}

// Texto do app no maior tamanho, em 360: o caso mais apertado do cartão do treino concluído.
for (const tema of TEMAS) test(`divisão com o treino concluído, 360 texto extra ${tema.toLowerCase()}`, async ({ page }) => {
  await abrir(page, { tema, largura: 360, altura: 780, tamanhoTexto: 'EXTRA', agora: '2026-10-19T12:00:00-03:00', sessoes: [sessaoFalsa('sx', 'Segunda - Costas', 1, 3)], concluidas: [concluida('sx', '2026-10-19', 'PARCIAL', 45)] });
  await page.goto('/aluno/sessao/sx?data=2026-10-19');
  await expect(page.getByText('Treino concluído', { exact: true }).first()).toBeVisible();
  await capturar(page, `concluido-texto-extra-360-${tema === 'ESCURO' ? 'escuro' : 'claro'}`);
});

// Quarta, 21/10: segunda (A) concluída com "Fiz tudo", terça (B) com "Fiz em parte", quarta (C) em andamento hoje e sexta (D) sem treino.
for (const tema of TEMAS) test(`verde de concluído na divisão e nas divisões da semana, 390 ${tema.toLowerCase()}`, async ({ page }) => {
  const sessoes = [sessaoFalsa('sa', 'Peito e tríceps', 1, 3), sessaoFalsa('sb', 'Costas e bíceps', 2, 3), sessaoFalsa('sc', 'Pernas e glúteos', 3, 3), sessaoFalsa('sd', 'Ombros', 5, 3)];
  await abrir(page, { tema, largura: 390, altura: 844, agora: '2026-10-21T12:00:00-03:00', sessoes, concluidas: [concluida('sa', '2026-10-19', 'COMPLETA', 52), concluida('sb', '2026-10-20', 'PARCIAL', 40)] });
  const t = tema === 'ESCURO' ? 'escuro' : 'claro';
  await page.goto('/aluno/sessao/sc?data=2026-10-21');
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  for (const n of [1, 2, 3]) await fazerSerie(page, n, '40', '8');
  await page.getByRole('button', { name: /^Próximo exercício: / }).first().click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sc\/sce2/);
  await fazerSerie(page, 1, '40', '8');
  await page.goto('/aluno/sessao/sc?data=2026-10-21');
  await expect(page.getByRole('button', { name: /^Continuar/ })).toBeVisible();
  // A lista dos exercícios fica abaixo do resumo e das datas: rola até ela.
  await page.mouse.move(195, 500);
  await page.mouse.wheel(0, 520);
  await capturar(page, `exercicios-390-${t}`);
  await page.goto('/aluno/treino');
  await expect(page.getByText('Peito e tríceps').first()).toBeVisible();
  await capturar(page, `semana-390-${t}`);
});
