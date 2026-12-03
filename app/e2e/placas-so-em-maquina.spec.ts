import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { AVISO_PRIMEIRA_VEZ_EM_PLACAS } from '../src/dominio/cargaEmPlacas';
import { sessaoFalsa } from './aluno';
import { ALUNO, json, type PedidoFalso } from './api-falsa';
import {
  diaComExercicio, ELEVACAO, LEG, LISTA_DO_DIA, prepararAluno, semRolagemHorizontal, serieFeita, SUPINO, SUPINO_HALTERES, ultimoDaSerie, type OpcoesDoAluno,
} from './placasDoAluno';

/**
 * Placas só em máquina (D20) e "Carga de trabalho de hoje" em placas (D21), `docs/planos/placas-no-aluno.md`: o seletor
 * kg | Placas só aparece no exercício de máquina (`modalidade = MAQUINA`); barra, halter e peso do corpo ficam em kg mesmo
 * com `em_placas` guardado. Na máquina em placas, o bloco da carga de trabalho mostra e recebe placas, mas a base continua em
 * kg e só muda quando o aluno digita ou toca − / +: 62,5 kg aparecem como 13 placas e continuam 62,5 kg ao abrir, focar,
 * minimizar, recarregar e sair. API simulada, só dados fictícios; relógio em 19/10/2026; arredondamento de 2,5 kg.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>` (prefixo em `E2E_FASE`, padrão `depois`).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const FASE = process.env.E2E_FASE ?? 'depois';
const DATA = '2026-10-19';
const exercicio = (uid: string) => `/aluno/sessao/sa/${uid}?data=${DATA}`;
const CHAVE_DAS_CARGAS = `treinos:${ALUNO.id}:cargas`;
const CHAVE_DA_BASE = `ex-leg|${DATA}`;

const PCT = (p: number) => ({ modo: 'PERCENTUAL_WS', percentualMin: p, percentualMax: null }) as const;
const CT = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null } as const;
const serie = (uid: string, tipo: string, carga: Serie['carga'], repsMin: number, repsMax: number): Serie =>
  ({ uid, tipo, repsMin, repsMax, carga, esforco: null, descansoSegundos: null });

/**
 * Leg press (máquina: aquecimento 50%, WS e back off 80%), Supino reto (peso livre), Supino com halteres (peso livre, de
 * halter) e Elevação pélvica (peso do corpo), todos com carga de trabalho.
 */
function plano(): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 4);
  const [a, b, c, d] = s.exercicios as [Sessao['exercicios'][number], Sessao['exercicios'][number], Sessao['exercicios'][number], Sessao['exercicios'][number]];
  const duas = (p: string) => [serie(`${p}-1`, 'WORKING', CT, 8, 10), serie(`${p}-2`, 'WORKING', CT, 8, 10)];
  s.exercicios = [
    { ...a, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', alternativas: [],
      series: [serie('leg-aq', 'WARM_UP', PCT(50), 10, 12), serie('leg-ws', 'WORKING', CT, 6, 8), serie('leg-bo', 'BACK_OFF', PCT(80), 8, 10)] },
    { ...b, uid: 'ex-sup', exercicioId: SUPINO, nome: 'Supino reto', modalidade: 'LIVRE', alternativas: [], series: duas('sup') },
    { ...c, uid: 'ex-hal', exercicioId: SUPINO_HALTERES, nome: 'Supino com halteres', modalidade: 'LIVRE', alternativas: [], series: duas('hal') },
    { ...d, uid: 'ex-cor', exercicioId: ELEVACAO, nome: 'Elevação pélvica', modalidade: 'PESO_CORPORAL', alternativas: [], series: duas('cor') },
  ];
  return [s];
}
const NAO_MAQUINA = [
  { uid: 'ex-sup', nome: 'Supino reto' },
  { uid: 'ex-hal', nome: 'Supino com halteres' },
  { uid: 'ex-cor', nome: 'Elevação pélvica' },
] as const;

