import { expect, test, type Page } from '@playwright/test';

import type { PainelDaSatisfacao } from '../src/api/satisfacao';
import type { PainelTreinador } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Bloco "Satisfação" do Início do treinador (passo 6 de `docs/planos/pesquisa-de-satisfacao-nps.md`): dois cartões dos
 * últimos 30 dias ("Precisam de atenção" e "Respostas"), da consultoria toda (sem funil Todos/Meus), cada um abrindo a tela da
 * Satisfação já no período e no filtro certos. Existe só com `PAINEL_VER` e `SATISFACAO_LER`; sem elas nada é consultado.
 * Dados fictícios; relógio em segunda, 19/10/2026 (30 dias: 20/09 a 19/10).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 7,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0,
  sessoesConcluidas7Dias: 6,
};

const SATISFACAO: PainelDaSatisfacao = {
  totalRespostas: 7, nps: 43, promotores: 4, neutros: 2, detratores: 1, convidados: 10, respondidos: 7, taxaDeResposta: 0.7,
  comAtencao: 2, poucasRespostas: false, areas: [],
};

async function preparar(page: Page, o: { largura: number; ler: boolean; painel?: PainelDaSatisfacao }) {
  await page.setViewportSize({ width: o.largura, height: o.largura < 768 ? 844 : 900 });
  await fixarHoje(page);
  const buscas: string[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...(o.ler ? ['SATISFACAO_LER'] : [])] })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0 }, abertas: 0, todas: 0, retornosAtrasados: 0, retornosHoje: 0 } },
    'GET /alunos/aniversariantes': { corpo: [] },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /trocas-de-exercicio/pendentes': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, trocas: [] } },
    'GET /satisfacao/painel': (p, route) => {
      buscas.push(p.busca.toString());
      return json(route, o.painel ?? SATISFACAO);
    },
  });
  return { ...api, buscas };
}

const titulo = (page: Page) => page.getByRole('heading', { name: 'Satisfação', level: 2 });

for (const largura of [390, 1280]) {
  test(`com SATISFACAO_LER: bloco no fim, 30 dias, dois cartões sem funil, e o toque abre a tela no filtro (${largura}px)`, async ({ page }) => {
    const api = await preparar(page, { largura, ler: true });
    await page.goto('/treinador');
    await expect(titulo(page)).toBeVisible();
    // Espera: logo depois da medida os blocos ainda podem trocar de coluna (a ordem do DOM acompanha).
    await expect(page.getByRole('heading', { level: 2 }).last()).toHaveText('Satisfação');
    await expect(page.getByText('Últimos 30 dias', { exact: true })).toBeVisible();
    // Da consultoria toda: a consulta vai com os 30 dias e sem `meus`.
    await expect.poll(() => api.buscas).toEqual(['de=2026-09-20&ate=2026-10-19']);

    const atencao = page.getByRole('link', { name: 'Avaliações que precisam de atenção: 2' });
    await expect(atencao).toBeVisible();
    await expect(page.getByRole('link', { name: 'Respostas da pesquisa de satisfação: 7' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // Sem nome de aluno nem texto livre no bloco.
    await expect(page.getByText(/Fictíci/)).toHaveCount(0);

    await atencao.click();
    await page.waitForURL(/\/treinador\/satisfacao\?periodo=30&filtro=ATENCAO$/);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('sem SATISFACAO_LER o bloco nem existe e nada é consultado', async ({ page }) => {
  const api = await preparar(page, { largura: 1280, ler: false });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Alunos', level: 2 })).toBeVisible();
  await expect(titulo(page)).toHaveCount(0);
  expect(api.buscas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('zero respostas: o bloco mostra 0 e 0 e continua levando à tela', async ({ page }) => {
  await preparar(page, { largura: 390, ler: true, painel: { ...SATISFACAO, totalRespostas: 0, nps: null, comAtencao: 0, poucasRespostas: true } });
  await page.goto('/treinador');
  await expect(page.getByRole('link', { name: 'Avaliações que precisam de atenção: 0' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Respostas da pesquisa de satisfação: 0' })).toBeVisible();
});
