import { expect, test, type Page } from '@playwright/test';

import type { ExercicioPlano, Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO, rotasDePlacasETrocaLivre, type RespostasApi } from './api-falsa';
import { capturar, enviados, prepararAluno, semRolagemHorizontal, SUPINO, ultimoDaSerie, type OpcoesDoAluno } from './placasDoAluno';

/**
 * Perfil de resistência no treino do aluno (`docs/planos/perfil-de-resistencia.md`): o peso de cada ponto de um lado, a soma dos
 * dois lados em kg, a sugestão do back-off ponto a ponto, "Onde pesa mais" e o que continua igual sem pedido. 390 e 1366,
 * claro e escuro. Só dados fictícios; relógio em 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ENDERECO = '/aluno/sessao/sa/ex-des?data=2026-10-19';
const DIVISAO = [{ nome: 'Em cima', percentual: 10 }, { nome: 'No meio', percentual: 90 }, { nome: 'Embaixo', percentual: 0 }];
const PEDIDO = { divisao: DIVISAO, recado: 'comece com o braço em pé' };
const ACADEMIA = { anilhasKg: [20, 10, 5, 2.5], pilha: { auxiliaresKg: [] }, halteresKg: [] };

const serie = (uid: string, tipo: string, percentual?: number): Serie => ({
  uid, tipo, repsMin: 6, repsMax: 8, esforco: null, descansoSegundos: null,
  carga: percentual ? { modo: 'PERCENTUAL_WS', percentualMin: percentual, percentualMax: percentual } : { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null },
});

function plano(extra: Partial<ExercicioPlano> = {}): Sessao[] {
  const s = sessaoFalsa('sa', 'Ombros', 1, 1);
  s.exercicios[0] = {
    ...s.exercicios[0]!, uid: 'ex-des', exercicioId: SUPINO, nome: 'Desenvolvimento na máquina', modalidade: 'MAQUINA', alternativas: [],
    series: [serie('w1', 'WORKING'), serie('b1', 'BACK_OFF', 80)], perfilDeResistencia: PEDIDO, ...extra,
  };
  return [s];
}

const folha = (page: Page) => page.getByRole('dialog', { name: /^(Carga e ajustes|Onde pesa mais|Ajustes da máquina), / });
const peso = (page: Page, ponto: string, lado = 'de cada lado') => folha(page).getByRole('textbox', { name: `Peso ${ponto}, ${lado}, em quilos`, exact: true });
const faixa = (page: Page, n: number) => page.getByTestId(`carga-e-ajustes-${n}`);
const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const suporte = (nome: string, ...anilhas: [number, number][]) => ({ nome, anilhas: anilhas.map(([kg, quantidade]) => ({ kg, quantidade })) });

async function abrir(page: Page, o: OpcoesDoAluno & { preferencias?: object } = {}) {
  const { preferencias, ...opcoes } = o;
  if (preferencias) await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p)), [ALUNO.id, preferencias] as const);
  const api = await prepararAluno(page, { sessoes: plano(), ...opcoes });
  await page.goto(ENDERECO);
  await expect(page.getByRole('heading', { level: 1, name: 'Desenvolvimento na máquina' })).toBeVisible();
  return api;
}

/** A WS com 10 em cima e 90 no meio, digitados. */
async function lancarAWs(page: Page) {
  await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
  await peso(page, 'em cima').fill('10');
  await peso(page, 'no meio').fill('90');
  await expect(carga(page, 1)).toHaveValue('');
  await folha(page).getByRole('button', { name: /^Usar 200.kg na série 1$/ }).click();
  await reps(page, 1).fill('7');
}

