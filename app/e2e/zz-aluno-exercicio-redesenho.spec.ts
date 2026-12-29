import { mkdirSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import type { PainelAluno, RegistroEnvio, Serie, SessoesConcluidasResponse } from '../src/api/tipos';
import { abrirSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Tela do exercício redesenhada ("Treino na academia", 25/11). Dados fictícios: "Agachamento de teste" (peso livre, 3 WS
 * de 6 a 8 reps até a falha, descanso de 30 s) e depois "Leg press de teste". Da última vez (16/10): 90 kg × 7. O relógio
 * fica parado em 19/10/2026 12:00 e anda só por `passaram` (os temporizadores da tela seguem reais e releem a hora).
 * Capturas dos três estados (A recém-aberto, B uma série feita com o descanso, C tudo feito com o recorde) em 390 px.
 */
const PASTA = 'C:/Users/gusta/Documents/consultoria-app/capturas/24-11/20-treino-aluno';
const EXERCICIO = '/aluno/sessao/pernas/agacho?data=2026-10-19';
const WS = (uid: string): Serie => ({
  uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: { rir: 0 }, descansoSegundos: 30,
});

async function abrir(page: Page, tema: 'CLARO' | 'ESCURO' = 'ESCURO', comHistorico = true) {
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
  const s = sessaoFalsa('pernas', 'Pernas', 1, 2);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'agacho', exercicioId: 'x1', nome: 'Agachamento de teste', modalidade: 'LIVRE', videoUrl: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', series: [WS('s1'), WS('s2'), WS('s3')] };
  s.exercicios[1] = { ...s.exercicios[1]!, uid: 'leg', nome: 'Leg press de teste' };
  const base = await sessaoDeAlunoComTreino(page, [s]);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const enviados: RegistroEnvio[] = [];
  const api = await simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/painel': { corpo: { ...painel, configuracao: { arredondamentoKg: 0.5, tipoTrabalho: 'WS' }, ultimasCargas: comHistorico ? { x1: { carga: 90, repeticoes: 7, data: '2026-10-16' } } : {} } },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    // A "Última vez" da nota do exercício (30/11): sem nota anterior.
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      enviados.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  return { ...api, enviados };
}

const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const passaram = (page: Page, segundos: number) => page.clock.setFixedTime(new Date(new Date('2026-10-19T12:00:00-03:00').getTime() + segundos * 1000));
const capturar = async (page: Page, nome: string) => {
  mkdirSync(PASTA, { recursive: true });
  await page.screenshot({ path: `${PASTA}/${nome}.png` });
};

for (const tema of ['ESCURO', 'CLARO'] as const) {
  test(`exercício redesenhado, três estados (390 px, ${tema.toLowerCase()})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { errosDaPagina, naoTratadas, enviados } = await abrir(page, tema);
    await page.goto(EXERCICIO);

    // Topo fixo, cabeçalho e o bloco da carga de trabalho.
    await expect(page.getByText('Segunda - Pernas', { exact: true })).toBeVisible();
    await expect(page.getByText('Exercício 1 de 2', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Agachamento de teste' })).toBeVisible();
    await expect(page.getByText('Peso livre · 3 séries · meta da WS: 6 a 8 reps', { exact: true })).toBeVisible();
    // Os três botões cabem lado a lado em 390 px, na mesma altura.
    for (const nome of ['Vídeo de Agachamento de teste', 'Como fazer Agachamento de teste', 'Descanso 0:30: iniciar descanso']) await expect(page.getByRole('button', { name: nome, exact: true })).toBeVisible();
    const caixas = await Promise.all(['Vídeo de Agachamento de teste', 'Descanso 0:30: iniciar descanso'].map((nome) => caixaParada(page.getByRole('button', { name: nome, exact: true }))));
    expect(Math.abs((caixas[0]?.y ?? 0) - (caixas[1]?.y ?? 1))).toBeLessThan(2);
    expect(Math.abs((caixas[0]?.height ?? 0) - (caixas[1]?.height ?? 99))).toBeLessThan(2); // "Descanso 0:30" numa linha só
    // Com registro anterior a carga de trabalho abre minimizada numa linha (30/11), com o valor da última vez.
    await expect(page.getByRole('button', { name: 'Carga de trabalho de hoje, 90 quilos, igual a 16 de outubro, expandir para alterar', exact: true })).toBeVisible();
    await expect(page.getByText('igual a 16/10', { exact: true })).toBeVisible();
    await expect(page.getByText('Séries 0 de 3 feitas', { exact: true })).toBeVisible();
    // Duração, Volume e Séries ficam no resumo ao vivo, fixo no topo (30/11), não num cartão na lista.
    await expect(page.getByTestId('resumo-ao-vivo').getByText('Volume', { exact: true })).toBeVisible();

    // (A) Série 1 aberta, sugestões apagadas nos campos (o placeholder; a legenda "sugerido" saiu em 15/12): a progressão sugere 90 kg × 8, então o ✓ já habilita.
    await expect(carga(page, 1)).toHaveValue('');
    await expect(carga(page, 1)).toHaveAttribute('placeholder', '90');
    await expect(reps(page, 1)).toHaveValue('');
    await expect(reps(page, 1)).toHaveAttribute('placeholder', '8');
    await expect(page.getByText('sugerido', { exact: true })).toHaveCount(0);
    await expect(marcar(page, 1)).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Próximo: Leg press de teste', exact: true })).toBeVisible();
    await capturar(page, `A-recem-aberto-390-${tema.toLowerCase()}`);

    // ✓ sem digitar nada usa as sugestões; inicia o descanso na barra azul.
    await marcar(page, 1).click();
    await expect.poll(() => enviados.find((r) => r.serieUid === 's1')).toMatchObject({ carga: 90, repeticoes: 8, concluida: true });
    await expect(page.getByLabel('30 segundos restantes', { exact: true })).toBeVisible();
    for (const nome of ['Diminuir 15 segundos', 'Aumentar 15 segundos', 'Pular descanso']) await expect(page.getByRole('button', { name: nome, exact: true })).toBeVisible();
    await expect(page.getByText('90 kg × 8', { exact: true })).toBeVisible();
    await expect(page.getByText('Séries 1 de 3 feitas', { exact: true })).toBeVisible();
    // (B) Uma série feita (verde) e o descanso rodando.
    await capturar(page, `B-serie-feita-descanso-390-${tema.toLowerCase()}`);
    await page.getByRole('button', { name: 'Aumentar 15 segundos', exact: true }).click();
    await expect(page.getByLabel('45 segundos restantes', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Diminuir 15 segundos', exact: true }).click();
    await expect(page.getByLabel('30 segundos restantes', { exact: true })).toBeVisible();
    // No fim do descanso a barra volta ao "Próximo".
    await passaram(page, 31);
    await expect(page.getByRole('button', { name: 'Próximo: Leg press de teste', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pular descanso', exact: true })).toHaveCount(0);

    // (C) Todas feitas: recorde âmbar (mesma carga, mais reps) e o "Próximo exercício" como principal.
    await marcar(page, 2).click();
    await page.getByRole('button', { name: 'Pular descanso', exact: true }).click();
    await marcar(page, 3).click();
    await page.getByRole('button', { name: 'Pular descanso', exact: true }).click();
    await expect(page.getByText('Séries 3 de 3 feitas', { exact: true })).toBeVisible();
    await expect(page.getByText('Recorde na WS', { exact: true })).toBeVisible();
    await expect(page.getByText('90 kg × 8 (antes: 90 kg × 7 em 16/10)', { exact: true })).toBeVisible();
    const proximo = page.getByRole('button', { name: 'Próximo exercício: Leg press de teste', exact: true });
    await expect(proximo).toBeVisible();
    await page.getByText('Recorde na WS', { exact: true }).scrollIntoViewIfNeeded();
    await capturar(page, `C-tudo-feito-recorde-390-${tema.toLowerCase()}`);
    await proximo.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Leg press de teste' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });
}

test('sem −/+ na série: digita o kg, o só com peso sobrevive a recarregar e o completo se salva (390 px)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errosDaPagina, enviados } = await abrir(page, 'ESCURO', false);
  await page.goto(EXERCICIO);
  // Sem histórico não há sugestão: o ✓ espera o kg e as reps, e a série ativa diz o que falta.
  // O bloco da carga de trabalho e o rodapé da série aberta dizem "Sem registro anterior".
  await expect(page.getByText('Sem registro anterior', { exact: true }).first()).toBeVisible();
  await expect(marcar(page, 1)).toBeDisabled();
  // O que falta vai no nome do ✓ (a frase visível saiu em 14/12).
  await expect(page.getByRole('checkbox', { name: 'Marcar série 1 como feita: digite a carga', exact: true })).toBeDisabled();
  // (D) Sem sugestão: ✓ neutro (sem tracejado desde 15/12) e desabilitado, campos vazios com "—".
  await capturar(page, 'D-sem-historico-390-escuro');
  // D17 (01/12): a linha da série não tem −/+; o aluno digita a carga.
  await expect(page.getByRole('button', { name: / em carga da série \d/ })).toHaveCount(0);
  await carga(page, 1).fill('0,5');
  await expect(carga(page, 1)).toHaveValue('0,5');
  // Só o peso (28/12): o ✓ aceita e grava sem repetições, mas sozinho não se salva.
  await expect(marcar(page, 1)).toBeEnabled();
  // 28/12: ao recarregar, a série completa (2) é salva e enviada uma vez; a só com peso (1) volta no campo, sem envio.
  // A série 2 está fechada na sanfona: abre antes de digitar (e de novo depois de recarregar, que volta à primeira não feita).
  await abrirSerie(page, 2);
  await carga(page, 2).fill('85');
  await reps(page, 2).fill('7');
  await page.reload();
  await expect.poll(() => enviados.map((r) => [r.serieUid, r.carga, r.repeticoes, r.concluida])).toEqual([['s2', 85, 7, true]]);
  await expect(carga(page, 1)).toHaveValue('0,5');
  expect(errosDaPagina).toEqual([]);
});

test('exercício redesenhado em 1280 px (a web não quebra)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, 'CLARO');
  await page.goto(EXERCICIO);
  await expect(page.getByRole('heading', { level: 1, name: 'Agachamento de teste' })).toBeVisible();
  await marcar(page, 1).click();
  await expect(page.getByLabel('30 segundos restantes', { exact: true })).toBeVisible();
  await capturar(page, 'B-serie-feita-descanso-1280-claro');
  expect(errosDaPagina).toEqual([]);
});
