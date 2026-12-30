import { expect, test, type Page } from '@playwright/test';

import type { ExercicioPlano, Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO } from './api-falsa';
import { capturar, enviados, prepararAluno, semRolagemHorizontal, SUPINO, ultimoDaSerie, type OpcoesDoAluno } from './placasDoAluno';

/**
 * Perfil de resistência no treino do aluno (`docs/planos/perfil-de-resistencia.md`): o peso de cada ponto de um lado, a soma dos
 * dois lados em kg, o back-off ponto a ponto com o montável, "Onde pesa mais" e o que continua igual sem pedido. 390 e 1280,
 * claro e escuro. Só dados fictícios; relógio em 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ENDERECO = '/aluno/sessao/sa/ex-des?data=2026-10-19';
const DIVISAO = [{ nome: 'Em cima', percentual: 10 }, { nome: 'No meio', percentual: 90 }, { nome: 'Embaixo', percentual: 0 }];
const PEDIDO = { divisao: DIVISAO, alavanca: '3', recado: 'comece com o braço em pé' };
const ACADEMIA = { anilhasKg: [20, 10, 5, 2.5], pilha: { passoKg: null, maximoKg: null, auxiliaresKg: [] }, halteresKg: [] };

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
  await folha(page).getByRole('button', { name: /^Usar 200.kg na série 1$/ }).click();
  await reps(page, 1).fill('7');
}

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO']) {
    const marca = `${largura}-${tema.toLowerCase()}`;
    test(`10 em cima e 90 no meio viram 200 kg, e o back-off sai em cada ponto (${marca})`, async ({ page }) => {
      const api = await abrir(page, { largura, preferencias: { tema, academia: ACADEMIA } });
      // O pedido em %, sem inventar peso; a alavanca e o recado em texto.
      await expect(faixa(page, 1).getByText('10% em cima · 90% no meio', { exact: true })).toBeVisible();
      await expect(page.getByText('Perfil de resistência: alavanca 3', { exact: true })).toBeVisible();
      await expect(page.getByText('Recado do ajuste: comece com o braço em pé', { exact: true })).toBeVisible();
      await capturar(page, `aluno-pedido-${marca}`);

      await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
      await expect(folha(page).getByText('Treinador: 90%', { exact: true })).toBeVisible();
      // O ponto em 0% não está no resumo, mas aparece no lançamento: "Embaixo, 0 kg, Treinador: 0%".
      const zerado = folha(page).getByRole('group', { name: 'Embaixo', exact: true });
      await expect(zerado.getByText('Treinador: 0%', { exact: true })).toBeVisible();
      await expect(peso(page, 'embaixo')).toHaveAttribute('placeholder', '0');
      await expect(zerado.getByText('kg', { exact: true })).toBeVisible();
      await expect(folha(page).getByRole('radio', { name: 'Pino da máquina' })).toHaveCount(0);
      await expect(folha(page).getByRole('button', { name: 'Mais de um suporte por lado' })).toHaveCount(0);
      await capturar(page, `aluno-folha-vazia-${marca}`);
      await peso(page, 'em cima').fill('10');
      // As anilhas do ponto aberto (o de maior porcentagem) somam no campo.
      for (const kg of ['20', '20', '20', '20', '10']) await folha(page).getByRole('button', { name: new RegExp(`^Adicionar anilha de ${kg} kg no meio, de cada lado`) }).click();
      await expect(peso(page, 'no meio')).toHaveValue('90');
      await expect(folha(page).getByText('100 de cada lado, sem contar a máquina')).toBeVisible();
      await semRolagemHorizontal(page);
      await capturar(page, `aluno-folha-${marca}`);

      await folha(page).getByRole('button', { name: 'Onde pesa mais', exact: true }).click();
      await expect(folha(page).getByRole('img', { name: 'Começo do movimento: o braço em cima está deitado' })).toBeVisible();
      await expect(folha(page).getByText('O braço deitado pesa mais.', { exact: true })).toBeVisible();
      await capturar(page, `aluno-onde-pesa-mais-${marca}`);
      await folha(page).getByRole('button', { name: 'Entendi', exact: true }).click();
      await expect(peso(page, 'em cima')).toHaveValue('10');
      await folha(page).getByRole('button', { name: /^Usar 200.kg na série 1$/ }).click();

      await expect(carga(page, 1)).toHaveValue('200');
      await expect(faixa(page, 1).getByText('10 em cima · 90 no meio', { exact: true })).toBeVisible();
      await reps(page, 1).fill('7');
      await marcar(page, 1).click();
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.concluida).toBe(true);
      const lado = [suporte('Em cima', [10, 1]), suporte('No meio', [20, 4], [10, 1])];
      // O ponto sem peso não vai: o servidor recusa suporte sem anilha.
      expect(ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 200, repeticoes: 7, montagem: { esquerdo: lado, direito: lado } });

      await abrirSerie(page, 2);
      await expect(faixa(page, 2).getByText('80% da WS, cada lado', { exact: true })).toBeVisible();
      await expect(faixa(page, 2).getByText('8 em cima · 72 no meio', { exact: true })).toBeVisible();
      await expect(faixa(page, 2).getByText('7,5 em cima · 72,5 no meio', { exact: true })).toBeVisible();
      await expect(carga(page, 2)).toHaveAttribute('placeholder', '160');
      await semRolagemHorizontal(page);
      await faixa(page, 2).scrollIntoViewIfNeeded();
      await capturar(page, `aluno-back-off-${marca}`);

      await faixa(page, 2).getByRole('button', { name: 'Usar 7,5 em cima · 72,5 no meio na série 2', exact: true }).click();
      await expect(carga(page, 2)).toHaveValue('160');
      await expect(faixa(page, 2).getByText('7,5 em cima · 72,5 no meio', { exact: true })).toBeVisible();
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

test('back-off: o ✓ grava a conta exata, e sem academia não há sugestão de montagem', async ({ page }) => {
  const api = await abrir(page);
  await lancarAWs(page);
  await marcar(page, 1).click();
  await abrirSerie(page, 2);
  await expect(faixa(page, 2).getByText('8 em cima · 72 no meio', { exact: true })).toBeVisible();
  await expect(faixa(page, 2).getByText('Dá para montar com as suas anilhas')).toHaveCount(0);
  // Peso digitado à mão manda: a conta sai da faixa, e volta quando o campo é apagado.
  await carga(page, 2).fill('150');
  await expect(faixa(page, 2).getByText(/da WS/)).toHaveCount(0);
  await expect(faixa(page, 2).getByText('10% em cima · 90% no meio', { exact: true })).toBeVisible();
  await carga(page, 2).fill('');
  // "Mudar" abre a folha na conta exata.
  await faixa(page, 2).getByRole('button', { name: 'Mudar o peso de cada ponto da série 2', exact: true }).click();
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
  // Tocar numa anilha substitui o que estava escrito: o erro sai e o "Usar" volta.
  await folha(page).getByRole('button', { name: 'Anilhas em cima, de cada lado. Treinador: 10%', exact: true }).click();
  await folha(page).getByRole('button', { name: /^Adicionar anilha de 5 kg em cima, de cada lado/ }).click();
  await expect(peso(page, 'em cima')).toHaveValue('5');
  await expect(folha(page).getByText(/^Use um peso de até/)).toHaveCount(0);
  // Lados diferentes: um campo por lado, e a faixa diz os dois.
  await peso(page, 'em cima').fill('20');
  await folha(page).getByRole('switch', { name: 'Os dois lados iguais' }).click();
  await peso(page, 'em cima', 'do lado direito').fill('10');
  await capturar(page, 'aluno-folha-lados-390-claro');
  await folha(page).getByRole('button', { name: /^Usar 210.kg na série 1$/ }).click();
  await expect(faixa(page, 1).getByText('Esquerdo: 20 em cima · 90 no meio', { exact: true })).toBeVisible();
  await expect(faixa(page, 1).getByText('Direito: 10 em cima · 90 no meio', { exact: true })).toBeVisible();
  await reps(page, 1).fill('6');
  await marcar(page, 1).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')?.carga).toBe(210);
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

for (const largura of [390, 1280]) {
  test(`pontos renomeados: o desenho e "Onde pesa mais" seguem a posição (${largura})`, async ({ page }) => {
    const divisao = [{ nome: 'Suporte mais de cima', percentual: 30 }, { nome: 'Centro', percentual: 70 }, { nome: 'Base', percentual: null }];
    await abrir(page, { largura, sessoes: plano({ perfilDeResistencia: { divisao } }) });
    await faixa(page, 1).getByRole('button', { name: 'Lançar peso de cada ponto da série 1', exact: true }).click();
    const base = folha(page).getByRole('group', { name: 'Base', exact: true });
    await expect(base.getByText('Treinador: 0%', { exact: true })).toBeVisible();
    await peso(page, 'centro').fill('70');
    await expect(folha(page).getByRole('img', { name: 'Desenho da máquina com o peso de cada ponto' })).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `aluno-renomeado-${largura}-claro`);
    await folha(page).getByRole('button', { name: 'Onde pesa mais', exact: true }).click();
    await expect(folha(page).getByRole('img', { name: 'Começo do movimento: o braço em cima está deitado' })).toBeVisible();
  });
}

test('sem o pedido a série e a folha são as de sempre; só a alavanca aparece em texto', async ({ page }) => {
  await abrir(page, { sessoes: plano({ perfilDeResistencia: { alavanca: '3' } }) });
  await expect(page.getByText('Perfil de resistência: alavanca 3', { exact: true })).toBeVisible();
  await faixa(page, 1).getByRole('button', { name: 'Carga e ajustes da série 1', exact: true }).click();
  await expect(folha(page).getByRole('radio', { name: 'Pino da máquina' })).toBeVisible();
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
  await expect(page.getByText(/^Aparelho: Máquina 1 · 30.kg por lado \(Alavanca 1: 20.kg · Alavanca 2: 10.kg\) • 60.kg de anilhas$/)).toBeVisible();
  await semRolagemHorizontal(page);
  await capturar(page, 'aluno-historico-do-exercicio-por-ponto-390');
});