const escolha = (id: string, emPlacas: boolean, pesoDaPlacaKg: number | null = 5) => ({ exercicioId: id, emPlacas, pesoDaPlacaKg, alteradoEm: '2026-10-18T12:00:00Z' });
/** O servidor guarda "em placas" para TODOS os exercícios (inclusive os que não são de máquina). */
const tudoEmPlacas = (peso: number | null = 5) => [LEG, SUPINO, SUPINO_HALTERES, ELEVACAO].map((id) => escolha(id, true, peso));
/** A última WS do Leg press em 12/10 (em placas quando `placas` vem) e a do Supino (40 kg). */
const historico = (cargaDoLeg: number, placas?: { placas: number; peso: number }) => [
  diaComExercicio('2026-10-12', 'ex-leg', LEG, 'Leg press', [serieFeita('h-leg', 'leg-ws', cargaDoLeg, 7, placas)]),
  diaComExercicio('2026-10-12', 'ex-sup', SUPINO, 'Supino reto', [serieFeita('h-sup', 'sup-1', 40, 9)]),
];

const abrir = (page: Page, o: OpcoesDoAluno = {}) => prepararAluno(page, { sessoes: plano(), arredondamentoKg: 2.5, ...o });
const modo = (page: Page, nome = 'Leg press') => page.getByRole('radiogroup', { name: `Registrar a carga de ${nome} em` });
const baseEmPlacas = (page: Page) => page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em placas', exact: true });
const baseEmKg = (page: Page) => page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true });
const minimizada = (page: Page) => page.getByRole('button', { name: /^Carga de trabalho de hoje, .*, expandir para alterar$/ });
const minimizar = (page: Page) => page.getByRole('button', { name: 'Minimizar a carga de trabalho de hoje', exact: true });
const placas = (page: Page, n: number) => page.getByRole('textbox', { name: `Placas da série ${n}`, exact: true });
const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const ultimoRegistro = (page: Page) => page.getByText(/^Último registro: /);

/** Guarda a base do dia no aparelho (só na primeira carga da página: recarregar não a repõe). */
async function baseGravada(page: Page, kg: number) {
  await page.addInitScript(([k, v]) => {
    if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
  }, [CHAVE_DAS_CARGAS, JSON.stringify({ [CHAVE_DA_BASE]: kg })] as const);
}
/** Conta cada gravação da base do dia no aparelho (sobrevive ao recarregar), para provar que nada gravou sem o aluno mexer. */
async function espiarBase(page: Page) {
  await page.addInitScript((k) => {
    const w = window as unknown as { __gravacoesDaBase: string[] };
    w.__gravacoesDaBase = JSON.parse(sessionStorage.getItem('__gravacoesDaBase') ?? '[]') as string[];
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (chave: string, valor: string) {
      if (this === localStorage && chave === k) {
        w.__gravacoesDaBase.push(valor);
        sessionStorage.setItem('__gravacoesDaBase', JSON.stringify(w.__gravacoesDaBase));
      }
      return original.call(this, chave, valor);
    };
  }, CHAVE_DAS_CARGAS);
}
const gravacoesDaBase = (page: Page) => page.evaluate(() => (window as unknown as { __gravacoesDaBase: string[] }).__gravacoesDaBase.length);
const baseNoAparelho = (page: Page) => page.evaluate(([k, c]) => (JSON.parse(localStorage.getItem(k) ?? '{}') as Record<string, number>)[c] ?? null, [CHAVE_DAS_CARGAS, CHAVE_DA_BASE] as const);

/** Foca e tira o foco do campo da base (o que o aluno faz ao tocar e sair sem digitar). */
async function focarESair(page: Page, campo: Locator) {
  await campo.focus();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(campo).not.toBeFocused();
}

/**
 * Campo com a unidade colada (`sufixoColado`): número e unidade inteiros, numa linha, a unidade logo depois do número
 * (mesma medida do `carga-sem-botoes.spec.ts`).
 */
