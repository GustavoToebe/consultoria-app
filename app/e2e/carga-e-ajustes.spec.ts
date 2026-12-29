import { expect, test, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO } from './api-falsa';
import { capturar, LEG, prepararAluno, semRolagemHorizontal, ultimoDaSerie } from './placasDoAluno';

/**
 * "Carga e ajustes" (`docs/planos/carga-e-ajustes.md`): os casos em que dava para perder dado, o que cada equipamento mostra e a
 * folha em 320 px. O caminho comum está em `aparelho-na-serie` e `carga-extra-e-academia`. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const DO_DIA = '/aluno/sessao/sa/ex-leg?data=2026-10-19';
const ws = (uid: string): Serie => ({ uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null });
function plano(modalidade = 'MAQUINA', equipamento: string | null = 'Polia'): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade, equipamento, alternativas: [], series: [ws('w1'), ws('w2')] };
  return [s];
}
const lado = (kg: number) => [{ nome: 'Suporte 1', anilhas: [{ kg, quantidade: 1 }] }];
const maquina = (extra: object = {}) => ({ aparelhoId: 'a1', apelido: 'Máquina 1', ajustes: [{ nome: 'Banco', posicao: 4, limite: null }], esquerdo: [], direito: [], ...extra });
/** O que a mesma série teve em 12/10. */
const comUltimaVez = async (page: Page, anterior: object, opcoes: Parameters<typeof prepararAluno>[1] = {}) => {
  const api = await prepararAluno(page, { sessoes: plano(), eu: { retornoHabilitado: true }, ...opcoes });
  Object.assign(api.f.painel!, { anteriores: { ate: '2026-10-19', exercicios: { [LEG]: { data: '2026-10-12', series: [{ tipo: 'WORKING', ordem: 1, repeticoes: 8, etapas: null, ...anterior }] } } } });
  await page.goto(DO_DIA);
  await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
  return api;
};

const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const folha = (page: Page) => page.getByRole('dialog', { name: /^(Carga e ajustes|Ajustes da máquina|Onde fica o peso\?|Minhas anilhas|Outro ajuste|Alavanca de resistência|Nome das posições), / });
const botao = (page: Page, nome: string | RegExp) => folha(page).getByRole('button', { name: nome, ...(typeof nome === 'string' && { exact: true }) });
const pino = (page: Page) => folha(page).getByRole('textbox', { name: 'Peso no pino da série 1, em quilos', exact: true });
const equipamentoNaFolha = (page: Page, nome: string) => botao(page, `Trocar o equipamento: ${nome}`);
const naSerie = (page: Page, n: number) => page.getByTestId(`carga-e-ajustes-${n}`);
/** "Trocar" o equipamento e voltar à carga. */
async function trocarPara(page: Page, equipamento: 'Máquina de pino' | 'Máquina com anilhas') {
  await folha(page).getByRole('button', { name: /^Trocar o equipamento/ }).click();
  await folha(page).getByRole('radio', { name: new RegExp(`^${equipamento}`) }).click();
  await folha(page).getByRole('button', { name: 'Pronto', exact: true }).click();
}
const abrirFolha = (page: Page, n = 1) => naSerie(page, n).getByRole('button', { name: new RegExp(`arga e ajustes da série ${n}`) }).click();

test('"Usar" da última vez vale como digitado: com as repetições a série salva sozinha', async ({ page }) => {
  const extra = { base: { valor: 50, unidade: 'kg' }, adicional: { valor: 7.5, unidade: 'kg' }, anilhas: [{ kg: 5, quantidade: 1 }, { kg: 2.5, quantidade: 1 }] };
  const api = await comUltimaVez(page, { carga: 57.5, cargaExtra: extra, montagem: maquina() });
  await expect(naSerie(page, 1).getByText('Da última vez')).toBeVisible();
  await naSerie(page, 1).getByRole('button', { name: /^Usar 50 \+ 7,5.kg · Banco 4 na série 1$/ }).click();
  await expect(naSerie(page, 1).getByRole('button', { name: /^Carga e ajustes da série 1: 50 \+ 7,5.kg · Banco 4$/ })).toBeVisible();
  await reps(page, 1).fill('8');
  await abrirSerie(page, 2);
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 57.5, repeticoes: 8, concluida: true, cargaExtra: extra, montagem: { aparelhoId: 'a1' } });
  expect(api.errosDaPagina).toEqual([]);
});

