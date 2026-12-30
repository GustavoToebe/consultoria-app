import { expect, test, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO } from './api-falsa';
import { capturar, LEG, prepararAluno, semRolagemHorizontal, ultimoDaSerie } from './placasDoAluno';

/**
 * As anilhas já montadas na folha "Carga e ajustes" (`docs/planos/carga-e-bateria.md`, PR 1): o que abre pronto, o peso que não
 * fecha, "Minhas anilhas", "Trocar" e a pergunta de quem não tem equipamento conhecido. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const DO_DIA = '/aluno/sessao/sa/ex-leg?data=2026-10-19';
const serie = (uid: string, fixaKg: number | null): Serie => ({
  uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, esforco: null, descansoSegundos: null,
  carga: fixaKg == null ? { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null } : { modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: fixaKg },
});
function plano({ fixaKg = null, equipamento = 'Máquina de placas' }: { fixaKg?: number | null; equipamento?: string | null } = {}): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', equipamento, alternativas: [], series: [serie('w1', fixaKg), serie('w2', fixaKg)] };
  return [s];
}
const ACADEMIA = { anilhasKg: [20, 10, 5, 2.5], pilha: { passoKg: null, maximoKg: null, auxiliaresKg: [] }, halteresKg: [] };
/** Só na primeira carga: recarregar não apaga o que o aluno escolheu. */
const comPreferencias = (page: Page, prefs: Record<string, unknown>) => page.addInitScript(([id, p]) => {
  const chave = `treinos:${id}:preferencias`;
  if (!localStorage.getItem(chave)) localStorage.setItem(chave, JSON.stringify(p));
}, [ALUNO.id, prefs] as const);
const preferenciasSalvas = (page: Page) => page.evaluate((id) => JSON.parse(localStorage.getItem(`treinos:${id}:preferencias`) ?? '{}'), ALUNO.id);

const folha = (page: Page) => page.getByRole('dialog', { name: /^(Carga e ajustes|Ajustes da máquina|Onde fica o peso\?|Minhas anilhas|Outro ajuste|Alavanca de resistência|Nome das posições), / });
const botao = (page: Page, nome: string | RegExp) => folha(page).getByRole('button', { name: nome, ...(typeof nome === 'string' && { exact: true }) });
const por = (page: Page, kg: string) => botao(page, new RegExp(`^Adicionar anilha de ${kg} kg de cada lado`));
const opcao = (page: Page, nome: string) => folha(page).getByRole('radio', { name: new RegExp(`^${nome}`) });
const total = (page: Page, texto: string) => expect(folha(page).getByLabel(new RegExp(`^Total: ${texto.replace(/ /g, '.').replace(/\+/g, '\\+')}`))).toBeAttached();
const carga = (page: Page, n = 1) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const abrirFolha = (page: Page, n = 1) => page.getByTestId(`carga-e-ajustes-${n}`).getByRole('button', { name: new RegExp(`arga e ajustes da série ${n}`) }).click();
const JA_MONTADO = 'Já montado com as anilhas da sua academia';

