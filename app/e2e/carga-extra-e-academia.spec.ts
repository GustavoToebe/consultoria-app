import { expect, test, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO } from './api-falsa';
import { capturar, LEG, prepararAluno, semRolagemHorizontal, SUPINO, ultimoDaSerie } from './placasDoAluno';

/**
 * Telas da segunda leva de 21/12 (`docs/planos/registro-e-acompanhamento-21-12.md` P1 e `academia-e-cargas-possiveis-21-12.md`
 * P5): carga extra pela "Montagem" da série (base e adicional com kg/lb próprios, soma no lugar do campo, repetir e tirar), a
 * academia do aparelho (vizinhas e a dica da carga fixa, linha Equipamento) e Conta › Minha academia. Só dados fictícios;
 * relógio em 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SUPINO_DO_DIA = '/aluno/sessao/sa/ex-sup?data=2026-10-19';
const LEG_DO_DIA = '/aluno/sessao/sa/ex-leg?data=2026-10-19';
const ws = (uid: string, carga: Serie['carga']): Serie => ({ uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, carga, esforco: null, descansoSegundos: null });
const TRABALHO = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null } as const;

/** Supino com barra (equipamento da biblioteca), três WS iguais; ou uma série de carga fixa de 53,9 kg (77 × 70 %). */
function plano(series: Serie[]): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-sup', exercicioId: SUPINO, nome: 'Supino reto', modalidade: 'LIVRE', equipamento: 'Barra', alternativas: [], series };
  return [s];
}

/** Leg press (máquina): a carga extra só aparece em exercício de máquina (decisão de 21/12). */
function planoDaMaquina(series: Serie[]): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', equipamento: 'Máquina', alternativas: [], series };
  return [s];
}

const ACADEMIA = { anilhasKg: [20, 10, 5, 2.5], pilha: { passoKg: null, maximoKg: null, auxiliaresKg: [] }, halteresKg: [] };
const comPreferencias = (page: Page, prefs: Record<string, unknown>) =>
  page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p)), [ALUNO.id, prefs] as const);
const preferenciasSalvas = (page: Page) => page.evaluate((id) => JSON.parse(localStorage.getItem(`treinos:${id}:preferencias`) ?? '{}'), ALUNO.id);

const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const parte = (page: Page, n: number, qual: 'Base' | 'Adicional', unidade: 'quilos' | 'libras') =>
  page.getByRole('textbox', { name: `${qual} da série ${n}, em ${unidade}`, exact: true });
const montagem = (page: Page, n: number, texto = 'Montagem') => page.getByRole('button', { name: `${texto} da série ${n}`, exact: true });
const folha = (page: Page) => page.getByRole('dialog', { name: 'Montagem' });
const usar = (page: Page, n: number) => folha(page).getByRole('button', { name: `Usar na série ${n}`, exact: true });