test('adicional antigo digitado em libra continua com o mesmo valor, e a grade explica por que não soma', async ({ page }) => {
  const extra = { base: { valor: 50, unidade: 'kg' }, adicional: { valor: 5, unidade: 'lb' } };
  const api = await comUltimaVez(page, { carga: 52.27, cargaExtra: extra, montagem: null });
  await abrirFolha(page);
  const adicional = folha(page).getByRole('textbox', { name: 'Adicional da série 1, em libras' });
  await expect(adicional).toHaveValue('5');
  await botao(page, 'Adicionar anilha de 5 kg da série 1').click();
  await expect(folha(page).getByText('Apague o adicional em lb para somar anilhas em kg.')).toBeVisible();
  await expect(adicional).toHaveValue('5');
  await botao(page, /^Usar 52,27.kg na série 1$/).click();
  await reps(page, 1).fill('8');
  await abrirSerie(page, 2);
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 52.27, cargaExtra: extra });
});

test('lados diferentes abrem com a chave desligada; trocar de equipamento e salvar só o ajuste não apaga as anilhas', async ({ page }) => {
  const api = await comUltimaVez(page, { carga: 35, montagem: maquina({ esquerdo: lado(20), direito: lado(15) }) });
  await naSerie(page, 1).getByRole('button', { name: /^Usar / }).click();
  await expect(carga(page, 1)).toHaveValue('35');
  await abrirFolha(page);
  await expect(folha(page).getByRole('switch', { name: 'Os dois lados iguais' })).not.toBeChecked();
  await expect(folha(page).getByText('20 à esquerda + 15 à direita, sem contar a máquina')).toBeVisible();
  await capturar(page, 'cea-lados-diferentes');
  await trocarPara(page, 'Máquina de pino');
  await botao(page, 'Ajustes da máquina: Banco 4').click();
  await botao(page, 'Aumentar 1 posição em Banco').click();
  await botao(page, 'Pronto').click();
  await botao(page, 'Salvar ajustes').click();
  await reps(page, 1).fill('8');
  await abrirSerie(page, 2);
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 35, montagem: { ajustes: [{ nome: 'Banco', posicao: 5 }], esquerdo: lado(20), direito: lado(15) } });
});

test('anilhas montadas nos lados não somem caladas ao salvar só o ajuste no pino', async ({ page }) => {
  await prepararAluno(page, { sessoes: plano() });
  await page.goto(DO_DIA);
  await abrirFolha(page);
  await trocarPara(page, 'Máquina com anilhas');
  await botao(page, /^Adicionar anilha de 20 kg de cada lado/).click();
  await trocarPara(page, 'Máquina de pino');
  await botao(page, 'Ajustes da máquina: Nenhum anotado').click();
  await botao(page, 'Adicionar ajuste Banco').click();
  await botao(page, 'Aumentar 1 posição em Banco').click();
  await botao(page, 'Pronto').click();
  await botao(page, 'Salvar ajustes').click();
  await expect(page.getByText('As anilhas que você montou não entram na série. Para usar, toque em "Trocar" e volte para o equipamento com anilhas.')).toBeVisible();
  await capturar(page, 'cea-aviso-so-ajustes');
  await page.getByRole('button', { name: 'Continuar editando' }).click();
  await trocarPara(page, 'Máquina com anilhas');
  await botao(page, /^Usar 40.kg na série 1$/).click();
  await expect(carga(page, 1)).toHaveValue('40');
  await expect(naSerie(page, 1).getByText(/Banco 1/)).toBeVisible();
});

test('peso editado no pino não zera a série ao tocar em "Usar" com as anilhas vazias', async ({ page }) => {
  await prepararAluno(page, { sessoes: plano() });
  await page.goto(DO_DIA);
  await carga(page, 1).fill('40');
  await abrirFolha(page);
  await pino(page).fill('60');
  await trocarPara(page, 'Máquina com anilhas');
  await botao(page, 'Usar na série 1').click();
  await expect(folha(page).getByText('Informe o peso ou anote um ajuste.')).toBeVisible();
  await trocarPara(page, 'Máquina de pino');
  await expect(pino(page)).toHaveValue('60');
  await botao(page, 'Diminuir 1 kg em peso no pino da série 1').click();
  await botao(page, /^Usar 59.kg na série 1$/).click();
  await expect(carga(page, 1)).toHaveValue('59');
});

