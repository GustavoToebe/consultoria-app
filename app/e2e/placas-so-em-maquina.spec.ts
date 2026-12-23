import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { AVISO_PRIMEIRA_VEZ_EM_PLACAS } from '../src/dominio/cargaEmPlacas';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO, json, type PedidoFalso } from './api-falsa';
import {
  diaComExercicio, ELEVACAO, LEG, LISTA_DO_DIA, prepararAluno, semRolagemHorizontal, serieFeita, SUPINO, SUPINO_HALTERES, ultimoDaSerie, type OpcoesDoAluno,
} from './placasDoAluno';
import { caixaParada } from './layoutEstavel';

/**
 * Placas só em máquina (D20) e "Carga de trabalho de hoje" em placas (D21), `docs/planos/placas-no-aluno.md`: o seletor
 * kg | Placas só aparece no exercício de máquina (`modalidade = MAQUINA`); barra, halter e peso do corpo ficam em kg mesmo
 * com `em_placas` guardado. Na máquina em placas, o bloco da carga de trabalho mostra e recebe placas, mas a base continua em
 * kg e só muda quando o aluno digita ou toca − / +: 62,5 kg aparecem como 13 placas e continuam 62,5 kg ao abrir, focar,
 * minimizar, recarregar e sair. Na lista do dia (D22) o cartão da máquina em placas diz a carga de trabalho em placas (só
 * leitura da base). API simulada, só dados fictícios; relógio em 19/10/2026; arredondamento de 2,5 kg.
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

/** Guarda as bases do dia no aparelho, por uid do exercício (só na primeira carga da página: recarregar não as repõe). */
async function basesGravadas(page: Page, bases: Record<string, number>) {
  const valor = Object.fromEntries(Object.entries(bases).map(([uid, kg]) => [`${uid}|${DATA}`, kg]));
  await page.addInitScript(([k, v]) => {
    if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
  }, [CHAVE_DAS_CARGAS, JSON.stringify(valor)] as const);
}
const baseGravada = (page: Page, kg: number) => basesGravadas(page, { 'ex-leg': kg });

/**
 * O rodapé de carga dos cartões do exercício na lista do dia ("Carga de trabalho (WS) hoje: …" ou "Última carga: …"). Na
 * web larga o primeiro exercício por fazer aparece também na 3ª coluna, com o mesmo cartão: vêm todos.
 */
const cargaNosCartoes = (page: Page, nome: string) => page.getByRole('link', { name: new RegExp(`^Abrir ${nome}, `) })
  .getByText(/^(Carga de trabalho \(WS\) hoje|Última carga): /)
  .allTextContents()
  .then((t) => t.map((s) => s.replace(/\s+/g, ' ')));
