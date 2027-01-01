import { expect, test, type Page } from '@playwright/test';

import type { DiaDeTreino, RegistroEnvio } from '../src/api/tipos';
import { fazerSerie, fixarHoje, sessaoComTopSetEBackOff, sessaoDeAlunoComTreino } from './aluno';
import { erroApi, json, simularApi } from './api-falsa';

/**
 * A internet volta e o aparelho não avisa (30/12): basta a API responder (a fila que passa, a volta à aba ou o "Tentar de
 * novo") para o app sair do "sem internet", sem recarregar a página e sem enviar a série duas vezes. Só dados fictícios.
 */

const SEM_HISTORICO = 'Sem conexão: o histórico do servidor aparece quando voltar a internet.';
const SO_DO_APARELHO = 'Sem internet: aparecem só os cardios guardados neste aparelho.';
const VAZIO = /Os treinos que você registrar.*aparecem aqui\./;

async function abrir(page: Page, caminho: string, largura = 390) {
  await page.setViewportSize({ width: largura, height: 844 });
  await fixarHoje(page);
  // Como o servidor: o histórico só tem a série depois de o lote ser aceito (e o lote demora um pouco).
  const aceitos: RegistroEnvio[] = [];
  const dias = (): DiaDeTreino[] => (aceitos.length ? [{ data: '2026-10-19', sessoes: [{ sessaoUid: 'topo', sessao: 'Treino de teste', planoVersaoId: aceitos[0].planoVersaoId, exercicios: [{
    exercicioUid: 'agacho', exercicioId: null, nome: 'Agachamento de teste',
    series: aceitos.map((r) => ({ id: r.id, serieUid: r.serieUid, tipo: 'WORKING', trabalho: true, carga: r.carga, unidade: 'kg', repeticoes: r.repeticoes, concluida: r.concluida, observacao: null })),
  }] }] }] : []);
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessaoComTopSetEBackOff())),
    'POST /aluno/execucoes/lote': async (p, route) => {
      const { registros } = p.corpo as { registros: RegistroEnvio[] };
      await new Promise((pronto) => setTimeout(pronto, 1_000));
      aceitos.push(...registros);
      return json(route, { resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/execucoes': (_p, route) => json(route, dias()),
    'GET /aluno/progresso': { corpo: [] },
    'GET /aluno/pesos': { corpo: [] },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: [] },
    'GET /aluno/atualizacoes': { corpo: [] },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
  });
  const rede = { fora: false };
  await page.route('**/api/**', (route) => (rede.fora ? route.abort('internetdisconnected') : route.fallback()));
  await page.goto(caminho);
  // Marca que some se a página for recarregada.
  await page.evaluate(() => { (window as unknown as { semRecarga?: boolean }).semRecarga = true; });
  return { ...api, rede };
}

const dizerOnline = (page: Page, online: boolean) => page.evaluate((valor) => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => valor });
}, online);

/**
 * A queda avisa, como o navegador (o NetInfo ouve `connection`). A abertura termina antes, e o aparelho diz "sem rede" antes
 * de os pedidos falharem: um que falhasse "com rede" ficaria repetindo (troca de versão) e passaria sozinho na volta.
 */
async function cair(page: Page, rede: { fora: boolean }) {
  await page.waitForLoadState('networkidle');
  await dizerOnline(page, false);
  rede.fora = true;
  await page.evaluate(() => {
    (navigator as Navigator & { connection?: EventTarget }).connection?.dispatchEvent(new Event('change'));
    window.dispatchEvent(new Event('offline'));
  });
}

/** A volta não avisa: nenhum evento, só os pedidos voltam a passar. */
async function voltarCalada(page: Page, rede: { fora: boolean }) {
  await dizerOnline(page, true);
  rede.fora = false;
}

const aoHistorico = (page: Page) => page.getByRole('link', { name: 'Histórico', exact: true }).or(page.getByRole('tab', { name: 'Histórico', exact: true })).first().click();
const naoRecarregou = (page: Page) => page.evaluate(() => (window as unknown as { semRecarga?: boolean }).semRecarga === true);

async function historicoSemConexao(page: Page) {
  await aoHistorico(page);
  await expect(page.getByText(SEM_HISTORICO)).toBeVisible();
  await expect(page.getByText(SO_DO_APARELHO)).toBeVisible();
}

/** `conteudo`: o que só o servidor poderia ter mandado (o vazio, ou a série aceita). */
async function historicoAberto(page: Page, conteudo: string | RegExp = VAZIO, espera = 10_000) {
  await expect(page.getByText(conteudo).first()).toBeVisible({ timeout: espera });
  await expect(page.getByText(SEM_HISTORICO)).toHaveCount(0);
  // Nenhum cartão (nem o selo do envio) continua sem conexão.
  await expect(page.getByText(/Sem conexão|Sem internet/)).toHaveCount(0);
}