test('peso editado no pino avisa antes de se perder com as anilhas vazias, também com a máquina já escolhida', async ({ page }) => {
  await comUltimaVez(page, { carga: 50, montagem: maquina() });
  await naSerie(page, 1).getByRole('button', { name: /^Usar / }).click();
  await abrirFolha(page);
  await pino(page).fill('60');
  await trocarPara(page, 'Máquina com anilhas');
  await botao(page, 'Usar na série 1').click();
  await expect(page.getByText('O peso que você pôs no pino não entra na série. Para usar, toque em "Trocar" e volte para "Máquina de pino".')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar editando' }).click();
  await trocarPara(page, 'Máquina de pino');
  await botao(page, /^Usar 60.kg na série 1$/).click();
  await expect(carga(page, 1)).toHaveValue('60');
});

test('tirar um lado de 20 + 20 tira os 40 kg da série, e o ✓ não os devolve pela sugestão', async ({ page }) => {
  const api = await comUltimaVez(page, { carga: 40, montagem: maquina({ esquerdo: lado(20), direito: lado(20) }) });
  Object.assign(api.f.painel!, { ultimasCargas: { [LEG]: { carga: 40, repeticoes: 7, data: '2026-10-12' } } });
  await page.reload();
  await expect(carga(page, 1)).toHaveAttribute('placeholder', '40');
  await naSerie(page, 1).getByRole('button', { name: /^Usar / }).click();
  await expect(carga(page, 1)).toHaveValue('40');
  await abrirFolha(page);
  await folha(page).getByRole('switch', { name: 'Os dois lados iguais' }).click();
  await botao(page, 'Tirar uma anilha de 20 kg do lado direito').click();
  await expect(folha(page).getByText('só o lado esquerdo: 20')).toBeVisible();
  await botao(page, 'Usar na série 1').click();
  await expect(carga(page, 1)).toHaveValue('');
  await expect(carga(page, 1)).not.toHaveAttribute('placeholder', '40');
  await reps(page, 1).fill('8');
  await expect(page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ })).toBeDisabled();
  expect(ultimoDaSerie(api.pedidos, 'w1')?.carga ?? null).toBeNull();
});

test('"Salvar ajustes" a partir do cartão não grava na série as anilhas da última vez', async ({ page }) => {
  await comUltimaVez(page, { carga: 40, montagem: maquina({ esquerdo: lado(20), direito: lado(20) }) });
  await abrirFolha(page);
  await botao(page, 'Ajustes da máquina: Banco 4').click();
  await botao(page, 'Aumentar 1 posição em Banco').click();
  await botao(page, 'Pronto').click();
  await botao(page, 'Salvar ajustes').click();
  await expect(naSerie(page, 1).getByRole('button', { name: 'Carga e ajustes da série 1: Banco 5' })).toBeVisible();
  await expect(carga(page, 1)).toHaveValue('');
});

test('aquecimento de 20 kg com anilhas não vira "Da série 1" na de trabalho: vale a última vez', async ({ page }) => {
  const sessoes = plano();
  Object.assign(sessoes[0]!.exercicios[0]!.series[0]!, { repsMin: 12, repsMax: 15 });
  await comUltimaVez(page, { ordem: 2, carga: 57.5, cargaExtra: { base: { valor: 50, unidade: 'kg' }, adicional: { valor: 7.5, unidade: 'kg' } }, montagem: maquina() }, { sessoes });
  await abrirFolha(page);
  await trocarPara(page, 'Máquina com anilhas');
  await botao(page, /^Adicionar anilha de 10 kg de cada lado/).click();
  await botao(page, /^Usar 20.kg na série 1$/).click();
  await reps(page, 1).fill('12');
  await page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ }).click();
  await abrirSerie(page, 2);
  await expect(naSerie(page, 2).getByText('Da última vez')).toBeVisible();
  await expect(naSerie(page, 2).getByText('Da série 1')).toHaveCount(0);
  await naSerie(page, 2).getByRole('button', { name: /^Usar 50 \+ 7,5.kg · Banco 4 na série 2$/ }).click();
  await expect(naSerie(page, 2).getByText(/50 \+ 7,5.kg · Banco 4/)).toBeVisible();
});