for (const [largura, tema, fonte] of [[320, 'CLARO', false], [390, 'CLARO', false], [390, 'ESCURO', false], [1280, 'CLARO', false], [1280, 'ESCURO', false], [320, 'ESCURO', true]] as const) {
  const marca = `cmt-${largura}-${tema}${fonte ? '-grande' : ''}`;
  test(`abre montada, não fecha, "Onde fica o peso?" e "Minhas anilhas" sem corte (${largura}, ${tema}${fonte ? ', texto maior' : ''})`, async ({ page }) => {
    await comPreferencias(page, { tema, academia: ACADEMIA, ...(fonte && { tamanhoTexto: 'EXTRA' }) });
    const sessoes = plano({ fixaKg: 115 });
    sessoes[0]!.exercicios[0]!.series[1] = serie('w2', 82);
    const api = await prepararAluno(page, { largura, sessoes });
    await page.goto(DO_DIA);
    await abrirFolha(page);
    // 57,5 de cada lado: 20 + 20 + 10 + 5 + 2,5. Nada entra na série antes do "Usar".
    await total(page, '115 kg');
    await expect(folha(page).getByText(JA_MONTADO)).toBeVisible();
    await expect(folha(page).getByText(/^O treino pede 115.kg$/)).toBeVisible();
    await expect(folha(page).getByRole('img', { name: 'Anilhas de cada lado: 2 × 20 kg, 1 × 10 kg, 1 × 5 kg, 1 × 2,5 kg' })).toBeAttached();
    await semRolagemHorizontal(page);
    await capturar(page, `${marca}-montada`);

    await botao(page, 'Trocar o equipamento: Máquina com anilhas').click();
    await expect(opcao(page, 'Máquina com anilhas')).toBeChecked();
    await semRolagemHorizontal(page);
    await capturar(page, `${marca}-equipamento`);
    await botao(page, 'Pronto').click();
    await botao(page, 'Minhas anilhas').click();
    await semRolagemHorizontal(page);
    await capturar(page, `${marca}-minhas`);
    await botao(page, 'Voltar para a carga').click();
    await total(page, '115 kg');
    await expect(carga(page)).toHaveValue('');
    await botao(page, /^Usar 115.kg na série 1$/).click();
    await expect(carga(page)).toHaveValue('115');

    await abrirSerie(page, 2);
    await abrirFolha(page, 2);
    await expect(folha(page).getByText(/^O treino pede 82.kg$/)).toBeVisible();
    await expect(opcao(page, '80.kg')).toBeChecked();
    await semRolagemHorizontal(page);
    await capturar(page, `${marca}-nao-fecha`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('peso que não fecha: vai o que a pessoa escolheu, e o pedido do treinador continua à vista', async ({ page }) => {
  await comPreferencias(page, { academia: ACADEMIA });
  const api = await prepararAluno(page, { sessoes: plano({ fixaKg: 82 }) });
  await page.goto(DO_DIA);
  await abrirFolha(page);
  await total(page, '80 kg');
  await opcao(page, '85.kg').click();
  await total(page, '85 kg');
  await expect(folha(page).getByText(/^O treino pede 82.kg$/)).toBeVisible();
  await botao(page, /^Usar 85.kg na série 1$/).click();
  await expect(carga(page)).toHaveValue('85');
  await abrirFolha(page);
  await expect(folha(page).getByText(/^O treino pede 82.kg$/)).toBeVisible();
  await expect(opcao(page, '85.kg')).toBeChecked();
  await botao(page, 'Fechar').click();
  await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('8');
  await page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ }).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 85, concluida: true, montagem: { esquerdo: [{ anilhas: [{ kg: 20, quantidade: 2 }, { kg: 2.5, quantidade: 1 }] }] } });
});

test('sem internet: o que o aluno mexe fica, a grade não pula e trocar de máquina e voltar não perde nada', async ({ page, context }) => {
  await comPreferencias(page, { academia: ACADEMIA });
  await prepararAluno(page, { sessoes: plano({ fixaKg: 80 }) });
  await page.goto(DO_DIA);
  await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
  await context.setOffline(true);
  await abrirFolha(page);
  await total(page, '80 kg');
  // Fechar sem mexer não pergunta nada: a montagem é do app.
  await botao(page, 'Fechar').click();
  await expect(folha(page)).toHaveCount(0);
  await abrirFolha(page);

  const antes = (await por(page, '5').boundingBox())!;
  await por(page, '5').click();
  await total(page, '90 kg');
  await expect(folha(page).getByText(JA_MONTADO)).toHaveCount(0);
  expect(Math.abs((await por(page, '5').boundingBox())!.y - antes.y)).toBeLessThan(1);

  // "Minhas anilhas": o voltar do aparelho não perde nem a carga nem o que foi marcado.
  await botao(page, 'Minhas anilhas').click();
  const chip = (kg: string) => folha(page).getByRole('group', { name: 'Anilhas da academia' }).getByRole('button', { name: kg, exact: true });
  await expect(botao(page, 'Salvar anilhas')).toBeVisible();
  await chip('15 kg').click();
  await page.goBack();
  await total(page, '90 kg');
  await botao(page, 'Minhas anilhas').click();
  await expect(chip('15 kg')).toHaveAttribute('aria-pressed', 'true');
  await botao(page, 'Salvar anilhas').click();
  await total(page, '90 kg');
  await expect(por(page, '15')).toBeVisible();
  await expect.poll(async () => (await preferenciasSalvas(page)).academia.anilhasKg).toEqual([20, 15, 10, 5, 2.5]);

  // Ajustes e "Trocar" ida e volta.
  await botao(page, 'Ajustes da máquina: Nenhum anotado').click();
  await botao(page, 'Voltar para a carga').click();
  for (const equipamento of ['Máquina de pino', 'Barra com anilhas']) {
    await botao(page, /^Trocar o equipamento/).click();
    await opcao(page, equipamento).click();
    await botao(page, 'Pronto').click();
    await expect(botao(page, `Trocar o equipamento: ${equipamento}`)).toBeVisible();
  }
  await total(page, '90 kg');
  await botao(page, /^Usar 90.kg na série 1$/).click();
  await expect(carga(page)).toHaveValue('90');
  // A escolha é a mesma da linha "Equipamento" do exercício.
  await expect(page.getByRole('button', { name: 'Equipamento: Barra com anilhas. Escolher.' })).toBeVisible();
  expect((await preferenciasSalvas(page)).tipoDeEquipamentoPorExercicio).toEqual({ [LEG]: 'BARRA' });
});

