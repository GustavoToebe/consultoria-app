import { expect, test, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO } from './api-falsa';
import { capturar, LEG, prepararAluno, semRolagemHorizontal, SUPINO, ultimoDaSerie } from './placasDoAluno';

/**
 * Telas da segunda leva de 21/12 (`docs/planos/registro-e-acompanhamento-21-12.md` P1 e `academia-e-cargas-possiveis-21-12.md`
 * P5): carga extra pela folha "Carga e ajustes" da série (pino, anilhas em cima da pilha, soma no lugar do campo, repetir e tirar), a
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
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', equipamento: 'Polia', alternativas: [], series };
  return [s];
}

const ACADEMIA = { anilhasKg: [20, 10, 5, 2.5], pilha: { auxiliaresKg: [] }, halteresKg: [] };
const comPreferencias = (page: Page, prefs: Record<string, unknown>) =>
  page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(p)), [ALUNO.id, prefs] as const);
const preferenciasSalvas = (page: Page) => page.evaluate((id) => JSON.parse(localStorage.getItem(`treinos:${id}:preferencias`) ?? '{}'), ALUNO.id);

const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const folha = (page: Page) => page.getByRole('dialog', { name: /^(Carga e ajustes|Ajustes da máquina|Onde fica o peso\?|Minhas anilhas|Outro ajuste|Alavanca de resistência|Nome das posições), / });
const pino = (page: Page, n: number, unidade: 'quilos' | 'libras' = 'quilos') => folha(page).getByRole('textbox', { name: `Peso no pino da série ${n}, em ${unidade}`, exact: true });
const naSerie = (page: Page, n: number) => page.getByTestId(`carga-e-ajustes-${n}`);
/** O botão, a linha ou o corpo do cartão da série: os três abrem a folha. */
const abrirFolha = (page: Page, n: number) => naSerie(page, n).getByRole('button', { name: new RegExp(`arga e ajustes da série ${n}`) }).click();
const usar = (page: Page, n: number, total: string) => folha(page).getByRole('button', { name: new RegExp(`^Usar ${total.replace(/ /g, '.').replace('+', '\\+')} na série ${n}$`) });
const por = (page: Page, kg: string, de: string) => page.getByRole('button', { name: new RegExp(`^Adicionar anilha de ${kg} kg ${de}(, \\d+ agora)?$`) });