test('trocar de máquina e voltar desfaz as anilhas que vieram dela; carga digitada não as recebe', async ({ page }) => {
  await prepararAluno(page, { sessoes: plano() });
  await page.goto(DO_DIA);
  // Máquina 1 com 15 de cada lado; Máquina 2 só com o pino.
  await abrirFolha(page);
  await botao(page, 'Ajustes da máquina: Nenhum anotado').click();
  await botao(page, 'Adicionar ajuste Banco').click();
  await botao(page, 'Aumentar 1 posição em Banco').click();
  await botao(page, 'Pronto').click();
  await trocarPara(page, 'Máquina com anilhas');
  await botao(page, /^Adicionar anilha de 15 kg de cada lado/).click();
  await botao(page, /^Usar 30.kg na série 1$/).click();
  await abrirFolha(page);
  await botao(page, 'Ajustes da máquina: Banco 1').click();
  await botao(page, 'Outra máquina').click();
  await botao(page, 'Pronto').click();
  await trocarPara(page, 'Máquina de pino');
  await pino(page).fill('50');
  await botao(page, /^Usar 50.kg na série 1$/).click();

  const trocarDeMaquina = async (nome: string) => {
    await botao(page, /^Ajustes da máquina:/).click();
    await folha(page).getByRole('radio', { name: nome }).click();
    await botao(page, 'Pronto').click();
  };
  // Os 50 kg foram digitados: a Máquina 1 não traz os 30 dela.
  await abrirFolha(page);
  await trocarDeMaquina('Máquina 1');
  await expect(equipamentoNaFolha(page, 'Máquina de pino')).toBeVisible();
  await expect(pino(page)).toHaveValue('50');
  await botao(page, 'Fechar').click();
  await page.getByRole('button', { name: 'Sair sem salvar' }).click();

  // Série 2 vazia: a Máquina 1 traz os 15 por lado, e voltar à 2 os leva embora.
  await abrirSerie(page, 2);
  await abrirFolha(page, 2);
  await trocarDeMaquina('Máquina 1');
  await expect(equipamentoNaFolha(page, 'Máquina com anilhas')).toBeVisible();
  await expect(folha(page).getByText('15 de cada lado, sem contar a máquina')).toBeVisible();
  await trocarDeMaquina('Máquina 2');
  await expect(equipamentoNaFolha(page, 'Máquina de pino')).toBeVisible();
  await trocarPara(page, 'Máquina com anilhas');
  await expect(folha(page).getByRole('button', { name: /^Tirar uma anilha/ })).toHaveCount(0);
  await expect(folha(page).getByText('15 de cada lado, sem contar a máquina')).toHaveCount(0);
});

test('segunda máquina sem nome e sem ajuste existe; a arquivada não volta na outra série', async ({ page }) => {
  const api = await comUltimaVez(page, { carga: 50, montagem: maquina() });
  await naSerie(page, 1).getByRole('button', { name: /^Usar / }).click();
  await abrirFolha(page);
  await botao(page, 'Ajustes da máquina: Banco 4').click();
  await botao(page, 'Outra máquina').click();
  await botao(page, 'Pronto').click();
  await botao(page, 'Salvar ajustes').click();
  await reps(page, 1).fill('8');
  await abrirSerie(page, 2);
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 50, montagem: { apelido: 'Máquina 2', ajustes: [] } });
  await abrirFolha(page, 2);
  await botao(page, /^Ajustes da máquina:/).click();
  await botao(page, 'Arquivar a máquina').click();
  await expect(folha(page).getByRole('radio', { name: 'Máquina 2' })).toHaveCount(0);
  await expect(folha(page).getByRole('radio', { name: 'Máquina 1' })).toBeVisible();
  await botao(page, 'Fechar').click();
  await page.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(naSerie(page, 2).getByText('Da série 1')).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('ajuste com nome e sem posição leva de volta à tela de ajustes, no campo', async ({ page }) => {
  await prepararAluno(page, { sessoes: plano() });
  await page.goto(DO_DIA);
  await abrirFolha(page);
  await botao(page, 'Ajustes da máquina: Nenhum anotado').click();
  // Oferecido pronto e nem tocado: some sem erro. Renomeado, falta a posição.
  await botao(page, 'Adicionar ajuste Encosto').click();
  await botao(page, 'Adicionar ajuste Banco').click();
  await botao(page, 'Mais opções de Banco').click();
  await folha(page).getByRole('textbox', { name: 'Nome do ajuste 2' }).fill('Pé');
  await botao(page, 'Pronto').click();
  await botao(page, 'Salvar ajustes').click();
  await expect(folha(page).getByText(/Cada ajuste precisa de nome e posição/)).toBeVisible();
  await expect(folha(page).getByRole('textbox', { name: 'Nome do ajuste 2' })).toBeFocused();
  await botao(page, 'Aumentar 1 posição em Pé').click();
  await botao(page, 'Pronto').click();
  await botao(page, 'Salvar ajustes').click();
  await expect(naSerie(page, 1).getByText('Pé 1', { exact: true })).toBeVisible();
});