test('sem as anilhas da academia: convite, e ao informar a carga vem montada', async ({ page }) => {
  const api = await prepararAluno(page, { sessoes: plano({ fixaKg: 60 }) });
  await page.goto(DO_DIA);
  await abrirFolha(page);
  await total(page, 'não informado');
  await expect(folha(page).getByText('Toque nas anilhas para montar')).toBeVisible();
  await expect(folha(page).getByText(/^O treino pede 60.kg$/)).toBeVisible();
  await capturar(page, 'cmt-convite');
  await botao(page, 'Informar anilhas').click();
  const chips = folha(page).getByRole('group', { name: 'Anilhas da academia' }).getByRole('button', { pressed: true });
  await expect(chips).toHaveCount(4);
  // Nenhuma marcada: o botão diz o motivo.
  for (let faltam = 4; faltam > 0; faltam--) {
    await chips.first().click();
    await expect(chips).toHaveCount(faltam - 1);
  }
  await expect(folha(page).getByText('Marque pelo menos uma anilha.')).toBeVisible();
  await capturar(page, 'cmt-minhas-vazia');
  for (const kg of ['25 kg', '15 kg', '10 kg']) await folha(page).getByRole('button', { name: kg, exact: true }).click();
  await botao(page, 'Salvar e montar').click();
  // 30 de cada lado com 25, 15 e 10: duas de 15 (a maior primeiro não fecharia).
  await total(page, '60 kg');
  await expect(folha(page).getByRole('img', { name: 'Anilhas de cada lado: 2 × 15 kg' })).toBeAttached();
  await expect(folha(page).getByText('Quais anilhas a sua academia tem?')).toHaveCount(0);
  await expect(folha(page).getByText(JA_MONTADO)).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('sem equipamento conhecido pergunta uma vez; o peso já digitado no pino vira anilhas ao trocar', async ({ page }) => {
  await comPreferencias(page, { academia: ACADEMIA });
  await prepararAluno(page, { sessoes: plano({ equipamento: 'Máquina' }) });
  await page.goto(DO_DIA);
  await abrirFolha(page);
  await expect(folha(page).getByRole('heading', { name: 'Onde fica o peso?' })).toBeVisible();
  await expect(folha(page).getByText('Escolha onde fica o peso.')).toBeVisible();
  await expect(botao(page, 'Voltar para a carga')).toHaveCount(0);
  await capturar(page, 'cmt-pergunta');
  await opcao(page, 'Máquina de pino').click();
  await botao(page, 'Pronto').click();
  await folha(page).getByRole('textbox', { name: 'Peso no pino da série 1, em quilos', exact: true }).fill('70');
  await botao(page, /^Trocar o equipamento/).click();
  await opcao(page, 'Máquina com anilhas').click();
  await botao(page, 'Pronto').click();
  await total(page, '70 kg');
  await botao(page, /^Usar 70.kg na série 1$/).click();
  await expect(carga(page)).toHaveValue('70');
  // Recarregar não pergunta de novo.
  await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);
  await page.reload();
  await abrirSerie(page, 2);
  await abrirFolha(page, 2);
  await expect(botao(page, 'Trocar o equipamento: Máquina com anilhas')).toBeVisible();
});

test('a montagem da última vez com o mesmo peso vale mais que a calculada', async ({ page }) => {
  await comPreferencias(page, { academia: ACADEMIA });
  const api = await prepararAluno(page, { sessoes: plano(), eu: { retornoHabilitado: true } });
  const lado = [{ nome: 'Suporte 1', anilhas: [{ kg: 10, quantidade: 4 }] }];
  Object.assign(api.f.painel!, { anteriores: { ate: '2026-10-19', exercicios: { [LEG]: { data: '2026-10-12', series: [{ tipo: 'WORKING', ordem: 1, carga: 80, repeticoes: 8, etapas: null, montagem: { aparelhoId: 'a1', apelido: 'Máquina 1', ajustes: [], esquerdo: lado, direito: lado } }] } } } });
  await page.goto(DO_DIA);
  await abrirFolha(page);
  await total(page, '80 kg');
  await expect(folha(page).getByRole('img', { name: 'Anilhas de cada lado: 4 × 10 kg' })).toBeAttached();
  await expect(folha(page).getByText(JA_MONTADO)).toHaveCount(0);
});