async function conferirCartao(page: Page, nome: string, esperado: string, quantos = 1) {
  await expect.poll(() => cargaNosCartoes(page, nome), { message: `cartão de ${nome}` }).toEqual(Array<string>(quantos).fill(esperado));
}
/** O valor do rodapé do cartão ("12 placas") numa linha só e dentro do cartão, sem corte. */
async function conferirValorDoCartao(page: Page, nome: string, valor: string) {
  const medir = () => page.getByRole('link', { name: new RegExp(`^Abrir ${nome}, `) }).evaluateAll((cartoes, alvo) => cartoes.map((c) => {
    const normal = (n: Element) => n.textContent?.replace(/\s+/g, ' ');
    const folha = [...c.querySelectorAll<HTMLElement>('*')].filter((n) => normal(n) === alvo).at(-1);
    const rc = c.getBoundingClientRect();
    const rf = folha?.getBoundingClientRect();
    return {
      achou: !!folha,
      linhas: folha ? folha.getClientRects().length : 0,
      dentro: !!rf && rf.right <= rc.right + 0.5 && rf.left >= rc.left - 0.5,
      semCorte: !!folha && folha.scrollWidth <= folha.clientWidth + 1,
    };
  }), valor);
  const certo = { achou: true, linhas: 1, dentro: true, semCorte: true };
  // Espera o cartão assentar (a entrada da lista ainda pode estar sem caixa no primeiro quadro).
  await expect.poll(async () => { const m = await medir(); return m.length > 0 && m.every((x) => JSON.stringify(x) === JSON.stringify(certo)); },
    { message: `cartão de ${nome} "${valor}"` }).toBe(true);
  console.log(`[medida] cartão de ${nome} "${valor}" (${page.viewportSize()?.width} px): ${JSON.stringify(await medir())}`);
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
  const unidade = [...colado.children].find((c) => c !== medida && c !== el) as HTMLElement;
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
      // Supino e halteres com base do dia e "em placas" guardado: o cartão deles fica em kg (D20/D22).
      await basesGravadas(page, { 'ex-sup': 40, 'ex-hal': 20 });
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

      // A lista do dia (D22): a base digitada (12 placas = 60 kg) aparece em placas no cartão da máquina (a 3ª coluna só abre
      // a partir de 1920 px: caso à parte). Peso livre e halter, em kg.
      await page.goto(LISTA_DO_DIA);
      await conferirCartao(page, 'Leg press', 'Carga de trabalho (WS) hoje: 12 placas');
      await conferirCartao(page, 'Supino reto', 'Carga de trabalho (WS) hoje: 40 kg');
      await conferirCartao(page, 'Supino com halteres', 'Carga de trabalho (WS) hoje: 20 kg');
      await conferirValorDoCartao(page, 'Leg press', '12 placas');
      await semRolagemHorizontal(page);
      await capturar(page, `lista-maquina-placas-${sufixo}`);

      await page.goto(exercicio('ex-leg'));
      await expect(minimizada(page)).toHaveAccessibleName(/^Carga de trabalho de hoje, 12 placas, /);
      await modo(page).getByRole('radio', { name: 'kg' }).click();
      await expect(minimizada(page)).toHaveAccessibleName(/^Carga de trabalho de hoje, 60 quilos, /);
      await minimizada(page).click();
      await expect(baseEmKg(page)).toBeVisible();
      // A série 1 é o aquecimento em % (só guia, sem campo desde 16/12): o campo de carga é o da WS, a série 2.
      await abrirSerie(page, 2);
      await expect(carga(page, 2)).toBeVisible();
      await semRolagemHorizontal(page);
      await capturar(page, `maquina-kg-seletor-${sufixo}`);

      await page.goto(exercicio('ex-sup'));
      await expect(page.getByRole('heading', { level: 1, name: 'Supino reto' })).toBeVisible();
      await expect(carga(page, 1)).toBeVisible();
      await expect(modo(page, 'Supino reto')).toHaveCount(0);
      await semRolagemHorizontal(page);
      await capturar(page, `peso-livre-sem-seletor-${sufixo}`);

      // O Leg press voltou a kg: o cartão volta a dizer a base em kg.
      await page.goto(LISTA_DO_DIA);
      await conferirCartao(page, 'Leg press', 'Carga de trabalho (WS) hoje: 60 kg');
      await conferirCartao(page, 'Supino reto', 'Carga de trabalho (WS) hoje: 40 kg');
      await semRolagemHorizontal(page);
      await capturar(page, `lista-maquina-kg-${sufixo}`);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

// ---- Hotfix de 18/12 (parte 2): cartão minimizado com "Alterar", peso da placa no cartão e rodapé sem cobrir a última série ----

for (const largura of [360, 390, 430]) {
  test(`(${largura} px) cartão em placas: botão "Alterar", aviso do peso dentro do cartão e rodapé sem cobrir a última série`, async ({ page }) => {
    const api = await abrir(page, { largura, eu: { retornoHabilitado: true }, estado: { placas: [escolha(LEG, true, null)], dias: historico(60, { placas: 12, peso: 5 }) } });
    await page.goto(exercicio('ex-leg'));
    await expect(minimizada(page)).toBeVisible();
    // O botão visível "Alterar" na linha minimizada; o aviso do peso nunca informado dentro do cartão (linha neutra + botão).
    await expect(page.getByText('Alterar', { exact: true })).toBeVisible();
    await expect(page.getByText('placa sem peso informado: conta como 5 kg', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Informar o peso da placa de Leg press', exact: true })).toBeVisible();
    await expect(page.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true })).toHaveCount(0);
    await semRolagemHorizontal(page);
    // Tocar na linha abre o stepper direto.
    await minimizada(page).click();
    await expect(baseEmPlacas(page)).toBeVisible();
    await semRolagemHorizontal(page);
    // O rodapé "Próximo" (≥ 44 de altura) não cobre a última série.
    const ultima = page.getByTestId('serie-leg-bo');
    await ultima.scrollIntoViewIfNeeded();
    const proximo = page.getByRole('button', { name: /^Próximo: Supino reto/ });
    await expect(proximo).toBeVisible();
    const [a, b] = [await caixaParada(ultima), await caixaParada(proximo)];
    expect(b!.height).toBeGreaterThanOrEqual(44);
    expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y + 1);
    // No último exercício o rodapé vira "Concluir treino".
    await page.goto(exercicio('ex-cor'));
    const concluir = page.getByRole('button', { name: 'Concluir treino', exact: true });
    await expect(concluir).toBeVisible();
    const fim = page.getByTestId('serie-cor-2');
    await fim.scrollIntoViewIfNeeded();
    const [c, d] = [await caixaParada(fim), await caixaParada(concluir)];
    expect(d!.height).toBeGreaterThanOrEqual(44);
    expect(c!.y + c!.height).toBeLessThanOrEqual(d!.y + 1);
    await semRolagemHorizontal(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}

// ---- (a) Máquina: o seletor aparece, em kg e em placas, com e sem peso informado ----

test('(a) máquina sem peso informado: seletor em kg, o bloco e as séries em kg; Placas mostra o aviso e passa tudo a placas', async ({ page }) => {
  const api = await abrir(page, { estado: { placas: [escolha(LEG, false, null)], dias: historico(60) } });
  await page.goto(exercicio('ex-leg'));
  await expect(modo(page).getByRole('radio', { name: 'kg' })).toBeChecked();
  // Sanfona (15/12): a WS fica fechada com o aquecimento pendente; aberta, continua aberta ao trocar o modo.
  await abrirSerie(page, 2);
  await expect(carga(page, 2)).toBeVisible();
  await expect(minimizada(page)).toHaveAccessibleName('Carga de trabalho de hoje, 60 quilos, igual a 12 de outubro, expandir para alterar');
  await minimizada(page).click();
  await expect(baseEmKg(page)).toHaveAttribute('placeholder', '60');

  await modo(page).getByRole('radio', { name: 'Placas' }).click();
  // Hotfix de 18/12: o aviso do peso nunca informado mora no cartão da carga de trabalho (linha neutra + botão), não na lista de séries.
  await expect(page.getByText('placa sem peso informado: conta como 5 kg', { exact: true })).toBeVisible();
  await expect(page.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Informar o peso da placa de Leg press', exact: true })).toBeVisible();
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

  // Uma série marcada e outra só preenchida: o "Salvar treino" marca a preenchida em kg. A 2 abre antes (sanfona); marcada,
  // a aberta volta a ser a 1.
  await abrirSerie(page, 2);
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
  // As séries em % saem dos 62,5 kg: back off de 80% = 50 kg = 10 placas (abre o back off, fechado na sanfona).
  await abrirSerie(page, 3);
  await expect(placas(page, 3)).toHaveAttribute('placeholder', '10');
  await focarESair(page, baseEmPlacas(page));
  await minimizar(page).click();
  await minimizada(page).click();
  await page.reload();
  await expect(minimizada(page)).toHaveAccessibleName(/13 placas/);
  await page.goto(LISTA_DO_DIA);
  await page.goto(exercicio('ex-leg'));
  await minimizada(page).click();
  await abrirSerie(page, 3);
  await expect(placas(page, 3)).toHaveAttribute('placeholder', '10');

  // Registrar a WS em placas grava a série (placas × peso), não a base.
  await abrirSerie(page, 2);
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
  await abrirSerie(page, 3);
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
  await abrirSerie(page, 3);
  await expect(placas(page, 3)).toHaveAttribute('placeholder', '10');
  // Salvar o treino (com uma série em placas, que é outro registro) também não mexe na base.
  await abrirSerie(page, 2);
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
  // (a guia é só leitura, mas em placas o número é tocável: o texto da linha diz as 6 placas)
  await expect(page.getByTestId('serie-leg-aq')).toContainText(/6\s*placas/);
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
  await abrirSerie(page, 3);
  await expect(carga(page, 3)).toHaveAttribute('placeholder', '52,5');
  expect(api.errosDaPagina).toEqual([]);
});

// ---- (e) Lista do dia (D22): a carga de trabalho do cartão em placas na máquina em placas, só leitura da base ----

test('(e) lista do dia: base de 60 kg na máquina em placas = 12 placas (não 60 kg); peso livre e halter "em placas" em kg', async ({ page }) => {
  await basesGravadas(page, { 'ex-leg': 60, 'ex-sup': 40, 'ex-hal': 20 });
  const api = await abrir(page, { estado: { placas: tudoEmPlacas(), dias: historico(60) } });
  await page.goto(LISTA_DO_DIA);
  await conferirCartao(page, 'Leg press', 'Carga de trabalho (WS) hoje: 12 placas');
  await conferirCartao(page, 'Supino reto', 'Carga de trabalho (WS) hoje: 40 kg');
  await conferirCartao(page, 'Supino com halteres', 'Carga de trabalho (WS) hoje: 20 kg');
  await expect(page.getByText(/^Carga de trabalho \(WS\) hoje: 60 kg$/)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('(e) lista do dia: base de 62,5 kg = 13 placas; abrir e recarregar a lista não gravam nada e a base segue 62,5 kg', async ({ page }) => {
  await espiarBase(page);
  await baseGravada(page, 62.5);
  const api = await abrir(page, { estado: { placas: [escolha(LEG, true)], dias: historico(60, { placas: 12, peso: 5 }) } });
  await page.goto(LISTA_DO_DIA);
  await conferirCartao(page, 'Leg press', 'Carga de trabalho (WS) hoje: 13 placas');
  await page.reload();
  await conferirCartao(page, 'Leg press', 'Carga de trabalho (WS) hoje: 13 placas');
  expect(await gravacoesDaBase(page)).toBe(1); // só a do `baseGravada`, antes de o app abrir
  expect(await baseNoAparelho(page)).toBe(62.5);
  expect(api.errosDaPagina).toEqual([]);
});

test('(e) lista do dia: máquina em kg mostra a base em kg (60 kg)', async ({ page }) => {
  await baseGravada(page, 60);
  const api = await abrir(page, { estado: { placas: [escolha(LEG, false)], dias: historico(60, { placas: 12, peso: 5 }) } });
  await page.goto(LISTA_DO_DIA);
  await conferirCartao(page, 'Leg press', 'Carga de trabalho (WS) hoje: 60 kg');
  await expect(page.getByText(/placas?$/)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('(e) 1920 px: o cartão da 3ª coluna segue a regra (lista: Primeiro exercício em placas; exercício: o próximo, peso livre, em kg)', async ({ page }) => {
  await basesGravadas(page, { 'ex-leg': 60, 'ex-sup': 40 });
  const api = await abrir(page, { largura: 1920, estado: { placas: tudoEmPlacas(), dias: historico(60) } });
  await page.goto(LISTA_DO_DIA);
  const coluna = page.getByRole('complementary', { name: 'Próximo exercício e histórico' });
  await expect(coluna).toBeVisible();
  // O Leg press aparece na lista e no "Primeiro exercício" da 3ª coluna, os dois em placas.
  await conferirCartao(page, 'Leg press', 'Carga de trabalho (WS) hoje: 12 placas', 2);
  await expect(coluna.getByText(/^Carga de trabalho \(WS\) hoje: 12 placas$/)).toBeVisible();
  await capturar(page, 'lista-terceira-coluna-1920-claro');
  await page.goto(exercicio('ex-leg'));
  await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
  await conferirCartao(page, 'Supino reto', 'Carga de trabalho (WS) hoje: 40 kg');
  expect(api.errosDaPagina).toEqual([]);
});

test('(e) aba Treino no computador (1366 px): a lista da divisão escolhida segue a regra (12 placas; peso livre em kg)', async ({ page }) => {
  await basesGravadas(page, { 'ex-leg': 60, 'ex-sup': 40 });
  const api = await abrir(page, { largura: 1366, estado: { placas: tudoEmPlacas(), dias: historico(60) } });
  await page.goto('/aluno/treino?divisao=sa');
  await conferirCartao(page, 'Leg press', 'Carga de trabalho (WS) hoje: 12 placas');
  await conferirCartao(page, 'Supino reto', 'Carga de trabalho (WS) hoje: 40 kg');
  await capturar(page, 'aba-treino-maquina-placas-1366-claro');
  expect(api.errosDaPagina).toEqual([]);
});

for (const emPlacasNoRegistro of [true, false]) {
  const ultima = emPlacasNoRegistro ? '12 placas' : '60 kg';
  test(`(e) lista do dia sem base: "Última carga: ${ultima}" como antes (o registro dito como foi feito)`, async ({ page }) => {
    const api = await abrir(page, { estado: { placas: tudoEmPlacas(), dias: historico(60, emPlacasNoRegistro ? { placas: 12, peso: 5 } : undefined) } });
    await page.goto(LISTA_DO_DIA);
    await conferirCartao(page, 'Leg press', `Última carga: ${ultima}`);
    await conferirCartao(page, 'Supino reto', 'Última carga: 40 kg');
    expect(api.errosDaPagina).toEqual([]);
  });
}