test('"Outro ajuste": sugestão, o que falta, voltar sem perder e o aviso de quem não tocou em "Adicionar"', async ({ page }) => {
  await prepararAluno(page, { sessoes: plano() });
  await page.goto(DO_DIA);
  await abrirFolha(page);
  await botao(page, 'Ajustes da máquina: Nenhum anotado').click();
  await botao(page, 'Outro ajuste').click();
  const nome = folha(page).getByRole('textbox', { name: 'Nome do ajuste', exact: true });
  await botao(page, 'Adicionar').click();
  await expect(folha(page).getByText('Escreva o nome do ajuste ou toque numa sugestão.')).toBeVisible();
  await expect(nome).toBeFocused();
  await capturar(page, 'cea-outro-ajuste-erro');
  await folha(page).getByRole('radio', { name: 'Rolo do pé' }).click();
  await expect(nome).toHaveValue('Rolo do pé');
  await botao(page, 'Adicionar').click();
  await expect(folha(page).getByText('Informe a posição com − e +.')).toBeVisible();
  await botao(page, 'Aumentar 1 posição em Rolo do pé').click();
  // Voltar não adiciona nem perde; gravar assim pergunta antes.
  await botao(page, 'Voltar para os ajustes').click();
  await expect(folha(page).getByText('Rolo do pé')).toHaveCount(0);
  await botao(page, 'Voltar para a carga').click();
  await botao(page, 'Usar na série 1').click();
  await expect(page.getByText('Você começou um ajuste em "Outro ajuste" e não tocou em "Adicionar".')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(nome).toHaveValue('Rolo do pé');
  await botao(page, 'Adicionar').click();
  await expect(folha(page).getByLabel('Rolo do pé: 1', { exact: true })).toBeVisible();
  // O ⋯: nome, total e remover.
  await botao(page, 'Mais opções de Rolo do pé').click();
  await folha(page).getByRole('textbox', { name: 'Total de posições de Rolo do pé' }).fill('2');
  for (let i = 0; i < 3; i++) await botao(page, 'Aumentar 1 posição em Rolo do pé').click();
  await expect(folha(page).getByLabel('Rolo do pé: 2', { exact: true })).toBeVisible();
  await botao(page, 'Pronto').click();
  await botao(page, 'Salvar ajustes').click();
  await expect(naSerie(page, 1).getByText('Rolo do pé 2/2', { exact: true })).toBeVisible();
});

test('halteres: a folha é a de ajustes, e "Outro ajuste" volta para ela', async ({ page }) => {
  await prepararAluno(page, { sessoes: plano('LIVRE', 'Halteres') });
  await page.goto(DO_DIA);
  await abrirFolha(page);
  await botao(page, 'Outro ajuste').click();
  await folha(page).getByRole('textbox', { name: 'Nome do ajuste', exact: true }).fill('Inclinação do banco');
  for (let i = 0; i < 3; i++) await botao(page, 'Aumentar 1 posição em Inclinação do banco').click();
  await botao(page, 'Adicionar').click();
  await expect(folha(page).getByLabel('Inclinação do banco: 3', { exact: true })).toBeVisible();
  await expect(botao(page, /^Voltar/)).toHaveCount(0);
  await botao(page, 'Salvar ajustes').click();
  await expect(naSerie(page, 1).getByText('Inclinação do banco 3', { exact: true })).toBeVisible();
});

test('alavanca: tocar de novo tira, diminuir para na posição usada e apagar o nome não apaga a posição', async ({ page }) => {
  const perfis = ['1', '2', '3', '4'].map((n) => ({ id: `p${n}`, rotulo: n }));
  const api = await prepararAluno(page, { sessoes: plano(), eu: { retornoHabilitado: true }, rotas: () => ({
    'GET /aluno/aparelhos': { corpo: [{ id: 'a1', apelido: 'Perto da janela', versao: 1, arquivado: false, ajustes: [], perfis, ultimas: {} }] },
  }) });
  // A 3 só aparece nos recordes (treino antigo); a 1 foi a da última vez.
  Object.assign(api.f.painel!, {
    recordes: { ate: '2026-10-19', exercicios: { [`${LEG}|a1|p3`]: { maiorCarga: 60, maiorVolume: 600, repeticoesPorCarga: [{ carga: 60, repeticoes: 10 }] } } },
    anteriores: { ate: '2026-10-19', exercicios: { [LEG]: { data: '2026-10-12', series: [{ tipo: 'WORKING', ordem: 1, carga: 50, repeticoes: 8, etapas: null, montagem: maquina({ apelido: 'Perto da janela', ajustes: [], perfil: { id: 'p1', rotulo: '1' } }) }] } } },
  });
  await page.goto(DO_DIA);
  await expect(naSerie(page, 1).getByText(/Perfil 1/)).toBeVisible();
  await abrirFolha(page);
  await botao(page, 'Ajustes da máquina: Perfil 1').click();
  await botao(page, 'Alavanca de resistência, Posição 1').click();
  const posicao = (nome: string) => folha(page).getByRole('radio', { name: nome, exact: true });
  const menos = botao(page, 'Diminuir 1 posição em Quantas posições ela tem');
  await expect(posicao('4')).toBeVisible();
  await menos.click();
  await expect(posicao('4')).toHaveCount(0);
  await expect(menos).toBeDisabled();
  await expect(folha(page).getByText('A posição 3 pode estar num treino já registrado, por isso não sai.')).toBeVisible();
  await capturar(page, 'cea-alavanca-presa');
  await posicao('1').click();
  await expect(posicao('1')).not.toBeChecked();
  await posicao('2').click();
  await expect(posicao('2')).toBeChecked();
  await botao(page, /^Dar nome às posições/).click();
  await folha(page).getByRole('textbox', { name: 'Nome da posição 2' }).fill('Leve no começo');
  await folha(page).getByRole('textbox', { name: 'Nome da posição 3' }).fill('');
  await capturar(page, 'cea-alavanca-nomes');
  await botao(page, 'Voltar para a alavanca').click();
  await expect(posicao('Leve no começo')).toBeChecked();
  await expect(posicao('3')).toBeVisible();
  await botao(page, 'Pronto').click();
  await botao(page, 'Pronto').click();
  await botao(page, 'Salvar ajustes').click();
  await reps(page, 1).fill('8');
  await carga(page, 1).fill('50');
  await abrirSerie(page, 2);
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ montagem: { aparelhoId: 'a1', perfil: { id: 'p2', rotulo: 'Leve no começo' } } });
  expect(api.errosDaPagina).toEqual([]);
});