for (const largura of [390, 1366]) {
  for (const tema of ['CLARO', 'ESCURO']) {
    const marca = `${largura}-${tema.toLowerCase()}`;
    test(`10 em cima e 90 no meio viram 200 kg, e o back-off sai em cada ponto (${marca})`, async ({ page }) => {
      const api = await abrir(page, { largura, preferencias: { tema, academia: ACADEMIA } });
      // O pedido em %, sem inventar peso; o recado em texto.
      await expect(faixa(page, 1).getByText('10% em cima · 90% no meio', { exact: true })).toBeVisible();
      await expect(page.getByText('Recado do ajuste: comece com o braço em pé', { exact: true })).toBeVisible();
      // Na máquina de três pontos o equipamento já é o de anilhas: não se pergunta.
      await expect(page.getByText(/^Escolha o equipamento/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Equipamento/ })).toHaveCount(0);
      await capturar(page, `aluno-pedido-${marca}`);

      await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
      await expect(folha(page).getByText('Treinador pediu 90%', { exact: true })).toBeVisible();
      // O ponto em 0% não está no resumo, mas aparece no lançamento: "Embaixo, Treinador pediu 0%, 0 kg".
      const zerado = folha(page).getByRole('group', { name: 'Embaixo', exact: true });
      await expect(zerado.getByText('Treinador pediu 0%', { exact: true })).toBeVisible();
      await expect(peso(page, 'embaixo')).toHaveAttribute('placeholder', '0');
      await expect(zerado.getByText('kg', { exact: true })).toBeVisible();
      await expect(folha(page).getByRole('radio', { name: 'Pino da máquina' })).toHaveCount(0);
      await expect(folha(page).getByRole('button', { name: 'Mais de um suporte por lado' })).toHaveCount(0);
      await capturar(page, `aluno-folha-vazia-${marca}`);
      await peso(page, 'em cima').fill('10');
      // Só digitar: sem a grade de anilhas nem a seta de abrir o ponto.
      await peso(page, 'no meio').fill('90');
      await expect(folha(page).getByRole('button', { name: /^(Adicionar anilha|Anilhas )/ })).toHaveCount(0);
      await expect(folha(page).getByText('100 de cada lado, sem contar a máquina')).toBeVisible();
      await semRolagemHorizontal(page);
      await capturar(page, `aluno-folha-${marca}`);

      await folha(page).getByRole('button', { name: 'Onde pesa mais', exact: true }).click();
      await expect(folha(page).getByRole('img', { name: 'Pesa no começo do movimento: o braço em cima está deitado' })).toBeVisible();
      for (const parte of ['começo', 'meio', 'final']) await expect(folha(page).getByText(`Pesa no ${parte} do movimento`, { exact: true })).toBeVisible();
      await expect(folha(page).getByText('O braço deitado pesa mais.', { exact: true })).toBeVisible();
      await capturar(page, `aluno-onde-pesa-mais-${marca}`);
      await folha(page).getByRole('button', { name: 'Entendi', exact: true }).click();
      await expect(peso(page, 'em cima')).toHaveValue('10');
      await folha(page).getByRole('button', { name: /^Usar 200.kg na série 1$/ }).click();

      await expect(carga(page, 1)).toHaveValue('200');
      await expect(faixa(page, 1).getByText('Cada lado', { exact: true })).toBeVisible();
      await expect(faixa(page, 1).getByText('10 kg em cima · 90 kg no meio', { exact: true })).toBeVisible();
      await reps(page, 1).fill('7');
      await marcar(page, 1).click();
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.concluida).toBe(true);
      const lado = [suporte('Em cima', [10, 1]), suporte('No meio', [20, 4], [10, 1])];
      // O ponto sem peso não vai: o servidor recusa suporte sem anilha.
      expect(ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 200, repeticoes: 7, montagem: { esquerdo: lado, direito: lado } });

      await abrirSerie(page, 2);
      // Uma sugestão só, a que dá para montar com as anilhas cadastradas.
      await expect(faixa(page, 2).getByText('7,5 kg em cima · 72,5 kg no meio', { exact: true })).toBeVisible();
      await expect(faixa(page, 2).getByText('80% da WS', { exact: true })).toBeVisible();
      await expect(faixa(page, 2).getByText(/8 kg em cima/)).toHaveCount(0);
      await expect(faixa(page, 2).getByText('Usar', { exact: true })).toHaveCount(1);
      await expect(carga(page, 2)).toHaveAttribute('placeholder', '160');
      await semRolagemHorizontal(page);
      await faixa(page, 2).scrollIntoViewIfNeeded();
      await capturar(page, `aluno-back-off-${marca}`);

      await faixa(page, 2).getByRole('button', { name: /^Usar na série 2\. Cada lado: 7,5.kg em cima · 72,5.kg no meio$/ }).click();
      await expect(carga(page, 2)).toHaveValue('160');
      await expect(faixa(page, 2).getByText('7,5 kg em cima · 72,5 kg no meio', { exact: true })).toBeVisible();
      await expect(faixa(page, 2).getByText(/da WS/)).toHaveCount(0);
      await reps(page, 2).fill('9');
      await marcar(page, 2).click();
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'b1')).toMatchObject({
        carga: 160, repeticoes: 9, concluida: true, montagem: { esquerdo: [suporte('Em cima', [5, 1], [2.5, 1]), suporte('No meio', [20, 3], [10, 1], [2.5, 1])] },
      });
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [390, 1366]) {
  test(`a carga de trabalho de hoje já sai dividida em cada ponto, e o ✓ direto grava a divisão (${largura})`, async ({ page }) => {
    const api = await abrir(page, { largura, preferencias: { tema: 'CLARO', academia: ACADEMIA } });
    await expect(faixa(page, 1).getByText('10% em cima · 90% no meio', { exact: true })).toBeVisible();
    const deHoje = page.getByRole('textbox', { name: /^Carga de trabalho de hoje/ });
    await deHoje.fill('200');
    await expect(faixa(page, 1).getByText('10 kg em cima · 90 kg no meio', { exact: true })).toBeVisible();
    await expect(faixa(page, 1).getByText('Pedido do treinador: 10% em cima · 90% no meio', { exact: true })).toBeVisible();
    await expect(faixa(page, 1).getByText('Usar', { exact: true })).toHaveCount(1);
    await expect(carga(page, 1)).toHaveAttribute('placeholder', '200');
    await semRolagemHorizontal(page);
    await capturar(page, `aluno-carga-de-hoje-${largura}`);
    // Tocar no texto abre a folha com ela, para mudar antes de usar.
    await faixa(page, 1).getByRole('button', { name: /Mudar antes de usar na série 1$/ }).click();
    await expect(peso(page, 'em cima')).toHaveValue('10');
    await expect(peso(page, 'no meio')).toHaveValue('90');
    await folha(page).getByRole('button', { name: 'Fechar', exact: true }).click();

    await reps(page, 1).fill('7');
    await marcar(page, 1).click();
    const lado = [suporte('Em cima', [10, 1]), suporte('No meio', [20, 4], [10, 1])];
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 200, repeticoes: 7, concluida: true, montagem: { esquerdo: lado, direito: lado } });
    // Com a divisão gravada, o back-off também sai em cada ponto.
    await abrirSerie(page, 2);
    await expect(faixa(page, 2).getByText('7,5 kg em cima · 72,5 kg no meio', { exact: true })).toBeVisible();
    await expect(faixa(page, 2).getByText('80% da WS', { exact: true })).toBeVisible();
    await reps(page, 2).fill('9');
    await marcar(page, 2).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'b1')).toMatchObject({ carga: 160, montagem: { esquerdo: [suporte('Em cima', [5, 1], [2.5, 1]), suporte('No meio', [20, 3], [10, 1], [2.5, 1])] } });
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('a WS seguinte repete a divisão que o aluno fez, e o peso digitado na série tira a sugestão', async ({ page }) => {
  const api = await abrir(page, { sessoes: plano({ series: [serie('w1', 'WORKING'), serie('w2', 'WORKING'), serie('b1', 'BACK_OFF', 80)] }), preferencias: { tema: 'CLARO', academia: ACADEMIA } });
  await page.getByRole('textbox', { name: /^Carga de trabalho de hoje/ }).fill('200');
  await faixa(page, 1).getByRole('button', { name: /Mudar antes de usar na série 1$/ }).click();
  await peso(page, 'em cima').fill('20');
  await peso(page, 'no meio').fill('80');
  await folha(page).getByRole('button', { name: /^Usar 200.kg na série 1$/ }).click();
  await reps(page, 1).fill('7');
  await marcar(page, 1).click();
  await abrirSerie(page, 2);
  await expect(faixa(page, 2).getByText('20 kg em cima · 80 kg no meio', { exact: true })).toBeVisible();
  await expect(faixa(page, 2).getByText('Igual à WS anterior', { exact: true })).toBeVisible();
  await carga(page, 2).fill('190');
  await expect(faixa(page, 2).getByText('Igual à WS anterior', { exact: true })).toHaveCount(0);
  await expect(faixa(page, 2).getByText('10% em cima · 90% no meio', { exact: true })).toBeVisible();
  await carga(page, 2).fill('');
  await reps(page, 2).fill('6');
  await marcar(page, 2).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w2')).toMatchObject({ carga: 200, repeticoes: 6, montagem: { esquerdo: [suporte('Em cima', [20, 1]), suporte('No meio', [20, 4])] } });
});

