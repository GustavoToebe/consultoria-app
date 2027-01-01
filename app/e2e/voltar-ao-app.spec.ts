import { expect, test, type Page } from '@playwright/test';

import type { PainelTreinador } from '../src/api/tipos';
import type { TelaSemRegistro } from '../src/api/semRegistro';
import { dietaFalsa, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Telas de leitura abertas há tempo (29/12): a volta ao app (`visibilitychange`, o `AppState` da web) busca de novo, no máximo
 * uma vez por minuto; a dieta salva cobre o servidor fora; o plano que o app não lê não apaga o anterior. Dados fictícios.
 */
const voltarAoApp = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
const tresVoltas = async (page: Page) => {
  for (let i = 0; i < 3; i++) await voltarAoApp(page);
};

async function abrirAluno(page: Page, caminho: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install({ time: new Date('2026-10-19T12:00:00-03:00') });
  const rotas = await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Segunda - Costas', 1, 2)]);
  const painel = (rotas['GET /aluno/painel'] as { corpo: { treino: { versaoId: string; conteudo: unknown } } }).corpo;
  // `fora`: 'api' = 503 com o JSON da API; 'proxy' = 502 em HTML, como na parada de uma migração.
  const servidor = { dieta: dietaFalsa(2, null), fora: null as null | 'api' | 'proxy' };
  const indisponivel = erroApi(503, 'Fora do ar.');
  const api = await simularApi(page, {
    ...rotas,
    'GET /aluno/dieta': (_p, route) => (servidor.fora === 'proxy' ? route.fulfill({ status: 502, contentType: 'text/html', body: '<h1>502</h1>' })
      : servidor.fora === 'api' ? json(route, indisponivel.corpo, indisponivel.status) : json(route, servidor.dieta)),
    'GET /aluno/atualizacoes': { corpo: [] },
  });
  await page.goto(caminho);
  return { ...api, painel, servidor, buscas: (rota: string) => api.pedidos.filter((p) => p.caminho === rota).length };
}

test('dieta publicada com o app aberto chega na volta; com o servidor fora fica a salva, avisando', async ({ page }) => {
  const { servidor, buscas, errosDaPagina } = await abrirAluno(page, '/aluno/dieta');
  await expect(page.getByText('Refeição 2').first()).toBeVisible();
  const naAbertura = buscas('/aluno/dieta');

  servidor.dieta = dietaFalsa(3, null);
  await tresVoltas(page);
  await page.clock.fastForward(1_000);
  expect(buscas('/aluno/dieta')).toBe(naAbertura);

  await page.clock.fastForward('01:05');
  await tresVoltas(page);
  await expect(page.getByText('Refeição 3').first()).toBeVisible();
  await page.clock.fastForward(5_000);
  expect(buscas('/aluno/dieta')).toBe(naAbertura + 1);

  servidor.fora = 'api';
  await page.clock.fastForward('01:05');
  await voltarAoApp(page);
  await expect(page.getByText('Servidor indisponível — mostrando a última versão salva')).toBeVisible();
  await expect(page.getByText('Refeição 3').first()).toBeVisible();

  // Aberta já na parada (o proxy sem a API): a salva aparece na hora, sem tela de erro e sem ficar repetindo.
  servidor.fora = 'proxy';
  await page.reload();
  await expect(page.getByText('Servidor indisponível — mostrando a última versão salva')).toBeVisible();
  await expect(page.getByText('Refeição 3').first()).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('plano novo que o app não lê não apaga o anterior e pede para atualizar o app', async ({ page }) => {
  const { painel, errosDaPagina } = await abrirAluno(page, '/aluno/treino');
  await expect(page.getByText('Segunda - Costas').first()).toBeVisible();

  painel.treino.versaoId = 't0000000-0000-4000-8000-000000000009';
  painel.treino.conteudo = { sessoes: 'formato que este app não lê' };
  await page.clock.fastForward('01:05');
  await voltarAoApp(page);
  await expect(page.getByTestId('plano-novo-recusado')).toBeVisible();
  await expect(page.getByText('Segunda - Costas').first()).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('plano-novo-recusado')).toBeVisible();
  await expect(page.getByText('Segunda - Costas').first()).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('Histórico do aluno: a volta busca o período uma vez, mesmo com o pacote novo chegando junto', async ({ page }) => {
  const { pedidos, painel, errosDaPagina } = await abrirAluno(page, '/aluno/historico');
  // O período da tela (30 dias); as buscas do provedor começam na semana ou no início do plano.
  const periodo = () => pedidos.filter((p) => p.caminho === '/aluno/execucoes' && (p.busca.get('de') ?? '') < '2026-10-01').length;
  // A resposta já na tela (o vazio), não só o pedido feito: volta com a busca em voo não busca de novo, por desenho.
  await expect(page.getByText('Os treinos que você registrar aparecem aqui.', { exact: true })).toBeVisible();
  await page.clock.fastForward(5_000);
  const antes = periodo();

  (painel as { geradoEm?: string }).geradoEm = '2026-10-19T12:01:00Z';
  await page.clock.fastForward('01:05');
  await tresVoltas(page);
  await expect.poll(periodo).toBe(antes + 1);
  await page.clock.fastForward(5_000);
  expect(periodo()).toBe(antes + 1);
  expect(errosDaPagina).toEqual([]);
});

const painelDoTreinador = (total: number): PainelTreinador => ({
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 10,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [],
  alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: total, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 4,
});

/** A lista do bloco, com um aluno cujo nome diz de qual resposta veio. */
const semRegistro = (total: number): TelaSemRegistro => ({
  dias: 7, total, voltaram: [], avisosEnviados7Dias: 0, mensagem: '',
  itens: [{
    id: `a0000000-0000-4000-8000-00000000000${total}`, nome: `Aluno Fictício ${total}`, ultimoRegistro: null, ultimaSessao: null,
    planoDesde: '2026-10-01', dias: 10, avisoEnviadoEm: null, telefone: null, pasta: null, responsavel: null, tags: [], motivo: 'NAO_REGISTROU' as const,
  }],
});

test('Início do treinador: os blocos atualizam na volta, sem repetir a busca e sem trocar por erro', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.install({ time: new Date('2026-10-19T12:00:00-03:00') });
  const servidor = { total: 3, fora: false };
  const { pedidos, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'TREINO_LER'], retornoHabilitado: true })),
    'GET /painel': (_p, route) => json(route, painelDoTreinador(servidor.total)),
    'GET /painel/sem-registro': (_p, route) => (servidor.fora
      ? json(route, erroApi(503, 'Fora do ar.').corpo, 503)
      : json(route, semRegistro(servidor.total))),
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /trocas-de-exercicio/pendentes': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, trocas: [] } },
    'GET /alunos/aniversariantes': { corpo: [] },
  });
  const buscas = () => pedidos.filter((p) => p.caminho === '/painel/sem-registro').length;
  const numero = (n: number) => page.getByRole('link', { name: new RegExp(`^Alunos sem treino registrado há mais de \\d+ dias: ${n}$`) });
  await page.goto('/treinador');
  await expect(numero(3)).toBeVisible();
  // O número vem do `/painel`; o nome na lista prova que a busca contada aqui (`/painel/sem-registro`) também respondeu.
  const naLista = (n: number) => page.getByText(`Aluno Fictício ${n}`, { exact: true });
  await expect(naLista(3)).toBeVisible();
  const naAbertura = buscas();

  servidor.total = 5;
  await tresVoltas(page);
  await page.clock.fastForward(1_000);
  expect(buscas()).toBe(naAbertura);

  await page.clock.fastForward('01:05');
  await tresVoltas(page);
  await expect(numero(5)).toBeVisible();
  await expect(naLista(5)).toBeVisible();
  await page.clock.fastForward(5_000);
  expect(buscas()).toBe(naAbertura + 1);

  servidor.fora = true;
  await page.clock.fastForward('01:05');
  await voltarAoApp(page);
  await expect.poll(buscas).toBe(naAbertura + 2);
  await page.clock.fastForward(5_000);
  await expect(numero(5)).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});