/** Todo botão da folha tem alvo de 44 px (o "pequeno" desenha 32 dentro dele). */
async function alvosDe44(page: Page) {
  for (const b of await folha(page).getByRole('button').all()) {
    const caixa = (await b.boundingBox())!;
    expect(Math.round(caixa.height), (await b.getAttribute('aria-label')) ?? '').toBeGreaterThanOrEqual(44);
    expect(Math.round(caixa.width), (await b.getAttribute('aria-label')) ?? '').toBeGreaterThanOrEqual(44);
  }
}

for (const [nome, modalidade, equipamento, naLinha, onde] of [
  ['polia', 'MAQUINA', 'Polia', 'Máquina de pino', 'pino'], ['barra', 'LIVRE', 'Barra', 'Barra com anilhas', 'lados'],
  ['maquina-de-placas', 'MAQUINA', 'Máquina de placas', 'Máquina com anilhas', 'lados'], ['halteres', 'LIVRE', 'Halteres', 'Halteres', null],
] as const) {
  test(`equipamento ${nome}: só o que serve aparece`, async ({ page }) => {
    await prepararAluno(page, { sessoes: plano(modalidade, equipamento) });
    await page.goto(DO_DIA);
    await abrirFolha(page);
    await expect(equipamentoNaFolha(page, naLinha)).toBeVisible();
    await expect(pino(page)).toHaveCount(onde === 'pino' ? 1 : 0);
    await expect(folha(page).getByRole('switch', { name: 'Os dois lados iguais' })).toHaveCount(onde === 'lados' ? 1 : 0);
    if (!onde) {
      await expect(botao(page, 'Adicionar ajuste Banco')).toBeVisible();
      await expect(folha(page).getByText('Alavanca de resistência')).toHaveCount(0);
    }
    await capturar(page, `cea-equipamento-${nome}`);
  });
}

