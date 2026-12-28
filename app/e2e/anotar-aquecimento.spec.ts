import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConsultoriaResponse, RegistroEnvio, Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { CONSULTORIA, json, PERMISSOES_TREINADOR, rotasDaConsultoria, sessao, simularApi, TREINADOR } from './api-falsa';
import { capturar, diaComExercicio, enviados, EXERCICIO_LEG, LEG, prepararAluno, semRolagemHorizontal, serieFeita, ultimoDaSerie, type OpcoesDoAluno } from './placasDoAluno';

/**
 * "Anotar aquecimento e feeder" (23/12): o treinador escolhe o padrão no topo de Metodologias e o aluno liga ou desliga no
 * exercício. Anotar é opcional: nada disso trava, conta em "x de y séries" nem libera a conclusão sozinho. Só dados fictícios;
 * relógio em 19/10/2026.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const NOME = 'Anotar aquecimento e feeder';
const PERGUNTA = 'Qual carga vai usar hoje na série de trabalho?';
const PCT = (p: number) => ({ modo: 'PERCENTUAL_WS', percentualMin: p, percentualMax: null }) as const;
const serie = (uid: string, tipo: string, carga: Serie['carga'], reps: number): Serie =>
  ({ uid, tipo, repsMin: reps, repsMax: reps, carga, esforco: null, descansoSegundos: null });

/** Leg press: aquecimento sem carga prescrita, dois feeders em % e uma série de trabalho. */
function plano(): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = {
    ...s.exercicios[0]!, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', alternativas: [],
    series: [
      serie('leg-aq', 'WARM_UP', null, 12), serie('leg-f1', 'FEEDER', PCT(50), 3), serie('leg-f2', 'FEEDER', PCT(70), 3),
      serie('leg-ws', 'WORKING', { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, 6),
    ],
  };
  return [s];
}
const historico = () => [diaComExercicio('2026-10-12', 'ex-leg', LEG, 'Leg press', [serieFeita('h-ws', 'leg-ws', 100, 6)])];

const interruptor = (page: Page | Locator) => page.getByRole('switch', { name: NOME, exact: true });
const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const cartao = (page: Page, uid: string) => page.getByTestId(`serie-${uid}`);
const altura = async (l: Locator) => (await l.boundingBox())!.height;

async function abrir(page: Page, o: OpcoesDoAluno = {}) {
  const api = await prepararAluno(page, { sessoes: plano(), arredondamentoKg: 1, estado: { dias: historico() }, ...o });
  await page.goto(EXERCICIO_LEG);
  await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
  return api;
}
async function anotar(page: Page, n: number, kg: string, r: string) {
  await abrirSerie(page, n);
  await carga(page, n).fill(kg);
  await reps(page, n).fill(r);
  await marcar(page, n).click();
}
const semErros = (api: { naoTratadas: string[]; errosDaPagina: string[] }) => {
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
};