const medirCampo = (campo: Locator) => campo.evaluate((el: HTMLInputElement) => {
  const colado = el.parentElement!;
  const caixa = colado.parentElement!;
  const medida = colado.firstElementChild as HTMLElement;
  const unidade = [...caixa.children].find((c) => c !== colado) as HTMLElement;
  const cc = getComputedStyle(caixa);
  const rc = caixa.getBoundingClientRect();
  const rn = colado.getBoundingClientRect();
  const ru = unidade.getBoundingClientRect();
  const texto = medida.getBoundingClientRect().width - 2;
  const dentroDir = rc.right - parseFloat(cc.borderRightWidth) - parseFloat(cc.paddingRight);
  const dentroEsq = rc.left + parseFloat(cc.borderLeftWidth) + parseFloat(cc.paddingLeft);
  return {
    escrito: `${el.value || el.placeholder} ${unidade.textContent}`,
    caixa: Math.round(rc.width * 10) / 10,
    conjunto: Math.round((ru.right - rn.left) * 10) / 10,
    folga: Math.round((ru.left - (rn.left + texto)) * 10) / 10,
    cabe: medida.textContent === (el.value || el.placeholder) && texto <= el.clientWidth + 0.5 && el.scrollWidth <= el.clientWidth + 1
      && unidade.scrollWidth <= unidade.clientWidth + 1 && ru.right <= dentroDir + 0.5 && rn.left >= dentroEsq - 0.5 && rc.height <= 56,
  };
});
async function conferirCampo(campo: Locator, nome: string) {
  const m = await medirCampo(campo);
  test.info().annotations.push({ type: 'medida', description: `${nome}: ${JSON.stringify(m)}` });
  console.log(`[medida] ${nome}: ${JSON.stringify(m)}`);
  expect(m.cabe, `${nome}: "${m.escrito}" cortado (${JSON.stringify(m)})`).toBe(true);
  expect(m.folga, `${nome}: unidade longe do número`).toBeGreaterThanOrEqual(0);
  expect(m.folga, `${nome}: unidade longe do número`).toBeLessThanOrEqual(8);
}
/** A linha minimizada: o valor ("12 placas") numa linha só e o título sem corte. */
async function conferirLinhaMinimizada(page: Page, valor: string) {
  const m = await minimizada(page).evaluate((el, alvo) => {
    // O mais de dentro com o texto inteiro (o número tem um trecho próprio, de algarismos de largura fixa).
    const todos = [...el.querySelectorAll<HTMLElement>('*')];
    const normal = (n: HTMLElement) => n.textContent?.replace(/\u00A0/g, ' ');
    const folha = todos.filter((n) => normal(n) === alvo).at(-1);
    // O título ("Carga de trabalho de hoje · 12 placas"): o mais de dentro que ainda tem a frase inteira.
    const titulo = todos.filter((n) => normal(n) === `Carga de trabalho de hoje · ${alvo}`).at(-1);
    const r = el.getBoundingClientRect();
    return {
      achou: !!folha,
      linhasDoValor: folha ? folha.getClientRects().length : 0,
      tituloSemCorte: !!titulo && titulo.scrollHeight <= titulo.clientHeight + 1 && titulo.scrollWidth <= titulo.clientWidth + 1,
      dentroDaTela: r.right <= window.innerWidth + 0.5,
      altura: Math.round(r.height),
    };
  }, valor);
  test.info().annotations.push({ type: 'medida', description: `linha minimizada "${valor}": ${JSON.stringify(m)}` });
  console.log(`[medida] linha minimizada "${valor}" (${page.viewportSize()?.width} px): ${JSON.stringify(m)}`);
  expect(m, `linha minimizada "${valor}"`).toMatchObject({ achou: true, linhasDoValor: 1, tituloSemCorte: true, dentroDaTela: true });
}

async function capturar(page: Page, nome: string) {
  const base = process.env.E2E_CAPTURAS;
  if (!base) return;
  fs.mkdirSync(base, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(base, `${FASE}-${nome}.png`) });
}

const aceitar = (p: PedidoFalso, route: Parameters<typeof json>[0]) =>
  json(route, { resultados: ((p.corpo as { registros?: { id: string }[] }).registros ?? []).map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });

// ---- Capturas e medidas: 360, 390 e 1366, claro e escuro ----