for (const [largura, tema, fonte] of [[320, 'CLARO', false], [390, 'CLARO', false], [390, 'ESCURO', false], [1280, 'CLARO', false], [1280, 'ESCURO', false], [320, 'ESCURO', true]] as const) {
  test(`folha e série sem corte (${largura}, ${tema}${fonte ? ', texto maior' : ''})`, async ({ page }) => {
    const prefs = { tema, ...(fonte && { tamanhoTexto: 'EXTRA' }) };
    await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p)), [ALUNO.id, prefs] as const);
    const extra = { base: { valor: 50, unidade: 'kg' }, adicional: { valor: 7.5, unidade: 'kg' }, anilhas: [{ kg: 5, quantidade: 1 }, { kg: 2.5, quantidade: 1 }] };
    const ajustes = [{ nome: 'Banco', posicao: 4, limite: null }, { nome: 'Encosto', posicao: 2, limite: 10 }];
    await comUltimaVez(page, { carga: 57.5, cargaExtra: extra, montagem: maquina({ ajustes }) }, { largura });
    const marca = `cea-${largura}-${tema}${fonte ? '-grande' : ''}`;
    await naSerie(page, 1).scrollIntoViewIfNeeded();
    await capturar(page, `${marca}-cartao`);
    await abrirFolha(page);
    await semRolagemHorizontal(page);
    await alvosDe44(page);
    // "Outro" cabe inteiro na tecla, numa linha.
    expect((await folha(page).getByText('Outro', { exact: true }).boundingBox())!.height).toBeLessThan(30);
    await capturar(page, `${marca}-pino`);
    await botao(page, 'Ajustes da máquina: Banco 4 · Encosto 2/10').click();
    await alvosDe44(page);
    await semRolagemHorizontal(page);
    await capturar(page, `${marca}-ajustes`);
    await botao(page, 'Outro ajuste').click();
    await folha(page).getByRole('radio', { name: 'Rolo do pé' }).click();
    await botao(page, 'Aumentar 1 posição em Rolo do pé').click();
    await alvosDe44(page);
    await semRolagemHorizontal(page);
    await capturar(page, `${marca}-outro-ajuste`);
    await botao(page, 'Adicionar').click();
    await botao(page, 'Mais opções de Rolo do pé').click();
    await capturar(page, `${marca}-mais-opcoes`);
    await botao(page, 'Remover Rolo do pé').click();
    await botao(page, 'Alavanca de resistência, Não informada').click();
    await capturar(page, `${marca}-alavanca-vazia`);
    // Tocar várias vezes no mesmo lugar: o + continua embaixo do dedo.
    const mais = botao(page, 'Aumentar 1 posição em Quantas posições ela tem');
    const antes = (await mais.boundingBox())!;
    for (let i = 0; i < 3; i++) await mais.click();
    const depois = (await mais.boundingBox())!;
    expect(Math.abs(depois.y - antes.y)).toBeLessThan(antes.height / 2);
    await folha(page).getByRole('radio', { name: '2', exact: true }).click();
    await alvosDe44(page);
    await semRolagemHorizontal(page);
    await capturar(page, `${marca}-alavanca`);
    await botao(page, /^Dar nome às posições/).click();
    await semRolagemHorizontal(page);
    await botao(page, 'Pronto').click();
    await folha(page).getByRole('radio', { name: '2', exact: true }).click();
    for (let i = 0; i < 3; i++) await botao(page, 'Diminuir 1 posição em Quantas posições ela tem').click();
    await botao(page, 'Pronto').click();
    await botao(page, 'Pronto').click();
    await trocarPara(page, 'Máquina com anilhas');
    for (const kg of ['20', '20', '10', '5', '2,5']) await botao(page, new RegExp(`^Adicionar anilha de ${kg} kg de cada lado`)).click();
    await semRolagemHorizontal(page);
    await capturar(page, `${marca}-lados`);
    await botao(page, /^Usar 115.kg na série 1$/).click();
    await naSerie(page, 1).scrollIntoViewIfNeeded();
    await capturar(page, `${marca}-linha`);
    await semRolagemHorizontal(page);
  });
}