for (const largura of [390, 1280]) {
  test(`carga extra: base + adicional, soma, kg/lb independentes, repetir e remover (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, { largura, sessoes: planoDaMaquina([ws('w1', TRABALHO), ws('w2', TRABALHO), ws('w3', TRABALHO)]) });
    await page.goto(LEG_DO_DIA);
    await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
    // Sem academia: nenhuma linha de equipamento nem de cargas possíveis (nada muda para quem não cadastrou).
    await expect(page.getByRole('button', { name: /^Equipamento:/ })).toHaveCount(0);

    // Série 1: 100 kg + 1,25 kg = 101,25 kg.
    await carga(page, 1).fill('100');
    await montagem(page, 1).click();
    await expect(parte(page, 1, 'Base', 'quilos')).toHaveValue('100');
    // Sem a base não grava: a folha fica aberta e diz o que falta. O aparelho é opcional.
    await parte(page, 1, 'Adicional', 'quilos').fill('1,25');
    await parte(page, 1, 'Base', 'quilos').fill('');
    await usar(page, 1).click();
    await expect(folha(page).getByText('Digite a base para somar o adicional.')).toBeVisible();
    await expect(folha(page).getByText('Soma: —')).toBeInViewport();
    await parte(page, 1, 'Base', 'quilos').fill('100');
    await expect(folha(page).getByText('Soma: 101,25 kg')).toBeInViewport();
    await capturar(page, `montagem-pino-${largura}`);
    await usar(page, 1).click();
    await expect(page.getByText('Montagem: 100 kg + 1,25 kg')).toBeVisible();
    await expect(page.getByLabel(/Carga da série 1, soma da base com o adicional: 101,25 kg/)).toBeVisible();
    await capturar(page, `carga-extra-aberta-${largura}`);
    await reps(page, 1).fill('8');
    await marcar(page, 1).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({
      carga: 101.25, repeticoes: 8, concluida: true, cargaExtra: { base: { valor: 100, unidade: 'kg' }, adicional: { valor: 1.25, unidade: 'kg' } },
    });
    await expect(page.getByLabel('Série 1 feita: 100 kg + 1,25 kg × 8')).toBeVisible();

    // Série 2: o "Repetir" leva a montagem junto.
    await abrirSerie(page, 2);
    await page.getByRole('button', { name: /^Repetir 100 kg \+ 1,25 kg × 8 da série 1/ }).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w2')).toMatchObject({ carga: 101.25, cargaExtra: { adicional: { valor: 1.25, unidade: 'kg' } } });

    // Série 3: base em libra e adicional em kg (230 lb + 2,5 kg = 106,83 kg); depois remover volta à base.
    await abrirSerie(page, 3);
    await expect(page.getByText('Da última vez: 100 kg + 1,25 kg')).toBeVisible();
    await montagem(page, 3, 'Alterar montagem').click();
    await page.getByRole('radiogroup', { name: 'Unidade da base da série 3' }).getByRole('radio', { name: 'lb' }).click();
    await parte(page, 3, 'Base', 'libras').fill('230');
    await parte(page, 3, 'Adicional', 'quilos').fill('2,5');
    await usar(page, 3).click();
    await expect(page.getByLabel(/Carga da série 3, soma da base com o adicional: 106,83 kg/)).toBeVisible();
    await montagem(page, 3, 'Tirar montagem').click();
    await expect(carga(page, 3)).toHaveValue('104,33');
    // Com a carga digitada a sugestão some (não passa por cima dela) e a entrada volta a ser uma só.
    await expect(montagem(page, 3)).toBeVisible();
    await semRolagemHorizontal(page);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`academia: carga fixa de 53,9 kg fica e ganha a mais próxima; toque nas vizinhas só preenche (${largura})`, async ({ page }) => {
    // Em 1280 no tema escuro, para a captura conferir o contraste das peças novas nos dois temas.
    await comPreferencias(page, { academia: ACADEMIA, ...(largura === 1280 ? { tema: 'ESCURO' } : {}) });
    const api = await prepararAluno(page, { largura, sessoes: plano([ws('f1', { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 53.9 })]) });
    await page.goto(SUPINO_DO_DIA);
    await expect(page.getByRole('button', { name: 'Equipamento: Barra com anilhas. Escolher.' })).toBeVisible();
    // Barra não é máquina: a folha não oferece carga extra (decisão de 21/12).
    await montagem(page, 1).click();
    await expect(folha(page).getByText('A carga você digita na série, como sempre.')).toBeVisible();
    await expect(parte(page, 1, 'Adicional', 'quilos')).toHaveCount(0);
    await folha(page).getByRole('button', { name: 'Cancelar' }).click();
    // A carga do treinador não muda: continua 53,9 no campo; a dica traz a mais próxima (55) e a vizinha de baixo (50).
    await expect(carga(page, 1)).toHaveAttribute('placeholder', '53,9');
    await expect(page.getByText('Mais próxima que dá para montar: 55 kg')).toBeVisible();
    await capturar(page, `academia-dica-${largura}`);
    await page.getByRole('button', { name: 'Usar 55 kg na série 1' }).click();
    await expect(carga(page, 1)).toHaveValue('55');
    expect(api.pedidos.filter((p) => p.caminho === '/aluno/execucoes/lote')).toEqual([]);

    // Trocar o equipamento para halteres sem halteres cadastrados: diz o que falta e leva à Minha academia.
    await page.getByRole('button', { name: 'Equipamento: Barra com anilhas. Escolher.' }).click();
    await page.getByRole('radio', { name: /^Halteres/ }).click();
    await expect(page.getByText('Informe os halteres da academia.')).toBeVisible();
    await expect.poll(async () => (await preferenciasSalvas(page)).tipoDeEquipamentoPorExercicio).toEqual({ [SUPINO]: 'HALTER' });

    await expect(page.getByText('Mais próxima que dá para montar: 55 kg')).toHaveCount(0);
    await page.getByRole('button', { name: 'Abrir Minha academia na Conta' }).click();
    await expect(page.getByRole('heading', { name: 'Minha academia' })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`anilhas que somam o adicional: pôr, tirar, gravar e repetir (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, { largura, ...(largura === 1280 && { tema: 'ESCURO' as const }), sessoes: planoDaMaquina([ws('w1', TRABALHO), ws('w2', TRABALHO)]) });
    await page.goto(LEG_DO_DIA);
    await carga(page, 1).fill('100');
    await montagem(page, 1).click();
    await page.getByRole('radio', { name: 'Somar anilhas' }).click();
    const por = (kg: string) => page.getByRole('button', { name: `Adicionar anilha de ${kg} kg do adicional da série 1`, exact: true });
    await por('1,25').click();
    await por('1,25').click();
    await por('5').click();
    await expect(folha(page).getByText('Soma: 107,5 kg')).toBeInViewport();
    await page.getByRole('button', { name: 'Tirar uma anilha de 5 kg do adicional da série 1' }).click();
    await expect(page.getByText('Adicional: 2,5 kg')).toBeVisible();
    await capturar(page, `carga-extra-anilhas-${largura}`);
    await semRolagemHorizontal(page);
    await usar(page, 1).click();
    await expect(page.getByLabel(/Carga da série 1, soma da base com o adicional: 102,5 kg/)).toBeVisible();
    await reps(page, 1).fill('8');
    await marcar(page, 1).click();
    const gravado = { carga: 102.5, cargaExtra: { base: { valor: 100, unidade: 'kg' }, adicional: { valor: 2.5, unidade: 'kg' }, anilhas: [{ kg: 1.25, quantidade: 2 }] } };
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ ...gravado, concluida: true });
    await abrirSerie(page, 2);
    await page.getByRole('button', { name: /^Repetir 100 kg \+ 2,5 kg × 8 da série 1/ }).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w2')).toMatchObject(gravado);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`carga extra em placas: a base são as placas e a soma acompanha (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, {
      largura, sessoes: planoDaMaquina([ws('w1', TRABALHO), ws('w2', TRABALHO)]),
      estado: { placas: [{ exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-18T10:00:00Z' }] },
    });
    await page.goto(LEG_DO_DIA);
    const placas = page.getByRole('textbox', { name: 'Placas da série 1', exact: true });
    await placas.fill('6');
    await montagem(page, 1).click();
    const base = folha(page).getByRole('textbox', { name: 'Placas da série 1', exact: true });
    await expect(base).toHaveValue('6');
    await parte(page, 1, 'Adicional', 'quilos').fill('2,5');
    await expect(folha(page).getByText('Soma: 32,5 kg')).toBeInViewport();
    // Trocar as placas (apagando antes) mantém o adicional.
    await base.fill('');
    await expect(folha(page).getByText('Digite as placas para somar o adicional.')).toBeVisible();
    await base.fill('8');
    await expect(folha(page).getByText('Soma: 42,5 kg')).toBeInViewport();
    await capturar(page, `carga-extra-placas-${largura}`);
    await usar(page, 1).click();
    await expect(page.getByText('Montagem: 8 placas + 2,5 kg')).toBeVisible();
    await capturar(page, `carga-extra-placas-na-serie-${largura}`);
    await reps(page, 1).fill('8');
    await marcar(page, 1).click();
    const gravado = { carga: 42.5, placas: 8, pesoDaPlacaKg: 5, cargaExtra: { base: { valor: 40, unidade: 'kg' }, adicional: { valor: 2.5, unidade: 'kg' } } };
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ ...gravado, concluida: true });
    await expect(page.getByLabel('Série 1 feita: 8 placas + 2,5 kg × 8')).toBeVisible();
    await abrirSerie(page, 2);
    await page.getByRole('button', { name: /^Repetir 8 placas \+ 2,5 kg × 8 da série 1/ }).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w2')).toMatchObject(gravado);
    // Editar a feita: mudar as placas recalcula a base e a soma.
    await page.getByRole('button', { name: 'Editar série 1' }).click();
    await montagem(page, 1, 'Alterar montagem').click();
    await base.fill('9');
    await usar(page, 1).click();
    await page.getByRole('button', { name: 'Salvar série 1' }).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 47.5, placas: 9, cargaExtra: { base: { valor: 45, unidade: 'kg' } }, concluida: true });
    await semRolagemHorizontal(page);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`montagem: aparelho e carga extra na mesma folha, repetidos num toque (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, { largura, ...(largura === 1280 && { tema: 'ESCURO' as const }), sessoes: planoDaMaquina([ws('w1', TRABALHO), ws('w2', TRABALHO), ws('w3', TRABALHO)]) });
    await page.goto(LEG_DO_DIA);
    await montagem(page, 1).click();
    await folha(page).getByRole('textbox', { name: 'Apelido do aparelho', exact: true }).fill('Leg A');
    await parte(page, 1, 'Base', 'quilos').fill('100');
    await parte(page, 1, 'Adicional', 'quilos').fill('2,5');
    await usar(page, 1).click();
    await expect(page.getByText('Montagem: Leg A · 100 kg + 2,5 kg')).toBeVisible();
    await capturar(page, `montagem-na-serie-${largura}`);
    await reps(page, 1).fill('8');
    await marcar(page, 1).click();
    await abrirSerie(page, 2);
    await page.getByRole('button', { name: 'Usar Leg A · 100 kg + 2,5 kg na série 2' }).click();
    await reps(page, 2).fill('8');
    await marcar(page, 2).click();
    for (const uid of ['w1', 'w2']) {
      await expect.poll(() => ultimoDaSerie(api.pedidos, uid)).toMatchObject({ carga: 102.5, concluida: true, montagem: { apelido: 'Leg A' }, cargaExtra: { adicional: { valor: 2.5 } } });
    }
    // Série 3: só o aparelho; a sugestão que aparece na base não vira carga digitada.
    await abrirSerie(page, 3);
    await montagem(page, 3, 'Alterar montagem').click();
    await usar(page, 3).click();
    await expect(page.getByText('Montagem: Leg A', { exact: true })).toBeVisible();
    await expect(carga(page, 3)).toHaveValue('');
    await semRolagemHorizontal(page);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`carga extra por etapa: cada bloco com a sua, o seguinte repete e a série não leva (${largura})`, async ({ page }) => {
    const cluster: Serie = { ...ws('cl', TRABALHO), repsMin: 6, repsMax: 6, tecnica: { tipo: 'CLUSTER', pausaSegundos: 15, blocos: [3, 3] } };
    const api = await prepararAluno(page, { largura, sessoes: planoDaMaquina([cluster]) });
    await page.goto(LEG_DO_DIA);
    await expect(page.getByTestId('serie-cl')).toBeVisible();
    await page.getByRole('button', { name: 'Adicionar carga extra no bloco 1 da série 1' }).click();
    await page.getByRole('textbox', { name: 'Base do bloco 1 da série 1, em quilos' }).fill('100');
    await page.getByRole('textbox', { name: 'Adicional do bloco 1 da série 1, em quilos' }).fill('1,25');
    await expect(page.getByLabel(/Carga do bloco 1 da série 1, soma da base com o adicional: 101,25 kg/)).toBeVisible();
    await capturar(page, `carga-extra-etapa-aberta-${largura}`);
    await page.getByRole('textbox', { name: 'Repetições feitas, bloco 1 da série 1' }).fill('3');
    await page.getByRole('checkbox', { name: 'Bloco 1 feito, série 1' }).click();
    // O bloco 2 nasce com a montagem do 1, recolhida numa linha; trocar o adicional não mexe no bloco 1.
    await page.getByRole('button', { name: 'Alterar a carga extra do bloco 2 da série 1: 100 kg + 1,25 kg' }).click();
    await page.getByRole('textbox', { name: 'Adicional do bloco 2 da série 1, em quilos' }).fill('2,5');
    await page.getByRole('button', { name: 'Pronto: fechar a carga extra do bloco 2 da série 1' }).click();
    await page.getByRole('textbox', { name: 'Repetições feitas, bloco 2 da série 1' }).fill('3');
    await page.getByRole('checkbox', { name: 'Bloco 2 feito, série 1' }).click();
    await capturar(page, `carga-extra-etapas-feitas-${largura}`);
    await page.getByRole('button', { name: 'Concluir a série 1' }).click();
    const extra = (adicional: number) => ({ base: { valor: 100, unidade: 'kg' }, adicional: { valor: adicional, unidade: 'kg' } });
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'cl')).toMatchObject({
      concluida: true, etapas: [{ posicao: 1, carga: 101.25, cargaExtra: extra(1.25) }, { posicao: 2, carga: 102.5, cargaExtra: extra(2.5) }],
    });
    expect(ultimoDaSerie(api.pedidos, 'cl')?.cargaExtra ?? null).toBeNull();
    await semRolagemHorizontal(page);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`Conta › Minha academia: anilhas sugeridas, pilha, halteres por faixa e erro do formulário (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, { largura });
    if (largura === 390) await comPreferencias(page, { tema: 'ESCURO' });
    await page.goto('/aluno/conta');
    await page.getByRole('button', { name: /^Minha academia/ }).click();
    await expect(page.getByRole('heading', { name: 'Minha academia' })).toBeVisible();
    // Chips de escolha múltipla (na web, botões com `aria-pressed`): as anilhas da gravação já vêm marcadas.
    const chip = (kg: string) => page.getByRole('group', { name: 'Anilhas da academia' }).getByRole('button', { name: kg, exact: true });
    for (const kg of ['20 kg', '10 kg', '5 kg', '2,5 kg']) await expect(chip(kg)).toHaveAttribute('aria-pressed', 'true');
    await expect(chip('25 kg')).toHaveAttribute('aria-pressed', 'false');
    await chip('1,25 kg').click();
    await page.getByRole('textbox', { name: 'Passo da pilha' }).fill('5');
    // Halteres incompletos: o erro diz o que falta e não salva.
    await page.getByRole('textbox', { name: 'Menor' }).fill('2');
    await page.getByRole('button', { name: 'Salvar academia' }).click();
    await expect(page.getByText(/Preencha o menor, o maior e de quanto em quanto/)).toBeVisible();
    // O erro fica no fim da folha: o foco vai ao primeiro campo vazio dos halteres, que entra na tela.
    await expect(page.getByRole('textbox', { name: 'Maior' })).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'Maior' })).toBeInViewport();

    await capturar(page, `minha-academia-erro-${largura}`);
    await page.getByRole('textbox', { name: 'Maior' }).fill('10');
    await page.getByRole('textbox', { name: 'De quanto em quanto' }).fill('2');
    await page.getByRole('button', { name: 'Salvar academia' }).click();
    await expect(page.getByRole('heading', { name: 'Minha academia' })).toHaveCount(0);
    await expect.poll(async () => (await preferenciasSalvas(page)).academia).toEqual({
      anilhasKg: [20, 10, 5, 2.5, 1.25], pilha: { passoKg: 5, maximoKg: null, auxiliaresKg: [] }, halteresKg: [2, 4, 6, 8, 10],
    });
    await expect(page.getByRole('button', { name: /^Minha academia.*O app sugere só cargas que dá para montar/ })).toBeVisible();
    await semRolagemHorizontal(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}