for (const largura of [360, 390, 1366]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;
    test(`telas: máquina em placas (minimizada e aberta), em kg com o seletor, peso livre sem seletor e a lista (${sufixo})`, async ({ page }) => {
      const api = await abrir(page, { largura, tema, estado: { placas: tudoEmPlacas(), dias: historico(60, { placas: 12, peso: 5 }) } });
      await page.goto(exercicio('ex-leg'));
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      await expect(minimizada(page)).toHaveAccessibleName('Carga de trabalho de hoje, 12 placas, igual a 12 de outubro, expandir para alterar');
      if (largura < 1000) await conferirLinhaMinimizada(page, '12 placas');
      await semRolagemHorizontal(page);
      await capturar(page, `maquina-placas-minimizado-${sufixo}`);

      await minimizada(page).click();
      await expect(baseEmPlacas(page)).toHaveAttribute('placeholder', '12');
      await expect(ultimoRegistro(page)).toHaveText('Último registro: 12 placas × 7 em 12/10');
      if (largura < 1000) await conferirCampo(baseEmPlacas(page), `base 12 placas (${sufixo})`);
      await baseEmPlacas(page).fill('12');
      if (largura < 1000) await conferirCampo(baseEmPlacas(page), `base 12 placas digitada (${sufixo})`);
      await page.getByRole('heading', { level: 1 }).click(); // sem o foco (e a seleção) no campo da foto
      await semRolagemHorizontal(page);
      await capturar(page, `maquina-placas-bloco-aberto-${sufixo}`);

      await modo(page).getByRole('radio', { name: 'kg' }).click();
      await expect(baseEmKg(page)).toBeVisible();
      await expect(carga(page, 1)).toBeVisible();
      await semRolagemHorizontal(page);
      await capturar(page, `maquina-kg-seletor-${sufixo}`);

      await page.goto(exercicio('ex-sup'));
      await expect(page.getByRole('heading', { level: 1, name: 'Supino reto' })).toBeVisible();
      await expect(carga(page, 1)).toBeVisible();
      await expect(modo(page, 'Supino reto')).toHaveCount(0);
      await semRolagemHorizontal(page);
      await capturar(page, `peso-livre-sem-seletor-${sufixo}`);

      await page.goto(LISTA_DO_DIA);
      // Lacuna conhecida (relatada): o cartão da lista do dia mostra a base em kg mesmo com o exercício em placas, porque a
      // lista (`ExerciciosDoDia` e as rotas) não recebe a escolha de placas. Aqui o Leg press já voltou a kg.
      await expect(page.getByText(/^Carga de trabalho \(WS\) hoje: 60 kg$/)).toBeVisible();
      await semRolagemHorizontal(page);
      await capturar(page, `lista-do-dia-${sufixo}`);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

// ---- (a) Máquina: o seletor aparece, em kg e em placas, com e sem peso informado ----

test('(a) máquina sem peso informado: seletor em kg, o bloco e as séries em kg; Placas mostra o aviso e passa tudo a placas', async ({ page }) => {
  const api = await abrir(page, { estado: { placas: [escolha(LEG, false, null)], dias: historico(60) } });
  await page.goto(exercicio('ex-leg'));
  await expect(modo(page).getByRole('radio', { name: 'kg' })).toBeChecked();
  await expect(carga(page, 2)).toBeVisible();
  await expect(minimizada(page)).toHaveAccessibleName('Carga de trabalho de hoje, 60 quilos, igual a 12 de outubro, expandir para alterar');
  await minimizada(page).click();
  await expect(baseEmKg(page)).toHaveAttribute('placeholder', '60');

  await modo(page).getByRole('radio', { name: 'Placas' }).click();
  await expect(page.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true })).toBeVisible();
  await expect(placas(page, 2)).toHaveAttribute('placeholder', '12');
  await expect(baseEmPlacas(page)).toHaveAttribute('placeholder', '12');
  await expect(page.getByRole('button', { name: 'Aumentar 1 placa em carga de trabalho', exact: true })).toBeVisible();
  await expect.poll(() => api.f.placas.find((p) => p.exercicioId === LEG)?.emPlacas).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});

test('(a) máquina com placa de 7,5 kg: 60 kg são 8 placas no bloco minimizado e no campo', async ({ page }) => {
  const api = await abrir(page, { estado: { placas: [escolha(LEG, true, 7.5)], dias: historico(60) } });
  await page.goto(exercicio('ex-leg'));
  await expect(modo(page).getByRole('radio', { name: 'Placas' })).toBeChecked();
  await expect(page.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true })).toHaveCount(0);
  await expect(minimizada(page)).toHaveAccessibleName('Carga de trabalho de hoje, 8 placas, igual a 12 de outubro, expandir para alterar');
  await minimizada(page).click();
  await expect(baseEmPlacas(page)).toHaveAttribute('placeholder', '8');
  // O último registro foi em kg: continua dito em kg.
  await expect(ultimoRegistro(page)).toHaveText('Último registro: 60 kg × 7 em 12/10');
  expect(api.errosDaPagina).toEqual([]);
});