for (const largura of [360, 390, 430, 1280]) for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`aluno liga, anota, edita e desliga sem perder o feito nem fazer a tela pular (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    const api = await abrir(page, { largura, tema });
    // Quem não mexe não vê diferença: a guia compacta, a sugestão e a série de trabalho aberta.
    await expect(interruptor(page)).toHaveCount(1);
    await expect(interruptor(page)).not.toBeChecked();
    await expect(cartao(page, 'leg-f1')).toContainText('50 kg');
    await expect(cartao(page, 'leg-aq')).not.toContainText('—');
    await expect(page.getByText(PERGUNTA)).toHaveCount(0);
    await expect(marcar(page, 4)).toBeVisible();
    const alvo = (await interruptor(page).boundingBox())!;
    expect(Math.min(alvo.width, alvo.height)).toBeGreaterThanOrEqual(44);
    await semRolagemHorizontal(page);
    await capturar(page, `desligado-${largura}-${tema}`);
    const alturas = await Promise.all(['leg-aq', 'leg-f1', 'leg-f2'].map((u) => altura(cartao(page, u))));

    const linha = (await interruptor(page).boundingBox())!.y;
    await interruptor(page).click();
    await expect(interruptor(page)).toBeChecked();
    expect(Math.abs((await interruptor(page).boundingBox())!.y - linha)).toBeLessThanOrEqual(1);
    const ligadas = await Promise.all(['leg-aq', 'leg-f1', 'leg-f2'].map((u) => altura(cartao(page, u))));
    ligadas.forEach((h, i) => expect(Math.abs(h - alturas[i]!), `linha fechada ${i + 1}: ${alturas[i]} → ${h}`).toBeLessThanOrEqual(1));
    // A de trabalho continua aberta; a sugestão do feeder vem apagada, nunca preenchida.
    await expect(marcar(page, 4)).toBeVisible();
    await abrirSerie(page, 2);
    await expect(carga(page, 2)).toHaveValue('');
    await expect(carga(page, 2)).toHaveAttribute('placeholder', '50');
    await semRolagemHorizontal(page);
    await capturar(page, `ligado-${largura}-${tema}`);

    await anotar(page, 2, '40', '3');
    await expect(page.getByLabel('Série 2 feita: 40 kg × 3', { exact: true })).toBeVisible();
    await expect(page.getByText('0 de 1 série de trabalho feita')).toBeVisible();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-f1')).toMatchObject({ carga: 40, repeticoes: 3, concluida: true });

    await interruptor(page).click();
    await expect(page.getByLabel('Série 2 feita: 40 kg × 3', { exact: true })).toBeVisible();
    await expect(cartao(page, 'leg-f2')).toContainText('70 kg');
    await semRolagemHorizontal(page);
    await capturar(page, `desligado-com-feita-${largura}-${tema}`);
    // Em branco, o aquecimento nunca foi mandado.
    expect(enviados(api.pedidos).map((r) => r.serieUid)).toEqual(['leg-f1']);
    semErros(api);
  });
}

for (const daConsultoria of [false, true]) {
  test(`consultoria ${daConsultoria ? 'ligada' : 'desligada'}: vale para quem não mexeu; a escolha do aluno vence e sobrevive a recarregar`, async ({ page }) => {
    const api = await abrir(page, { eu: { alunosAnotamAquecimento: daConsultoria } });
    await expect(interruptor(page)).toBeChecked({ checked: daConsultoria });
    await interruptor(page).click();
    await expect(interruptor(page)).toBeChecked({ checked: !daConsultoria });
    await page.reload();
    await expect(interruptor(page)).toBeChecked({ checked: !daConsultoria });
    semErros(api);
  });
}

for (const placas of [false, true]) {
  test(`sem carga anterior a pergunta aparece uma vez, calcula todas e não marca série (${placas ? 'placas' : 'kg'})`, async ({ page }) => {
    const api = await abrir(page, { estado: { dias: [], placas: placas ? [{ exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 10, alteradoEm: '2026-10-18T12:00:00Z' }] : [] } });
    await expect(page.getByText(PERGUNTA)).toHaveCount(1);
    await expect(page.getByText('Informe a carga de trabalho')).toHaveCount(0);
    for (const u of ['leg-aq', 'leg-f1', 'leg-f2']) await expect(cartao(page, u)).not.toContainText('—');
    await capturar(page, `pergunta-${placas ? 'placas' : 'kg'}`);
    await page.getByRole('textbox', { name: `Carga de trabalho de hoje, em ${placas ? 'placas' : 'quilos'}`, exact: true }).fill(placas ? '10' : '100');
    await expect(cartao(page, 'leg-f1')).toContainText(placas ? '5 placas' : '50 kg');
    await expect(cartao(page, 'leg-f2')).toContainText(placas ? '7 placas' : '70 kg');
    await semRolagemHorizontal(page);
    expect(enviados(api.pedidos)).toEqual([]);
    semErros(api);
  });
}

test('sem internet anota; ao voltar envia, e reenviar depois de uma falha não duplica', async ({ page }) => {
  const recebidos: RegistroEnvio[] = [];
  let falhar = true;
  const api = await abrir(page, {
    eu: { alunosAnotamAquecimento: true },
    rotas: () => ({
      'POST /aluno/execucoes/lote': (p, route) => {
        const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
        recebidos.push(...lote);
        if (falhar) { falhar = false; return json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Falha fictícia.' }, 503); }
        return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
      },
    }),
  });
  await page.context().setOffline(true);
  await anotar(page, 2, '45', '3');
  await expect(page.getByLabel('Série 2 feita: 45 kg × 3', { exact: true })).toBeVisible();
  expect(recebidos).toEqual([]);
  await page.context().setOffline(false);
  await expect.poll(() => recebidos.length, { timeout: 15_000 }).toBeGreaterThan(0);
  await page.reload();
  await expect.poll(() => recebidos.length, { timeout: 15_000 }).toBeGreaterThan(1);
  await expect(page.getByLabel('Série 2 feita: 45 kg × 3', { exact: true })).toBeVisible();
  expect(new Set(recebidos.map((r) => r.id)).size).toBe(1);
  expect(new Set(recebidos.map((r) => `${r.planoVersaoId}|${r.serieUid}|${r.data}`)).size).toBe(1);
  expect(api.errosDaPagina).toEqual([]);
});

test('só o aquecimento anotado não libera a conclusão, com o motivo; com a de trabalho libera e em branco não vira "em parte"', async ({ page }) => {
  const api = await abrir(page, { eu: { alunosAnotamAquecimento: true, retornoHabilitado: true } });
  await anotar(page, 2, '40', '3');
  await page.goto('/aluno/sessao/sa?data=2026-10-19');
  const concluir = page.getByRole('button', { name: /oncluir treino/ }).first();
  await expect(concluir).toBeDisabled();
  await expect(page.getByText('Marque pelo menos uma série além do aquecimento e do feeder', { exact: true }).first()).toBeVisible();
  await page.goto(EXERCICIO_LEG);
  await anotar(page, 4, '100', '6');
  await page.goto('/aluno/sessao/sa?data=2026-10-19');
  // Aquecimento e um feeder ficaram em branco e tudo está feito: o botão é o de treino completo.
  await expect(page.getByRole('button', { name: 'Revisar e concluir treino' }).first()).toBeEnabled();
  await expect(page.getByText(/1 de 1 série/).first()).toBeVisible();
  semErros(api);
});

test.describe('treinador', () => {
  const MODELO = [{ id: 'r0000000-0000-4000-8000-000000000001', tipo: 'METODOLOGIA', origem: 'CONSULTORIA', nome: 'Metodologia fictícia', descricao: null, conteudo: null, ordem: 1, pastaId: null, versao: 1 }];
  const DO_TREINADOR = 'Alunos anotam aquecimento e feeder';
  async function metodologias(page: Page, permissoes: string[], consultoria: ConsultoriaResponse = CONSULTORIA) {
    const gravada = { consultoria };
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', ...permissoes] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /receitas': { corpo: MODELO },
      'GET /pastas-modelos': { corpo: [] },
      ...rotasDaConsultoria(gravada),
    });
    await page.goto('/treinador/planejamento?aba=treino&tipo=metodologia');
    return { ...api, gravada, chave: page.getByRole('switch', { name: DO_TREINADOR, exact: true }) };
  }

  for (const largura of [390, 1280]) {
    test(`liga o padrão no topo de Metodologias, na hora e sem publicar (${largura})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const { chave, gravada, pedidos, naoTratadas, errosDaPagina } = await metodologias(page, ['MODELO_ALTERAR']);
      await expect(chave).not.toBeChecked();
      await expect(page.getByText('É o padrão. Cada aluno pode mudar no próprio app.')).toBeVisible();
      const lista = await page.getByRole('heading', { name: 'Metodologias', exact: true }).first().boundingBox();
      expect((await chave.boundingBox())!.y).toBeLessThan(lista!.y);
      await capturar(page, `metodologias-${largura}`);
      await chave.click();
      await expect(chave).toBeChecked();
      expect(gravada.consultoria.alunosAnotamAquecimento).toBe(true);
      expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => [p.caminho, p.corpo])).toEqual([['/consultoria/alunos-anotam-aquecimento', { alunosAnotamAquecimento: true }]]);
      await semRolagemHorizontal(page);
      semErros({ naoTratadas, errosDaPagina });
    });
  }

  test('quem não edita metodologias vê o padrão, desabilitado e com o motivo', async ({ page }) => {
    const { chave } = await metodologias(page, [], { ...CONSULTORIA, alunosAnotamAquecimento: true });
    await expect(chave).toBeChecked();
    await expect(chave).toBeDisabled();
    await expect(page.getByText(/Só quem edita metodologias muda esta opção/)).toBeVisible();
  });
});