for (const largura of [390, 1280]) {
  test(`carga extra: base + adicional, soma, kg/lb independentes, repetir e remover (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, { largura, sessoes: planoDaMaquina([ws('w1', TRABALHO), ws('w2', TRABALHO), ws('w3', TRABALHO)]) });
    await page.goto(LEG_DO_DIA);
    await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
    // Sem academia: nenhuma linha de equipamento nem de cargas possíveis (nada muda para quem não cadastrou).
    await expect(page.getByRole('button', { name: /^Equipamento:/ })).toHaveCount(0);

    // Série 1: 100 kg no pino + uma anilha de 1,25 kg.
    await carga(page, 1).fill('100');
    await abrirFolha(page, 1);
    await expect(pino(page, 1)).toHaveValue('100');
    // Sem o peso do pino não grava: a folha fica aberta, diz o que falta e o foco vai ao campo.
    await por(page, '1,25', 'da série 1').click();
    await pino(page, 1).fill('');
    await folha(page).getByRole('button', { name: 'Usar na série 1', exact: true }).click();
    await expect(folha(page).getByText('Digite o peso no pino para somar as anilhas.')).toBeVisible();
    await expect(pino(page, 1)).toBeFocused();
    await pino(page, 1).fill('100');
    await expect(folha(page).getByLabel(/^Total: 101,25.kg\. 100 no pino \+ 1,25 de anilhas$/)).toBeVisible();
    await capturar(page, `montagem-pino-${largura}`);
    await usar(page, 1, '101,25 kg').click();
    await expect(naSerie(page, 1).getByText(/^100 \+ 1,25.kg$/)).toBeVisible();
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

    // Série 3: pino em libra e anilha em kg (230 lb + 2,5 kg = 106,83 kg); depois tirar volta ao pino.
    await abrirSerie(page, 3);
    await expect(naSerie(page, 3).getByText(/^100 \+ 1,25.kg$/)).toBeVisible();
    await abrirFolha(page, 3);
    // A folha abre no que o cartão mostra.
    await expect(usar(page, 3, '101,25 kg')).toBeVisible();
    await page.getByRole('radiogroup', { name: 'Unidade do peso da série 3' }).getByRole('radio', { name: 'lb' }).click();
    await pino(page, 3, 'libras').fill('230');
    await folha(page).getByRole('button', { name: 'Limpar as anilhas da série 3' }).click();
    await por(page, '2,5', 'da série 3').click();
    await usar(page, 3, '106,83 kg').click();
    await expect(page.getByLabel(/Carga da série 3, soma da base com o adicional: 106,83 kg/)).toBeVisible();
    await abrirFolha(page, 3);
    await folha(page).getByRole('button', { name: 'Tirar anilhas e ajustes da série 3' }).click();
    await expect(carga(page, 3)).toHaveValue('104,33');
    // Com a carga digitada o cartão some (não passa por cima dela) e a entrada volta a ser o botão.
    await expect(page.getByRole('button', { name: 'Carga e ajustes da série 3', exact: true })).toBeVisible();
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
    // Barra vai direto às anilhas dos lados, sem pino. A academia do aluno é a grade.
    await abrirFolha(page, 1);
    await expect(folha(page).getByRole('switch', { name: 'Os dois lados iguais' })).toBeChecked();
    await expect(folha(page).getByRole('button', { name: 'Trocar o equipamento: Barra com anilhas' })).toBeVisible();
    await expect(pino(page, 1)).toHaveCount(0);
    await expect(folha(page).getByRole('button', { name: /^Adicionar anilha de/ })).toHaveCount(4);
    await folha(page).getByRole('button', { name: 'Fechar', exact: true }).click();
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
    await abrirFolha(page, 1);
    await por(page, '1,25', 'da série 1').click();
    await por(page, '1,25', 'da série 1').click();
    await por(page, '5', 'da série 1').click();
    await expect(usar(page, 1, '107,5 kg')).toBeVisible();
    await folha(page).getByRole('button', { name: 'Tirar uma anilha de 5 kg da série 1' }).click();
    // "Outro": o peso que não está na grade entra na lista e sai como os outros.
    await folha(page).getByRole('button', { name: 'Outro peso de anilha da série 1' }).click();
    await folha(page).getByRole('textbox', { name: 'Peso da anilha da série 1' }).fill('0,75');
    await folha(page).getByRole('button', { name: 'Adicionar: peso da anilha da série 1' }).click();
    await expect(usar(page, 1, '103,25 kg')).toBeVisible();
    await folha(page).getByRole('button', { name: 'Tirar uma anilha de 0,75 kg da série 1' }).click();
    await capturar(page, `carga-extra-anilhas-${largura}`);
    await semRolagemHorizontal(page);
    await usar(page, 1, '102,5 kg').click();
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
    await abrirFolha(page, 1);
    const base = folha(page).getByRole('textbox', { name: 'Placas no pino da série 1', exact: true });
    await expect(base).toHaveValue('6');
    // Em placas o peso de cada uma fica à vista e não há anilhas dos lados.
    await expect(folha(page).getByText(/^Cada placa: 5.kg$/)).toBeVisible();
    await expect(folha(page).getByRole('button', { name: /^Trocar o equipamento/ })).toHaveCount(0);
    await por(page, '2,5', 'da série 1').click();
    await expect(usar(page, 1, '6 placas + 2,5 kg')).toBeVisible();
    // Trocar as placas (apagando antes) mantém as anilhas.
    await base.fill('');
    await expect(folha(page).getByText('Digite as placas para somar as anilhas.')).toBeVisible();
    await base.fill('7');
    await folha(page).getByRole('button', { name: 'Aumentar 1 placa em placas no pino da série 1' }).click();
    await expect(folha(page).getByLabel(/^Total: 8 placas \+ 2,5.kg/)).toBeVisible();
    await capturar(page, `carga-extra-placas-${largura}`);
    await usar(page, 1, '8 placas + 2,5 kg').click();
    await expect(naSerie(page, 1).getByText(/^8 placas \+ 2,5.kg$/)).toBeVisible();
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
    await abrirFolha(page, 1);
    await base.fill('9');
    await usar(page, 1, '9 placas + 2,5 kg').click();
    await page.getByRole('button', { name: 'Salvar série 1' }).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 47.5, placas: 9, cargaExtra: { base: { valor: 45, unidade: 'kg' } }, concluida: true });
    await semRolagemHorizontal(page);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`máquina e carga extra na mesma folha, repetidos num toque (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, { largura, ...(largura === 1280 && { tema: 'ESCURO' as const }), sessoes: planoDaMaquina([ws('w1', TRABALHO), ws('w2', TRABALHO), ws('w3', TRABALHO)]) });
    await page.goto(LEG_DO_DIA);
    await abrirFolha(page, 1);
    await folha(page).getByRole('button', { name: /^Ajustes da máquina: Nenhum anotado$/ }).click();
    await folha(page).getByRole('button', { name: 'Adicionar ajuste Banco' }).click();
    await folha(page).getByRole('button', { name: 'Aumentar 1 posição em Banco' }).click();
    // O voltar do aparelho volta à carga sem fechar a folha nem perder o digitado.
    await page.goBack();
    await expect(folha(page).getByRole('button', { name: 'Ajustes da máquina: Banco 1' })).toBeVisible();
    await pino(page, 1).fill('100');
    await por(page, '2,5', 'da série 1').click();
    await usar(page, 1, '102,5 kg').click();
    await expect(naSerie(page, 1).getByText(/^100 \+ 2,5.kg · Banco 1$/)).toBeVisible();
    await capturar(page, `montagem-na-serie-${largura}`);
    await reps(page, 1).fill('8');
    await marcar(page, 1).click();
    await abrirSerie(page, 2);
    await page.getByRole('button', { name: /^Usar 100 \+ 2,5.kg · Banco 1 na série 2$/ }).click();
    await reps(page, 2).fill('8');
    await marcar(page, 2).click();
    for (const uid of ['w1', 'w2']) {
      await expect.poll(() => ultimoDaSerie(api.pedidos, uid)).toMatchObject({ carga: 102.5, concluida: true, montagem: { apelido: 'Máquina 1' }, cargaExtra: { adicional: { valor: 2.5 } } });
    }
    // Série 3: só o ajuste muda; nem a sugestão nem a carga do cartão viram carga digitada.
    await abrirSerie(page, 3);
    await abrirFolha(page, 3);
    await folha(page).getByRole('button', { name: 'Ajustes da máquina: Banco 1' }).click();
    await folha(page).getByRole('button', { name: 'Aumentar 1 posição em Banco' }).click();
    await folha(page).getByRole('button', { name: 'Pronto' }).click();
    await folha(page).getByRole('button', { name: 'Salvar ajustes' }).click();
    await expect(naSerie(page, 3).getByText('Banco 2', { exact: true })).toBeVisible();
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
    await page.getByRole('textbox', { name: 'Peso no pino do bloco 1 da série 1, em quilos' }).fill('100');
    await por(page, '1,25', 'do bloco 1 da série 1').click();
    await expect(page.getByLabel(/Carga do bloco 1 da série 1, soma da base com o adicional: 101,25 kg/)).toBeVisible();
    await capturar(page, `carga-extra-etapa-aberta-${largura}`);
    await page.getByRole('textbox', { name: 'Repetições feitas, bloco 1 da série 1' }).fill('3');
    await page.getByRole('checkbox', { name: 'Bloco 1 feito, série 1' }).click();
    // O bloco 2 nasce com a montagem do 1, recolhida numa linha; trocar o adicional não mexe no bloco 1.
    await page.getByRole('button', { name: 'Alterar a carga extra do bloco 2 da série 1: 100 kg + 1,25 kg' }).click();
    await por(page, '1,25', 'do bloco 2 da série 1').click();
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

  test(`Conta › Minha academia: cada linha abre a sua tela, voltar não perde e a máquina ganha as placas (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, { largura, sessoes: planoDaMaquina([ws('w1', TRABALHO)]) });
    if (largura === 390) await comPreferencias(page, { tema: 'ESCURO' });
    await page.goto('/aluno/conta');
    await page.getByRole('button', { name: /^Minha academia/ }).click();
    await expect(page.getByRole('heading', { name: 'Minha academia' })).toBeVisible();
    const linha = (nome: string | RegExp) => page.getByRole('button', { name: nome });
    const voltar = () => page.getByRole('button', { name: 'Voltar para Minha academia' }).click();

    // Anilhas: as da gravação já vêm marcadas; voltar sem salvar guarda o que foi mexido.
    await linha('Anilhas: Nenhuma informada').click();
    const chip = (kg: string) => page.getByRole('group', { name: 'Anilhas da academia' }).getByRole('button', { name: kg, exact: true });
    for (const kg of ['20 kg', '10 kg', '5 kg', '2,5 kg']) await expect(chip(kg)).toHaveAttribute('aria-pressed', 'true');
    await chip('1,25 kg').click();
    await voltar();
    await linha('Anilhas: Nenhuma informada').click();
    await expect(chip('1,25 kg')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Salvar anilhas' }).click();
    await expect(linha('Anilhas: 20, 10, 5, 2,5 e 1,25 kg')).toBeVisible();

    // Halteres incompletos: o erro diz o que falta e não salva.
    await linha('Halteres: Nenhum informado').click();
    await page.getByRole('textbox', { name: 'Menor' }).fill('2');
    await page.getByRole('button', { name: 'Salvar halteres' }).click();
    await expect(page.getByText(/Preencha o menor, o maior e de quanto em quanto/)).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Maior' })).toBeFocused();
    await capturar(page, `minha-academia-erro-${largura}`);
    await page.getByRole('textbox', { name: 'Maior' }).fill('10');
    await page.getByRole('textbox', { name: 'De quanto em quanto' }).fill('2');
    await page.getByRole('button', { name: 'Salvar halteres' }).click();
    await expect(linha('Halteres: De 2 a 10 kg, de 2 em 2')).toBeVisible();

    // Máquina de pino: os exercícios do treino sem os pesos; três números montam a pilha.
    await page.getByRole('button', { name: 'Adicionar máquina de pino' }).click();
    await linha('Leg press: Informar os pesos').click();
    await page.getByRole('radiogroup', { name: 'Unidade escrita nas placas' }).getByRole('radio', { name: 'lb' }).click();
    await page.getByRole('textbox', { name: 'Primeira placa, em lb' }).fill('10');
    await page.getByRole('textbox', { name: 'De quanto em quanto, em lb' }).fill('15');
    await page.getByRole('textbox', { name: 'Última placa, em lb' }).fill('295');
    await expect(page.getByText('20 placas', { exact: true })).toBeVisible();
    await capturar(page, `minha-academia-pesos-${largura}`);
    await page.getByRole('button', { name: 'Salvar pesos' }).click();
    await expect(linha('Leg press: 4,5 a 134 kg · 20 placas')).toBeVisible();
    await capturar(page, `minha-academia-${largura}`);
    await semRolagemHorizontal(page);

    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Minha academia' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Minha academia.*O app sugere só cargas que dá para montar/ })).toBeVisible();
    await expect.poll(async () => (await preferenciasSalvas(page)).academia).toEqual({
      anilhasKg: [20, 10, 5, 2.5, 1.25], pilha: { auxiliaresKg: [] }, halteresKg: [2, 4, 6, 8, 10],
    });
    // A academia vai para a conta.
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/academia').at(-1)?.corpo)
      .toMatchObject({ academia: { halteresKg: [2, 4, 6, 8, 10] } });
    expect(api.errosDaPagina).toEqual([]);
  });
}