test('back-off sem anilhas cadastradas: a sugestão é a conta exata, e o ✓ grava ela', async ({ page }) => {
  const api = await abrir(page);
  await lancarAWs(page);
  await marcar(page, 1).click();
  await abrirSerie(page, 2);
  await expect(faixa(page, 2).getByText('8 kg em cima · 72 kg no meio', { exact: true })).toBeVisible();
  await expect(faixa(page, 2).getByText('80% da WS', { exact: true })).toBeVisible();
  await capturar(page, 'aluno-back-off-sem-academia-390-claro');
  // Peso digitado à mão manda: a conta sai da faixa, e volta quando o campo é apagado.
  await carga(page, 2).fill('150');
  await expect(faixa(page, 2).getByText(/da WS/)).toHaveCount(0);
  await expect(faixa(page, 2).getByText('10% em cima · 90% no meio', { exact: true })).toBeVisible();
  await carga(page, 2).fill('');
  // Tocar no texto da sugestão abre a folha com ela.
  await faixa(page, 2).getByRole('button', { name: /Mudar antes de usar na série 2$/ }).click();
  await expect(peso(page, 'no meio')).toHaveValue('72');
  await folha(page).getByRole('button', { name: 'Fechar', exact: true }).click();
  await reps(page, 2).fill('8');
  await marcar(page, 2).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'b1')?.carga).toBe(160);
  const pontos = ultimoDaSerie(api.pedidos, 'b1')!.montagem!.esquerdo!.map((s) => [s.nome, s.anilhas.reduce((t, a) => t + a.kg * a.quantidade, 0)]);
  expect(pontos).toEqual([['Em cima', 8], ['No meio', 72]]);
});

test('o peso já digitado entra apagado, dividido pela porcentagem, e o aluno muda', async ({ page }) => {
  const api = await abrir(page, { preferencias: { tema: 'CLARO', academia: ACADEMIA } });
  await carga(page, 1).fill('200');
  await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
  await expect(peso(page, 'no meio')).toHaveValue('');
  await expect(peso(page, 'no meio')).toHaveAttribute('placeholder', '90');
  await expect(peso(page, 'em cima')).toHaveAttribute('placeholder', '10');
  await capturar(page, 'aluno-folha-apagada-390-claro');
  // Zero e vírgula no meio da digitação ficam na caixa; o valor impossível trava o "Usar" e diz o limite.
  // O foco antes, e um intervalo: o react-native-web seleciona o texto um instante depois do foco, e a vírgula apagaria o zero.
  await peso(page, 'em cima').focus();
  await peso(page, 'em cima').pressSequentially('0,5', { delay: 50 });
  await expect(peso(page, 'em cima')).toHaveValue('0,5');
  await peso(page, 'em cima').fill('5000');
  await expect(folha(page).getByText('Use um peso de até 1.000 kg.', { exact: true })).toBeVisible();
  await capturar(page, 'aluno-folha-erro-390-claro');
  await folha(page).getByRole('button', { name: /^Usar .*na série 1$/ }).click();
  await expect(peso(page, 'em cima')).toBeFocused();
  // Um peso possível no lugar: o erro sai e o "Usar" volta.
  await peso(page, 'em cima').fill('20');
  await expect(folha(page).getByText(/^Use um peso de até/)).toHaveCount(0);
  // Lados diferentes: um campo por lado, e a faixa diz os dois.
  await folha(page).getByRole('switch', { name: 'Os dois lados iguais' }).click();
  await peso(page, 'em cima', 'do lado direito').fill('10');
  await capturar(page, 'aluno-folha-lados-390-claro');
  await folha(page).getByRole('button', { name: /^Usar 210.kg na série 1$/ }).click();
  await expect(faixa(page, 1).getByText('Lado esquerdo', { exact: true })).toBeVisible();
  await expect(faixa(page, 1).getByText('20 kg em cima · 90 kg no meio', { exact: true })).toBeVisible();
  await expect(faixa(page, 1).getByText('Lado direito', { exact: true })).toBeVisible();
  await expect(faixa(page, 1).getByText('10 kg em cima · 90 kg no meio', { exact: true })).toBeVisible();
  await capturar(page, 'aluno-faixa-lados-390-claro');
  await reps(page, 1).fill('6');
  await marcar(page, 1).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.carga).toBe(210);
});

/** Os pesos de cada ponto do lado esquerdo no último registro enviado. */
const pontosEnviados = (api: Awaited<ReturnType<typeof abrir>>, uid: string) =>
  ultimoDaSerie(api.pedidos, uid)?.montagem?.esquerdo?.map((s) => [s.nome, Math.round(s.anilhas.reduce((t, a) => t + a.kg * a.quantidade, 0) * 100) / 100]);

test('peso que não fecha com as anilhas cadastradas vale como foi digitado', async ({ page }) => {
  const api = await abrir(page, { preferencias: { tema: 'CLARO', academia: ACADEMIA } });
  await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
  await peso(page, 'em cima').fill('8,3');
  await peso(page, 'no meio').fill('61,7');
  await expect(peso(page, 'em cima')).toHaveValue('8,3');
  await folha(page).getByRole('button', { name: /^Usar 140.kg na série 1$/ }).click();
  await expect(faixa(page, 1).getByText('8,3 kg em cima · 61,7 kg no meio', { exact: true })).toBeVisible();
  await reps(page, 1).fill('6');
  await marcar(page, 1).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.carga).toBe(140);
  expect(pontosEnviados(api, 'w1')).toEqual([['Em cima', 8.3], ['No meio', 61.7]]);
});

test('em libra o campo, a faixa e o back-off dizem lb', async ({ page }) => {
  const api = await abrir(page, { eu: { unidadeDeCargaHabilitada: true }, preferencias: { tema: 'CLARO', unidadeDeCarga: 'lb' } });
  await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
  const emLibras = (ponto: string) => folha(page).getByRole('textbox', { name: `Peso ${ponto}, de cada lado, em libras`, exact: true });
  await emLibras('em cima').fill('10');
  await emLibras('no meio').fill('90');
  await folha(page).getByRole('button', { name: /^Usar 200.lb na série 1$/ }).click();
  await expect(faixa(page, 1).getByText('10 lb em cima · 90 lb no meio', { exact: true })).toBeVisible();
  await reps(page, 1).fill('7');
  await marcar(page, 1).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.concluida).toBe(true);
  await abrirSerie(page, 2);
  await expect(faixa(page, 2).getByText('8 lb em cima · 72 lb no meio', { exact: true })).toBeVisible();
  await capturar(page, 'aluno-back-off-libra-390-claro');
});