const NO_SERVIDOR = 'Agachamento de teste';
const aindaNaoEnviados = (page: Page) => page.getByRole('heading', { name: 'Ainda não enviados', exact: true });

/** Marca uma série já sem rede e vai, por dentro do app, ao Histórico. */
async function marcarSemRedeEAbrirHistorico(page: Page, rede: { fora: boolean }) {
  const serie = page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true });
  await serie.waitFor();
  await cair(page, rede);
  await serie.fill('80');
  await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('5');
  await fazerSerie(page, 1);
  await expect(page.getByText(/aguardando envio|salvos? no aparelho/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /^Voltar/ }).first().click();
  await historicoSemConexao(page);
  await expect(aindaNaoEnviados(page)).toBeVisible();
}

test('a série enviada passa e o histórico abre sem recarregar, com um envio só', async ({ page }) => {
  test.setTimeout(150_000);
  const { rede, pedidos, errosDaPagina } = await abrir(page, '/aluno/sessao/topo/agacho?data=2026-10-19');
  await marcarSemRedeEAbrirHistorico(page, rede);

  const antes = pedidos.length;
  await voltarCalada(page, rede);
  // A próxima tentativa da fila (5 s, 15 s ou 60 s) é quem descobre a volta.
  await expect(aindaNaoEnviados(page)).toHaveCount(0, { timeout: 80_000 });
  await historicoAberto(page, NO_SERVIDOR);
  await page.waitForTimeout(3_000);
  const depois = pedidos.slice(antes);
  const enviados = depois.filter((p) => p.caminho === '/aluno/execucoes/lote').flatMap((p) => (p.corpo as { registros: RegistroEnvio[] }).registros.map((r) => r.id));
  expect(enviados.length).toBeGreaterThan(0);
  expect(new Set(enviados).size).toBe(enviados.length);
  expect(depois.filter((p) => p.caminho === '/aluno/painel')).toHaveLength(1);
  expect(await naoRecarregou(page)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});

test('com série na fila, "Tentar de novo" envia uma vez e a série aparece nos registros', async ({ page }) => {
  const { rede, pedidos, errosDaPagina } = await abrir(page, '/aluno/sessao/topo/agacho?data=2026-10-19');
  await marcarSemRedeEAbrirHistorico(page, rede);

  const antes = pedidos.length;
  await voltarCalada(page, rede);
  await page.getByRole('button', { name: 'Tentar de novo', exact: true }).first().click();
  await expect(aindaNaoEnviados(page)).toHaveCount(0);
  await historicoAberto(page, NO_SERVIDOR);
  await page.waitForTimeout(3_000);
  expect(pedidos.slice(antes).filter((p) => p.caminho === '/aluno/execucoes/lote')).toHaveLength(1);
  expect(await naoRecarregou(page)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});

test('"Tentar de novo" sem rede não muda a tela; com a rede de volta, abre', async ({ page }) => {
  const { rede, errosDaPagina } = await abrir(page, '/aluno');
  await expect(page.getByRole('link', { name: 'Histórico', exact: true }).first()).toBeVisible();
  await cair(page, rede);
  await historicoSemConexao(page);
  // O primeiro é o dos Registros; o cartão das fotos tem o dele, mais abaixo.
  const tentar = page.getByRole('button', { name: 'Tentar de novo', exact: true }).first();
  await page.screenshot({ path: test.info().outputPath('sem-conexao-390.png'), fullPage: true });

  await tentar.click();
  await page.waitForTimeout(500);
  await expect(page.getByText(SEM_HISTORICO)).toBeVisible();

  await voltarCalada(page, rede);
  await page.waitForTimeout(500);
  await expect(page.getByText(SEM_HISTORICO)).toBeVisible();
  await tentar.click();
  await historicoAberto(page);
  expect(await naoRecarregou(page)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});

test('1366: voltar para a aba confere e o histórico abre', async ({ page }) => {
  const { rede, errosDaPagina } = await abrir(page, '/aluno', 1366);
  await expect(page.getByRole('link', { name: 'Histórico', exact: true }).first()).toBeVisible();
  await cair(page, rede);
  await aoHistorico(page);
  await expect(page.getByText(SEM_HISTORICO)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('sem-conexao-1366.png'), fullPage: true });

  await voltarCalada(page, rede);
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByText(VAZIO)).toBeVisible();
  await expect(page.getByText(SEM_HISTORICO)).toHaveCount(0);
  expect(await naoRecarregou(page)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});