// ---- (b) Peso livre, halter e peso do corpo: sem seletor, tudo em kg, mesmo com "em placas" guardado ----

test('(b) peso livre, halter e peso do corpo com "em placas" guardado: sem seletor e sem placas; histórico e Salvar em kg', async ({ page }) => {
  const api = await abrir(page, {
    eu: { retornoHabilitado: true },
    estado: { placas: tudoEmPlacas(), dias: historico(60, { placas: 12, peso: 5 }) },
    rotas: () => ({ 'POST /aluno/sessoes-concluidas': aceitar }),
  });
  for (const { uid, nome } of NAO_MAQUINA) {
    await page.goto(exercicio(uid));
    await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
    await expect(carga(page, 1)).toBeVisible();
    await expect(modo(page, nome)).toHaveCount(0);
    await expect(placas(page, 1)).toHaveCount(0);
    await expect(baseEmPlacas(page)).toHaveCount(0);
    await expect(page.getByText(/placa/i)).toHaveCount(0);
  }

  await page.goto(exercicio('ex-sup'));
  await page.getByRole('button', { name: 'Histórico de Supino reto' }).click();
  const historicoDoSupino = page.getByRole('dialog', { name: 'Histórico' });
  await expect(historicoDoSupino.getByText('40 kg × 9', { exact: true })).toBeVisible();
  await expect(historicoDoSupino.getByText(/placa/i)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(historicoDoSupino).toHaveCount(0);

  // Uma série marcada e outra só preenchida: o "Salvar treino" marca a preenchida em kg.
  await carga(page, 2).fill('40');
  await reps(page, 2).fill('9');
  await marcar(page, 2).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'sup-2')).toMatchObject({ carga: 40, repeticoes: 9, concluida: true });
  expect(ultimoDaSerie(api.pedidos, 'sup-2')?.placas ?? null).toBeNull();
  await carga(page, 1).fill('42,5');
  await reps(page, 1).fill('8');
  await page.goto(LISTA_DO_DIA);
  // Meia hora depois do começo (o relógio está parado): a duração não pode ser 0.
  await page.clock.setFixedTime(new Date('2026-10-19T12:30:00-03:00'));
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
  await expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();
  await page.getByRole('alertdialog', { name: 'Séries sem marcar' }).getByRole('button', { name: 'Marcar e salvar' }).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'sup-1')).toMatchObject({ carga: 42.5, repeticoes: 8, concluida: true });
  const sup1 = ultimoDaSerie(api.pedidos, 'sup-1');
  expect(sup1?.placas ?? null).toBeNull();
  expect(sup1?.pesoDaPlacaKg ?? null).toBeNull();
  // A escolha guardada não foi apagada (D20: só ignorada).
  expect(api.f.placas.find((p) => p.exercicioId === SUPINO)?.emPlacas).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});

// ---- (c) Máquina em placas: a base continua em kg e só muda com o aluno ----