test('sem internet o peso por ponto fica no aparelho e vai depois', async ({ page }) => {
  const api = await abrir(page, { eu: {} });
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await lancarAWs(page);
  await marcar(page, 1).click();
  await expect(page.getByLabel(/^Série 1 feita: 200.kg × 7$/)).toBeVisible();
  expect(enviados(api.pedidos).filter((r) => r.concluida)).toEqual([]);
  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.montagem?.esquerdo?.map((s) => s.nome), { timeout: 20_000 }).toEqual(['Em cima', 'No meio']);
});

for (const largura of [390, 1366]) {
  test(`pontos renomeados: o desenho e "Onde pesa mais" seguem a posição (${largura})`, async ({ page }) => {
    const divisao = [{ nome: 'Suporte mais de cima', percentual: 30 }, { nome: 'Centro', percentual: 70 }, { nome: 'Base do braço grande', percentual: null }];
    await abrir(page, { largura, sessoes: plano({ perfilDeResistencia: { divisao } }) });
    await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
    const base = folha(page).getByRole('group', { name: 'Base do braço grande', exact: true });
    await expect(base.getByText('Treinador pediu 0%', { exact: true })).toBeVisible();
    await peso(page, 'centro').fill('70');
    await expect(folha(page).getByRole('img', { name: 'Desenho da máquina com o peso de cada ponto' })).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `aluno-renomeado-${largura}-claro`);
    await folha(page).getByRole('button', { name: 'Onde pesa mais', exact: true }).click();
    await expect(folha(page).getByRole('img', { name: 'Pesa no começo do movimento: o braço em cima está deitado' })).toBeVisible();
  });
}

test('o app pede o perfil à API: quem está desatualizado não pede e segue treinando sem ele', async ({ page }) => {
  const api = await abrir(page);
  const pedidos = api.pedidos.filter((p) => p.caminho === '/aluno/painel');
  expect(pedidos.length).toBeGreaterThan(0);
  expect(pedidos.every((p) => p.busca.get('perfilDeResistencia') === 'true')).toBe(true);
});

test('sem os três pontos a série e a folha são as de sempre; só o recado aparece em texto', async ({ page }) => {
  // Sem equipamento escolhido a folha abre perguntando onde fica o peso; aqui ele já está escolhido.
  await abrir(page, { sessoes: plano({ perfilDeResistencia: { recado: 'comece com o braço em pé' } }), preferencias: { tipoDeEquipamentoPorExercicio: { [SUPINO]: 'PLACAS_POR_LADO' } } });
  await expect(page.getByText('Recado do ajuste: comece com o braço em pé', { exact: true })).toBeVisible();
  await faixa(page, 1).getByRole('button', { name: 'Carga e ajustes da série 1', exact: true }).click();
  await expect(folha(page).getByRole('button', { name: /^Trocar o equipamento/ })).toBeVisible();
  await expect(folha(page).getByText(/^Treinador pediu/)).toHaveCount(0);
  await expect(folha(page).getByRole('button', { name: 'Onde pesa mais' })).toHaveCount(0);
});

test('ponto renomeado depois do treino: o histórico mostra o nome daquele dia, e a série de hoje não copia o antigo', async ({ page }) => {
  const lado = [suporte('Alavanca 1', [20, 1]), suporte('Alavanca 2', [10, 1])];
  const montagem = { aparelhoId: `padrao-${SUPINO}`, apelido: 'Máquina 1', ajustes: [], esquerdo: lado, direito: lado };
  const api = await prepararAluno(page, { sessoes: plano(), eu: { retornoHabilitado: true } });
  Object.assign(api.f.painel!, { anteriores: { ate: '2026-10-19', exercicios: { [SUPINO]: { data: '2026-10-12', series: [{ tipo: 'WORKING', ordem: 1, carga: 60, repeticoes: 8, etapas: null, montagem }] } } } });
  await page.goto(ENDERECO);
  await expect(faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true })).toBeVisible();
  await expect(faixa(page, 1).getByText(/Alavanca/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Histórico de Desenvolvimento na máquina' }).click();
  await expect(page.getByText(/^Aparelho: Máquina 1 · Cada lado: 20.kg alavanca 1 · 10.kg alavanca 2 • 60.kg de anilhas$/)).toBeVisible();
  await semRolagemHorizontal(page);
  await capturar(page, 'aluno-historico-do-exercicio-por-ponto-390');
});

// ---- Número de pontos e placas ----

/** 20 letras sem espaço: o pior caso para quebrar a linha. */
const nomeLongo = (i: number) => `Suportedoaparelhoum${i}`;
const cortados = (area: ReturnType<typeof folha>) => area.evaluate((raiz) => [...raiz.querySelectorAll('*')]
  .filter((el) => el.childElementCount === 0 && el.textContent?.trim() && getComputedStyle(el).overflow !== 'visible' && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2))
  .map((el) => el.textContent));

