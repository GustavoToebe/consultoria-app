import { expect, test, type Page } from '@playwright/test';

import type { PainelTreinador } from '../src/api/tipos';
import type { TreinandoAgora, TreinoAoVivoDetalhe } from '../src/api/treinoAoVivo';
import { BLOCOS_DO_PAINEL } from '../src/dominio/painelBlocos';
import { erroApi, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/** "Treinando agora" no Início do treinador (E2 2A): vazio, lista, atraso, detalhe, erro e a consulta só com o Início à vista. */
const ANA = 'a0000000-0000-4000-8000-000000000101';
const BRUNO = 'a0000000-0000-4000-8000-000000000102';
const LISTA: TreinandoAgora = {
  itens: [
    { alunoId: ANA, nome: 'Ana Fictícia', sessao: 'Treino A', exercicio: 'Supino reto', seriesFeitas: 3, seriesTotal: 12, atualizadoHaSegundos: 5, atrasado: false },
    { alunoId: BRUNO, nome: 'Bruno Fictício', sessao: 'Treino B', exercicio: 'Agachamento livre', seriesFeitas: 1, seriesTotal: 9, atualizadoHaSegundos: 140, atrasado: true },
  ],
};
const DETALHE: TreinoAoVivoDetalhe = {
  sessao: 'Treino A', iniciadoEm: '2026-10-19T14:40:00Z', duracaoSegundos: 1200, atualizadoHaSegundos: 5, atrasado: false,
  seriesFeitas: 3, seriesTotal: 12, volumeKg: 1000,
  exercicios: [{ nome: 'Supino reto', atual: true, series: [{ tipo: 'WS', feita: true, carga: 50, repeticoes: 10 }, { tipo: 'WS', feita: false, carga: null, repeticoes: null }] }],
};
const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 2,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};

async function abrir(page: Page, o: { largura: number; escuro?: boolean; respostas?: RespostasApi }) {
  await page.setViewportSize({ width: o.largura, height: o.largura < 600 ? 844 : 800 });
  await page.clock.install({ time: new Date('2026-10-19T12:00:00-03:00') });
  await page.addInitScript(([uid, escondidos, tema]) => {
    localStorage.setItem(`treinos:${uid}:preferencias`, JSON.stringify({ tema, painelDoInicio: { ordem: [], escondidos, meus: {} } }));
  }, [TREINADOR.id, BLOCOS_DO_PAINEL.filter((b) => b !== 'treinando'), o.escuro ? 'ESCURO' : 'CLARO'] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ['PAINEL_VER', 'ALUNO_LER', 'REGISTRO_LER'], retornoHabilitado: true, perfil: { id: 'p1', nome: 'Perfil fictício', acessoTotal: true } })),
    'GET /painel': { corpo: PAINEL },
    'GET /painel/treinando-agora': { corpo: LISTA },
    [`GET /alunos/${ANA}/treino-ao-vivo`]: { corpo: { treino: DETALHE } },
    [`GET /alunos/${ANA}`]: { corpo: { id: ANA, nome: 'Ana Fictícia', telefone: '(11) 90000-0000', email: 'ana@exemplo.invalid' } },
    ...o.respostas,
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Treinando agora' })).toBeVisible({ timeout: 20_000 });
  return api;
}

const consultas = (api: Awaited<ReturnType<typeof abrir>>) => api.pedidos.filter((p) => p.caminho === '/painel/treinando-agora').length;

for (const { largura, escuro } of [{ largura: 1280, escuro: false }, { largura: 390, escuro: true }]) {
  test(`lista, atraso e detalhe em ${largura}${escuro ? ' no escuro' : ''}`, async ({ page }, info) => {
    const api = await abrir(page, { largura, escuro });
    await expect(page.getByText('2 alunos treinando')).toBeVisible();
    await expect(page.getByText('Treino A · Supino reto')).toBeVisible();
    await expect(page.getByText('3 de 12 séries · agora')).toBeVisible();
    await expect(page.getByText('Atrasado')).toHaveCount(1);
    await page.screenshot({ path: info.outputPath(`lista-${largura}.png`) });

    await page.getByRole('button', { name: /^Ana Fictícia: .*Ver treino ao vivo$/ }).click();
    await expect(page.getByText('Volume de trabalho')).toBeVisible();
    await expect(page.getByText('50 kg × 10')).toBeVisible();
    await expect(page.getByText('Por fazer')).toBeVisible();
    await expect(page.getByText('(11) 90000-0000')).toBeVisible();
    // O relógio falso congela a entrada da folha: avança antes da captura.
    await page.clock.runFor(1_000);
    await page.screenshot({ path: info.outputPath(`detalhe-${largura}.png`) });
    // Nada sai sozinho: abrir o detalhe e o contato só lê.
    expect(api.pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/') && !p.caminho.includes('preferencias'))).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('vazio', async ({ page }, info) => {
  await abrir(page, { largura: 390, respostas: { 'GET /painel/treinando-agora': { corpo: { itens: [] } } } });
  await expect(page.getByText('Ninguém treinando agora.')).toBeVisible();
  await page.screenshot({ path: info.outputPath('vazio.png') });
});

test('erro na primeira carga não mostra lista', async ({ page }) => {
  await abrir(page, { largura: 1280, respostas: { 'GET /painel/treinando-agora': erroApi(500, 'Falhou.') } });
  await expect(page.getByText(/não carregou|Não foi possível|Falhou/).first()).toBeVisible();
  await expect(page.getByText('Ana Fictícia')).toHaveCount(0);
});

test('API fora: o último dado fica com o aviso até a próxima resposta boa', async ({ page }) => {
  let fora = false;
  await abrir(page, { largura: 1280, respostas: {
    'GET /painel/treinando-agora': (_pedido, rota) => rota.fulfill(fora
      ? { status: 503, contentType: 'application/json', body: '{}' }
      : { status: 200, contentType: 'application/json', body: JSON.stringify(LISTA) }),
  } });
  const aviso = page.getByText('Sem conexão: mostrando o último dado recebido.');
  await expect(page.getByText('2 alunos treinando')).toBeVisible();
  fora = true;
  await page.clock.runFor(31_000);
  await expect(aviso).toBeVisible();
  await page.clock.runFor(30_000);
  await expect(aviso).toBeVisible();
  await expect(page.getByText('Ana Fictícia')).toBeVisible();
  fora = false;
  await page.clock.runFor(31_000);
  await expect(aviso).toHaveCount(0);
});

test('consulta de 30 em 30 segundos só com o Início à vista', async ({ page }) => {
  const api = await abrir(page, { largura: 1280 });
  await expect(page.getByText('2 alunos treinando')).toBeVisible();
  const primeiras = consultas(api);
  await page.clock.runFor(31_000);
  await expect.poll(() => consultas(api)).toBeGreaterThan(primeiras);
  await page.getByRole('link', { name: /^Alunos/ }).first().click();
  await expect(page).toHaveURL(/\/treinador\/alunos/);
  const aoSair = consultas(api);
  await page.clock.runFor(95_000);
  expect(consultas(api)).toBe(aoSair);
});