test('(c) base só do último registro (62,5 kg): 13 placas apagado; abrir, focar, minimizar, recarregar, sair e salvar não gravam nada', async ({ page }) => {
  await espiarBase(page);
  const api = await abrir(page, {
    eu: { retornoHabilitado: true },
    estado: { placas: [escolha(LEG, true)], dias: historico(62.5) },
    rotas: () => ({ 'POST /aluno/sessoes-concluidas': aceitar }),
  });
  await page.goto(exercicio('ex-leg'));
  await expect(minimizada(page)).toHaveAccessibleName('Carga de trabalho de hoje, 13 placas, igual a 12 de outubro, expandir para alterar');
  await minimizada(page).click();
  await expect(baseEmPlacas(page)).toHaveValue('');
  await expect(baseEmPlacas(page)).toHaveAttribute('placeholder', '13');
  await expect(ultimoRegistro(page)).toHaveText('Último registro: 62,5 kg × 7 em 12/10');
  // As séries em % saem dos 62,5 kg: back off de 80% = 50 kg = 10 placas.
  await expect(placas(page, 3)).toHaveAttribute('placeholder', '10');
  await focarESair(page, baseEmPlacas(page));
  await minimizar(page).click();
  await minimizada(page).click();
  await page.reload();
  await expect(minimizada(page)).toHaveAccessibleName(/13 placas/);
  await page.goto(LISTA_DO_DIA);
  await page.goto(exercicio('ex-leg'));
  await minimizada(page).click();
  await expect(placas(page, 3)).toHaveAttribute('placeholder', '10');

  // Registrar a WS em placas grava a série (placas × peso), não a base.
  await placas(page, 2).fill('13');
  await reps(page, 2).fill('7');
  await marcar(page, 2).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-ws')).toMatchObject({ carga: 65, placas: 13, pesoDaPlacaKg: 5 });
  await page.goto(LISTA_DO_DIA);
  // Meia hora depois do começo (o relógio está parado): a duração não pode ser 0.
  await page.clock.setFixedTime(new Date('2026-10-19T12:30:00-03:00'));
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();
  const pergunta = page.getByRole('alertdialog', { name: 'Séries sem marcar' });
  const concluiu = () => api.pedidos.some((p) => p.metodo === 'POST' && p.caminho === '/aluno/sessoes-concluidas');
  await expect.poll(async () => concluiu() || (await pergunta.count()) > 0).toBe(true);
  if (await pergunta.count()) await pergunta.getByRole('button', { name: 'Salvar sem elas' }).click();
  await expect.poll(concluiu).toBe(true);

  expect(await gravacoesDaBase(page)).toBe(0);
  expect(await baseNoAparelho(page)).toBeNull();
  expect(api.errosDaPagina).toEqual([]);
});

test('(c) base gravada em 62,5 kg: 13 placas de verdade; abrir, focar, minimizar, recarregar, sair e salvar mantêm 62,5 kg', async ({ page }) => {
  await espiarBase(page);
  await baseGravada(page, 62.5);
  const api = await abrir(page, {
    eu: { retornoHabilitado: true },
    estado: { placas: [escolha(LEG, true)], dias: historico(60, { placas: 12, peso: 5 }) },
    rotas: () => ({ 'POST /aluno/sessoes-concluidas': aceitar }),
  });
  await page.goto(exercicio('ex-leg'));
  await expect(minimizada(page)).toHaveAccessibleName('Carga de trabalho de hoje, 13 placas, alterado hoje, expandir para alterar');
  await minimizada(page).click();
  await expect(baseEmPlacas(page)).toHaveValue('13');
  await expect(ultimoRegistro(page)).toHaveText('Último registro: 12 placas × 7 em 12/10');
  await expect(placas(page, 3)).toHaveAttribute('placeholder', '10');
  await focarESair(page, baseEmPlacas(page));
  await minimizar(page).click();
  await minimizada(page).click();
  await page.reload();
  await minimizada(page).click();
  await expect(baseEmPlacas(page)).toHaveValue('13');
  await page.goto(LISTA_DO_DIA);
  await page.goto(exercicio('ex-leg'));
  await minimizada(page).click();
  await expect(baseEmPlacas(page)).toHaveValue('13');
  await expect(placas(page, 3)).toHaveAttribute('placeholder', '10');
  // Salvar o treino (com uma série em placas, que é outro registro) também não mexe na base.
  await placas(page, 2).fill('13');
  await reps(page, 2).fill('7');
  await marcar(page, 2).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-ws')).toMatchObject({ carga: 65, placas: 13, pesoDaPlacaKg: 5 });
  await page.goto(LISTA_DO_DIA);
  await page.clock.setFixedTime(new Date('2026-10-19T12:30:00-03:00'));
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();
  const pergunta = page.getByRole('alertdialog', { name: 'Séries sem marcar' });
  const concluiu = () => api.pedidos.some((p) => p.metodo === 'POST' && p.caminho === '/aluno/sessoes-concluidas');
  await expect.poll(async () => concluiu() || (await pergunta.count()) > 0).toBe(true);
  if (await pergunta.count()) await pergunta.getByRole('button', { name: 'Salvar sem elas' }).click();
  await expect.poll(concluiu).toBe(true);
  expect(await gravacoesDaBase(page)).toBe(1); // só a do `baseGravada`, antes de o app abrir
  expect(await baseNoAparelho(page)).toBe(62.5);
  expect(api.errosDaPagina).toEqual([]);
});