for (const largura of [360, 390]) {
  test(`número de pontos: 6 com nome de 20 letras, nada cortado, e grava os seis (${largura})`, async ({ page }) => {
    const divisao = [50, 10, 10, 10, 10, 10].map((percentual, i) => ({ nome: nomeLongo(i + 1), percentual }));
    const api = await abrir(page, { largura, sessoes: plano({ perfilDeResistencia: { divisao } }), preferencias: { tema: 'CLARO', academia: ACADEMIA } });
    await semRolagemHorizontal(page);
    expect(await cortados(faixa(page, 1))).toEqual([]);
    await capturar(page, `aluno-6-pontos-pedido-${largura}-claro`);
    await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
    // O desenho e "Onde pesa mais" são só de três pontos.
    await expect(folha(page).getByRole('img', { name: 'Desenho da máquina com o peso de cada ponto' })).toHaveCount(0);
    await expect(folha(page).getByRole('button', { name: 'Onde pesa mais' })).toHaveCount(0);
    for (const [i, kg] of ['50', '10', '10', '10', '10', '12,5'].entries()) await peso(page, nomeLongo(i + 1).toLowerCase()).fill(kg);
    expect(await cortados(folha(page))).toEqual([]);
    // O nome não passa por baixo do campo, e a etiqueta fica numa linha só.
    for (const [i, p] of divisao.entries()) {
      const grupo = folha(page).getByRole('group', { name: p.nome, exact: true });
      const nome = (await grupo.getByText(p.nome, { exact: true }).first().boundingBox())!;
      const campo = (await grupo.getByRole('textbox').boundingBox())!;
      expect(nome.x + nome.width, p.nome).toBeLessThanOrEqual(campo.x);
      expect((await grupo.getByText(`Treinador pediu ${p.percentual}%`, { exact: true }).boundingBox())!.height, `etiqueta ${i + 1}`).toBeLessThan(30);
    }
    await semRolagemHorizontal(page);
    await capturar(page, `aluno-6-pontos-folha-${largura}-claro`);
    await folha(page).getByRole('button', { name: /^Usar 205.kg na série 1$/ }).click();
    expect(await cortados(faixa(page, 1))).toEqual([]);
    await capturar(page, `aluno-6-pontos-lancado-${largura}-claro`);
    await reps(page, 1).fill('7');
    await marcar(page, 1).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.montagem?.direito?.map((s) => s.nome)).toEqual(divisao.map((p) => p.nome));
    expect(ultimoDaSerie(api.pedidos, 'w1')?.carga).toBe(205);
  });
}

for (const largura of [360, 390, 1366]) {
  test(`em placas o pedido por ponto aparece com "Lançar em kg", e o que foi feito em placas fica (${largura})`, async ({ page }) => {
    const api = await abrir(page, {
      largura, sessoes: plano({ series: [serie('w1', 'WORKING'), serie('w2', 'WORKING')] }),
      estado: { placas: [{ exercicioId: SUPINO, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-18T12:00:00Z' }] },
    });
    const aviso = page.getByText('Seu treinador pediu o peso por ponto', { exact: true });
    await expect(aviso).toBeVisible();
    await expect(faixa(page, 1).getByRole('button', { name: /^Lançar peso de cada ponto/ })).toHaveCount(0);
    await semRolagemHorizontal(page);
    await capturar(page, `aluno-placas-${largura}-claro`);
    await page.getByRole('textbox', { name: /^Placas da série 1/ }).fill('12');
    await reps(page, 1).fill('7');
    await marcar(page, 1).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ placas: 12, pesoDaPlacaKg: 5, carga: 60, concluida: true });

    await page.getByRole('button', { name: /^Lançar em kg/ }).click();
    await expect(aviso).toHaveCount(0);
    await expect(faixa(page, 2).getByRole('button', { name: 'Lançar peso de cada ponto da série 2', exact: true })).toBeVisible();
    await expect(page.getByLabel(/^Série 1 feita: 12 placas/)).toBeVisible();
    await capturar(page, `aluno-placas-depois-${largura}-claro`);
    // A troca não reescreve a série feita.
    expect(enviados(api.pedidos).filter((r) => r.serieUid === 'w1' && r.concluida).every((r) => r.placas === 12 && !r.montagem)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('em placas sem pedido por ponto não há aviso', async ({ page }) => {
  await abrir(page, {
    sessoes: plano({ perfilDeResistencia: { recado: 'devagar' } }),
    estado: { placas: [{ exercicioId: SUPINO, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-18T12:00:00Z' }] },
  });
  await expect(page.getByRole('textbox', { name: /^Placas da série 1/ })).toBeVisible();
  await expect(page.getByText('Seu treinador pediu o peso por ponto')).toHaveCount(0);
});

// ---- "Minha máquina não divide o peso" ----

const NAO_DIVIDE = 'Minha máquina não divide o peso';
const avisoSemDivisao = (page: Page, maquina = 'Máquina 1') => page.getByText(`${maquina}: não divide o peso. Lance o peso total; seu treinador vê que a máquina não tem esse ajuste.`, { exact: true });
const lancarPontos = (page: Page, n: number) => faixa(page, n).getByRole('button', { name: `Lançar peso de cada ponto da série ${n}`, exact: true });
const MAQUINA_1 = { aparelhoId: `padrao-${SUPINO}`, apelido: 'Máquina 1', ajustes: [], esquerdo: [], direito: [] };
const maquinasEnviadas = (api: { pedidos: Parameters<typeof enviados>[0] }) => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/aparelhos')
  .flatMap((p) => (p.corpo as { aparelhos: { id: string; semDivisao?: boolean }[] }).aparelhos);

async function dizerQueNaoDivide(page: Page, n = 1) {
  await lancarPontos(page, n).click();
  await folha(page).getByRole('button', { name: NAO_DIVIDE, exact: true }).click();
  await expect(folha(page)).toHaveCount(0);
}

for (const largura of [390, 1366]) {
  for (const tema of ['CLARO', 'ESCURO']) {
    const marca = `${largura}-${tema.toLowerCase()}`;
    test(`a máquina não divide o peso: lança o total, o treinador fica sabendo e dá para voltar atrás (${marca})`, async ({ page }) => {
      const api = await abrir(page, { largura, preferencias: { tema, academia: ACADEMIA } });
      await lancarPontos(page, 1).click();
      await folha(page).getByRole('button', { name: NAO_DIVIDE, exact: true }).scrollIntoViewIfNeeded();
      await capturar(page, `aluno-nao-divide-1-folha-${marca}`);
      await folha(page).getByRole('button', { name: NAO_DIVIDE, exact: true }).click();
      await expect(avisoSemDivisao(page)).toBeVisible();
      await expect(lancarPontos(page, 1)).toHaveCount(0);
      // O pedido continua à vista, em texto; nada entra como feito sozinho.
      await expect(page.getByText('Perfil de resistência: 10% em cima · 90% no meio', { exact: true }).first()).toBeVisible();
      await expect(carga(page, 1)).toHaveValue('');
      expect(enviados(api.pedidos).filter((r) => r.concluida || r.carga != null)).toEqual([]);
      await semRolagemHorizontal(page);
      await capturar(page, `aluno-nao-divide-2-serie-${marca}`);

      await carga(page, 1).fill('180');
      await reps(page, 1).fill('7');
      await marcar(page, 1).click();
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 180, repeticoes: 7, concluida: true, montagem: { ...MAQUINA_1, semDivisao: true } });
      expect(maquinasEnviadas(api).at(-1)).toMatchObject({ id: MAQUINA_1.aparelhoId, semDivisao: true });

      // Voltar atrás: a série por fazer pede o peso de cada ponto de novo e a feita fica como foi.
      await page.getByRole('button', { name: 'Dividir o peso: Desenvolvimento na máquina', exact: true }).click();
      await expect(avisoSemDivisao(page)).toHaveCount(0);
      await abrirSerie(page, 2);
      await expect(lancarPontos(page, 2)).toBeVisible();
      await expect.poll(() => maquinasEnviadas(api).at(-1)?.semDivisao).toBe(false);
      expect(ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ montagem: { semDivisao: true } });
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('a escolha fica na máquina: continua ao reabrir, vale na série salva sozinha e não vale para outra máquina', async ({ page }) => {
  const api = await abrir(page, { eu: {} });
  await dizerQueNaoDivide(page);
  await expect(avisoSemDivisao(page)).toBeVisible();
  await page.reload();
  await expect(avisoSemDivisao(page)).toBeVisible();
  // Sem o ✓: a série preenchida se salva ao passar para a outra.
  await carga(page, 1).fill('180');
  await reps(page, 1).fill('7');
  await abrirSerie(page, 2);
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 180, concluida: true, montagem: { semDivisao: true } });

  // Outra máquina, que divide: a série dela volta a pedir ponto a ponto.
  await faixa(page, 2).getByRole('button', { name: /arga e ajustes da série 2/ }).click();
  // Sem os pontos, a folha pergunta onde fica o peso, como em qualquer exercício (só na primeira vez).
  const onde = page.getByRole('dialog', { name: /^Onde fica o peso\?, / });
  await onde.getByRole('radio', { name: /^Máquina com anilhas/ }).click();
  await onde.getByRole('button', { name: 'Pronto', exact: true }).click();
  await folha(page).getByRole('button', { name: /^Ajustes da máquina/ }).click();
  await folha(page).getByRole('textbox', { name: 'Nome da máquina (opcional)', exact: true }).fill('Perto da janela');
  await folha(page).getByRole('button', { name: 'Adicionar ajuste Banco', exact: true }).click();
  await folha(page).getByRole('button', { name: 'Aumentar 1 posição em Banco', exact: true }).click();
  await folha(page).getByRole('button', { name: 'Pronto', exact: true }).click();
  await folha(page).getByRole('button', { name: 'Salvar ajustes', exact: true }).click();
  await expect(lancarPontos(page, 2)).toBeVisible();
  await expect(avisoSemDivisao(page)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('o peso já posto nos pontos fica como total, e a série feita antes não muda', async ({ page }) => {
  const api = await abrir(page, { sessoes: plano({ series: [serie('w1', 'WORKING'), serie('w2', 'WORKING')] }), preferencias: { tema: 'CLARO', academia: ACADEMIA } });
  await lancarAWs(page);
  await marcar(page, 1).click();
  await abrirSerie(page, 2);
  await faixa(page, 2).getByRole('button', { name: /^Usar na série 2/ }).click();
  await expect(carga(page, 2)).toHaveValue('200');
  await faixa(page, 2).getByRole('button', { name: 'Mudar o peso de cada ponto da série 2', exact: true }).click();
  await folha(page).getByRole('button', { name: NAO_DIVIDE, exact: true }).click();
  await expect(avisoSemDivisao(page)).toBeVisible();
  await expect(carga(page, 2)).toHaveValue('200');
  await reps(page, 2).fill('6');
  await marcar(page, 2).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w2')).toMatchObject({ carga: 200, concluida: true, montagem: { esquerdo: [], semDivisao: true } });
  const daPrimeira = ultimoDaSerie(api.pedidos, 'w1')!;
  expect(daPrimeira.montagem?.esquerdo.map((s) => s.nome)).toEqual(['Em cima', 'No meio']);
  expect(daPrimeira.montagem).not.toHaveProperty('semDivisao');
  expect(api.errosDaPagina).toEqual([]);
});

test('série já feita por ponto: dizer que a máquina não divide regrava com a marca, e desfazer não a tira do que foi feito', async ({ page }) => {
  const api = await abrir(page, { preferencias: { tema: 'CLARO', academia: ACADEMIA } });
  await lancarAWs(page);
  await marcar(page, 1).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 200, concluida: true });
  await page.getByRole('button', { name: 'Editar série 1', exact: true }).click();
  await faixa(page, 1).getByRole('button', { name: 'Mudar o peso de cada ponto da série 1', exact: true }).click();
  await folha(page).getByRole('button', { name: NAO_DIVIDE, exact: true }).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 200, concluida: true, montagem: { esquerdo: [], semDivisao: true } });

  await page.getByRole('button', { name: 'Dividir o peso: Desenvolvimento na máquina', exact: true }).click();
  await reps(page, 1).fill('9');
  await reps(page, 1).blur();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ repeticoes: 9, montagem: { semDivisao: true } });
  expect(api.errosDaPagina).toEqual([]);
});

test('sem internet: a máquina que não divide fica no aparelho, sobrevive a reabrir e vai depois', async ({ page }) => {
  const api = await abrir(page, { eu: {} });
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await dizerQueNaoDivide(page);
  await carga(page, 1).fill('180');
  await reps(page, 1).fill('7');
  await marcar(page, 1).click();
  await expect(page.getByLabel(/^Série 1 feita: 180.kg × 7$/)).toBeVisible();
  expect(enviados(api.pedidos).filter((r) => r.concluida)).toEqual([]);
  await page.context().setOffline(false);
  await page.reload();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1'), { timeout: 20_000 }).toMatchObject({ carga: 180, concluida: true, montagem: { semDivisao: true } });
  await expect.poll(() => maquinasEnviadas(api).at(-1)?.semDivisao, { timeout: 20_000 }).toBe(true);
  await expect(avisoSemDivisao(page)).toBeVisible();
});

// ---- Cluster e Rest-pause: o peso de cada ponto montado uma vez, para todas as etapas ----

const comEtapas = (tecnica: NonNullable<Serie['tecnica']>): Serie => ({ ...serie('w1', 'WORKING'), tecnica });
const CLUSTER = comEtapas({ tipo: 'CLUSTER', blocos: [4, 4, 4], pausaSegundos: 15 });
const REST_PAUSE = comEtapas({ tipo: 'REST_PAUSE', pausas: 2, pausaSegundos: 15 });

const serie1 = (page: Page) => page.getByTestId('serie-w1');
const pesoDaEtapa = (page: Page, etapa: string) => serie1(page).getByRole('textbox', { name: `Peso, ${etapa} da série 1, em quilos`, exact: true });
const repsDaEtapa = (page: Page, etapa: string) => serie1(page).getByRole('textbox', { name: `Repetições feitas, ${etapa} da série 1`, exact: true });
const marcarEtapa = (page: Page, nome: string) => serie1(page).getByRole('checkbox', { name: nome, exact: true });
const MONTADO = [suporte('Em cima', [10, 1]), suporte('No meio', [20, 4], [10, 1])];
const etapasEnviadas = (api: { pedidos: Parameters<typeof enviados>[0] }) => ultimoDaSerie(api.pedidos, 'w1')?.etapas?.map((e) => [e.posicao, e.carga, e.repeticoes]);

/** 10 em cima e 90 no meio, montados antes da primeira etapa. */
async function montarNasEtapas(page: Page) {
  await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
  await peso(page, 'em cima').fill('10');
  await peso(page, 'no meio').fill('90');
  await folha(page).getByRole('button', { name: /^Usar 200.kg na série 1$/ }).click();
}

const COM_ETAPAS = [
  { tecnica: 'cluster', s: CLUSTER, etapas: ['bloco 1', 'bloco 2', 'bloco 3'], marcas: ['Bloco 1 feito, série 1', 'Bloco 2 feito, série 1', 'Bloco 3 feito, série 1'], aviso: 'O peso por ponto vale só para os blocos com 200 kg. Nos outros fica só o total.' },
  { tecnica: 'rest-pause', s: REST_PAUSE, etapas: ['etapa inicial', 'rest-pause 1', 'rest-pause 2'], marcas: ['Etapa inicial feita, série 1', 'Rest-pause 1 feito, série 1', 'Rest-pause 2 feito, série 1'], aviso: 'O peso por ponto vale só para as etapas com 200 kg. Nas outras fica só o total.' },
];

for (const c of COM_ETAPAS) {
  for (const largura of [390, 1366]) {
    for (const tema of ['CLARO', 'ESCURO']) {
      const marca = `${c.tecnica}-${largura}-${tema.toLowerCase()}`;
      test(`${c.tecnica}: o peso por ponto é montado uma vez e vale para as etapas (${marca})`, async ({ page }) => {
        const api = await abrir(page, { largura, sessoes: plano({ series: [c.s, serie('b1', 'BACK_OFF', 80)] }), preferencias: { tema, academia: ACADEMIA } });
        await expect(faixa(page, 1).getByText('10% em cima · 90% no meio', { exact: true })).toBeVisible();
        await expect(page.getByText(/^Perfil de resistência:/)).toHaveCount(0);
        await expect(page.getByText('Recado do ajuste: comece com o braço em pé', { exact: true })).toBeVisible();
        await capturar(page, `aluno-${marca}-1-pedido`);

        await montarNasEtapas(page);
        await expect(faixa(page, 1).getByText('10 kg em cima · 90 kg no meio', { exact: true })).toBeVisible();
        for (const etapa of c.etapas) await expect(pesoDaEtapa(page, etapa)).toHaveValue('200');
        await expect(serie1(page).getByRole('button', { name: /carga extra/i })).toHaveCount(0);
        await expect(page.getByText(/^O peso por ponto vale só/)).toHaveCount(0);
        await capturar(page, `aluno-${marca}-2-montado`);

        await repsDaEtapa(page, c.etapas[0]!).fill('4');
        await marcarEtapa(page, c.marcas[0]!).click();
        // Muda só a segunda: a terceira continua com o montado, e a tela diz para quem vale a divisão.
        await pesoDaEtapa(page, c.etapas[1]!).fill('180');
        await expect(pesoDaEtapa(page, c.etapas[2]!)).toHaveValue('200');
        await repsDaEtapa(page, c.etapas[1]!).fill('4');
        await marcarEtapa(page, c.marcas[1]!).click();
        await repsDaEtapa(page, c.etapas[2]!).fill('3');
        await marcarEtapa(page, c.marcas[2]!).click();
        await expect(serie1(page).getByText(c.aviso, { exact: true })).toBeVisible();
        await semRolagemHorizontal(page);
        await serie1(page).scrollIntoViewIfNeeded();
        await capturar(page, `aluno-${marca}-3-uma-etapa-diferente`);
        await serie1(page).getByRole('button', { name: 'Concluir a série 1', exact: true }).click();
        await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.concluida).toBe(true);
        expect(ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: null, montagem: { esquerdo: MONTADO, direito: MONTADO } });
        expect(etapasEnviadas(api)).toEqual([[1, 200, 4], [2, 180, 4], [3, 200, 3]]);
        expect(api.errosDaPagina).toEqual([]);
      });
    }
  }
}

test('rest-pause com a mesma carga nas etapas: o back-off sai em cada ponto, e mudar a montagem leva as etapas junto', async ({ page }) => {
  const api = await abrir(page, { sessoes: plano({ series: [REST_PAUSE, serie('b1', 'BACK_OFF', 80)] }), preferencias: { tema: 'CLARO', academia: ACADEMIA } });
  await montarNasEtapas(page);
  for (const [i, etapa] of ['etapa inicial', 'rest-pause 1', 'rest-pause 2'].entries()) {
    await repsDaEtapa(page, etapa).fill(String(6 - i));
    await marcarEtapa(page, COM_ETAPAS[1]!.marcas[i]!).click();
  }
  // "Mudar": 20 em cima. As etapas que usavam os 200 passam a 220.
  await faixa(page, 1).getByRole('button', { name: 'Mudar o peso de cada ponto da série 1', exact: true }).click();
  await peso(page, 'em cima').fill('20');
  await folha(page).getByRole('button', { name: /^Usar 220.kg na série 1$/ }).click();
  for (const etapa of ['etapa inicial', 'rest-pause 1', 'rest-pause 2']) await expect(pesoDaEtapa(page, etapa)).toHaveValue('220');
  await serie1(page).getByRole('button', { name: 'Concluir a série 1', exact: true }).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.concluida).toBe(true);
  expect(etapasEnviadas(api)).toEqual([[1, 220, 6], [2, 220, 5], [3, 220, 4]]);
  await abrirSerie(page, 2);
  await expect(faixa(page, 2).getByText('15 kg em cima · 72,5 kg no meio', { exact: true })).toBeVisible();
  await expect(faixa(page, 2).getByText('80% da WS', { exact: true })).toBeVisible();
});

test('o "Sim" na sugestão de hoje leva a divisão, e desfazer a única etapa não perde o que foi montado', async ({ page }) => {
  const api = await abrir(page, { sessoes: plano({ series: [CLUSTER] }), preferencias: { tema: 'CLARO', academia: ACADEMIA } });
  await page.getByRole('textbox', { name: /^Carga de trabalho de hoje/ }).fill('200');
  await repsDaEtapa(page, 'bloco 1').fill('4');
  await marcarEtapa(page, 'Bloco 1 feito, série 1').click();
  await serie1(page).getByRole('button', { name: /^Sim/ }).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ montagem: { esquerdo: MONTADO, direito: MONTADO } });
  await expect(pesoDaEtapa(page, 'bloco 2')).toHaveValue('200');
  await marcarEtapa(page, 'Bloco 1 feito, série 1').click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.etapas).toEqual([]);
  expect(ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ montagem: { esquerdo: MONTADO, direito: MONTADO } });
  await expect(faixa(page, 1).getByText('10 kg em cima · 90 kg no meio', { exact: true })).toBeVisible();
});