test('(c) − e + andam 1 placa a partir das mostradas (13 → 12 = 60 kg; 13 → 14 = 70 kg); digitar 13 grava 65 kg e 12, 60 kg', async ({ page }) => {
  await baseGravada(page, 62.5);
  const api = await abrir(page, { estado: { placas: [escolha(LEG, true)], dias: historico(60, { placas: 12, peso: 5 }) } });
  await page.goto(exercicio('ex-leg'));
  await minimizada(page).click();
  await page.getByRole('button', { name: 'Diminuir 1 placa em carga de trabalho', exact: true }).click();
  await expect(baseEmPlacas(page)).toHaveValue('12');
  await expect.poll(() => baseNoAparelho(page)).toBe(60);

  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [CHAVE_DAS_CARGAS, JSON.stringify({ [CHAVE_DA_BASE]: 62.5 })] as const);
  await page.reload();
  await minimizada(page).click();
  await expect(baseEmPlacas(page)).toHaveValue('13');
  await page.getByRole('button', { name: 'Aumentar 1 placa em carga de trabalho', exact: true }).click();
  await expect(baseEmPlacas(page)).toHaveValue('14');
  await expect.poll(() => baseNoAparelho(page)).toBe(70);

  await baseEmPlacas(page).fill('13');
  await expect.poll(() => baseNoAparelho(page)).toBe(65);
  await baseEmPlacas(page).fill('12');
  await expect.poll(() => baseNoAparelho(page)).toBe(60);
  // As séries em % saem da base em placas: aquecimento 50% de 60 kg = 30 kg = 6 placas.
  await expect(placas(page, 1)).toHaveAttribute('placeholder', '6');
  await minimizar(page).click();
  await expect(minimizada(page)).toHaveAccessibleName('Carga de trabalho de hoje, 12 placas, igual a 12 de outubro, expandir para alterar');
  // Fora da faixa fica só na caixa, com o erro, e a base não muda.
  await minimizada(page).click();
  await baseEmPlacas(page).fill('51');
  await expect(page.getByText('Use de 1 a 50 placas.', { exact: true })).toBeVisible();
  expect(await baseNoAparelho(page)).toBe(60);
  expect(api.errosDaPagina).toEqual([]);
});

// ---- (d) Máquina em kg: o bloco em kg, como antes ----

test('(d) máquina em kg: o bloco em kg, − e + de 2,5 kg', async ({ page }) => {
  const api = await abrir(page, { estado: { placas: [escolha(LEG, false)], dias: historico(62.5) } });
  await page.goto(exercicio('ex-leg'));
  await expect(minimizada(page)).toHaveAccessibleName('Carga de trabalho de hoje, 62,5 quilos, igual a 12 de outubro, expandir para alterar');
  await minimizada(page).click();
  await expect(baseEmKg(page)).toHaveAttribute('placeholder', '62,5');
  await page.getByRole('button', { name: 'Aumentar 2,5 kg em carga de trabalho', exact: true }).click();
  await expect.poll(() => baseNoAparelho(page)).toBe(65);
  await expect(carga(page, 3)).toHaveAttribute('placeholder', '52,5');
  expect(api.errosDaPagina).toEqual([]);
});