test('cluster sem internet: monta, registra, fecha, reabre e sincroniza um registro só', async ({ page }) => {
  let semRede = true;
  // `api.pedidos` guarda também o que caiu sem internet: aqui só o que o servidor recebeu.
  const entregues: Parameters<typeof enviados>[0] = [];
  const api = await abrir(page, {
    sessoes: plano({ series: [CLUSTER] }), preferencias: { tema: 'CLARO', academia: ACADEMIA }, eu: {},
    rotas: (f) => {
      const enviar = rotasDePlacasETrocaLivre(f)['POST /aluno/execucoes/lote'] as Extract<RespostasApi[string], (...a: never[]) => unknown>;
      return {
        'POST /aluno/execucoes/lote': (p, route) => {
          if (semRede) return route.abort('internetdisconnected');
          entregues.push(p);
          return enviar(p, route);
        },
      };
    },
  });
  await montarNasEtapas(page);
  await repsDaEtapa(page, 'bloco 1').fill('4');
  await marcarEtapa(page, 'Bloco 1 feito, série 1').click();
  // Digitado sem o ✓: ao sair vira etapa feita ("digitou, salvou"), com o total montado.
  await repsDaEtapa(page, 'bloco 2').fill('4');
  // A tentativa de envio prova que o registro já está no aparelho.
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.etapas?.length).toBeGreaterThanOrEqual(1);
  await page.reload();
  await expect(faixa(page, 1).getByText('10 kg em cima · 90 kg no meio', { exact: true })).toBeVisible();
  await expect(repsDaEtapa(page, 'bloco 2')).toHaveValue('4');
  await expect(marcarEtapa(page, 'Bloco 2 feito, série 1')).toBeChecked();
  await expect(pesoDaEtapa(page, 'bloco 3')).toHaveValue('200');
  await repsDaEtapa(page, 'bloco 3').fill('3');
  await marcarEtapa(page, 'Bloco 3 feito, série 1').click();
  await serie1(page).getByRole('button', { name: 'Concluir a série 1', exact: true }).click();
  semRede = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => ultimoDaSerie(entregues, 'w1')?.concluida, { timeout: 20_000 }).toBe(true);
  // Chegam dois estados do mesmo registro (o que estava na fila e o concluído): o que não pode é nascer um segundo.
  expect(new Set(enviados(entregues).map((r) => r.id)).size).toBe(1);
  expect(enviados(entregues).every((r) => r.montagem != null)).toBe(true);
  expect(etapasEnviadas({ pedidos: entregues })).toEqual([[1, 200, 4], [2, 200, 4], [3, 200, 3]]);
  expect(ultimoDaSerie(entregues, 'w1')).toMatchObject({ carga: 200, montagem: { esquerdo: MONTADO, direito: MONTADO } });
});

test('a divisão da última vez numa série com etapas volta com um "Usar", e o histórico a mostra', async ({ page }) => {
  const montagem = { aparelhoId: `padrao-${SUPINO}`, apelido: 'Máquina 1', ajustes: [], esquerdo: MONTADO, direito: MONTADO };
  const etapas = [1, 2, 3].map((posicao) => ({ posicao, repeticoes: 4, carga: posicao === 2 ? 180 : 200, situacao: 'FEITA' as const }));
  const api = await prepararAluno(page, { sessoes: plano({ series: [CLUSTER] }), eu: { retornoHabilitado: true } });
  Object.assign(api.f.painel!, { anteriores: { ate: '2026-10-19', exercicios: { [SUPINO]: { data: '2026-10-12', series: [{ tipo: 'WORKING', ordem: 1, carga: null, repeticoes: 12, etapas, montagem }] } } } });
  await page.goto(ENDERECO);
  await expect(faixa(page, 1).getByText('Da última vez', { exact: true })).toBeVisible();
  await faixa(page, 1).getByRole('button', { name: /^Usar na série 1\. Cada lado: 10.kg em cima · 90.kg no meio$/ }).click();
  await expect(pesoDaEtapa(page, 'bloco 3')).toHaveValue('200');
  await page.getByRole('button', { name: 'Histórico de Desenvolvimento na máquina' }).click();
  await expect(page.getByText(/^Aparelho: Máquina 1 · Cada lado: 10.kg em cima · 90.kg no meio • 200.kg de anilhas$/)).toBeVisible();
  await semRolagemHorizontal(page);
});

test('cluster na máquina que não divide: o peso de cada bloco é o total, e a série leva a marca', async ({ page }) => {
  const api = await abrir(page, { sessoes: plano({ series: [CLUSTER] }), preferencias: { tema: 'CLARO', academia: ACADEMIA } });
  await dizerQueNaoDivide(page);
  await expect(avisoSemDivisao(page)).toBeVisible();
  await expect(serie1(page).getByText('Perfil de resistência: 10% em cima · 90% no meio', { exact: true })).toBeVisible();
  for (const [i, bloco] of ['bloco 1', 'bloco 2', 'bloco 3'].entries()) {
    await pesoDaEtapa(page, bloco).fill('150');
    await repsDaEtapa(page, bloco).fill('4');
    await marcarEtapa(page, `Bloco ${i + 1} feito, série 1`).click();
  }
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 150, montagem: { ...MAQUINA_1, semDivisao: true } });
  expect(etapasEnviadas(api)).toEqual([[1, 150, 4], [2, 150, 4], [3, 150, 4]]);
  expect(api.errosDaPagina).toEqual([]);
});
