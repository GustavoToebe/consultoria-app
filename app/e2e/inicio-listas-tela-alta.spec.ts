import { expect, test, type Page } from '@playwright/test';

import type { TelaSemRegistro } from '../src/api/semRegistro';
import type { Inadimplente, PaginaInadimplentes } from '../src/api/financeiroTipos';
import type { AtualizacaoDaLista, PainelTreinador, PaginaDeAtualizacoes, RecordesDaSemana } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { PAINEL_COM_DADOS } from './financeiro-falso';

/**
 * Listas com nomes dentro dos blocos do Início na tela alta e larga (D7 de `docs/planos/sem-faixa-vazia-por-dentro-08-12.md`,
 * 08/12): em 3440×1440 "Para revisar", "Sem registro", "A renovar" e "Com cobrança vencida" mostram os primeiros nomes, com teto
 * e "Ver todos (N)"; em 1920×1080 nada muda (D6) e o pedido novo (`/atualizacoes/pagina`) nem sai. Só dados fictícios; relógio
 * em 19/10/2026.
 */

const idDe = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const nome = (n: number) => `Pessoa Fictícia ${String(n).padStart(2, '0')}`;

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 14, atualizacoesAtrasadas: 2, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 3, alunosAtivos: 40,
  alunosSemRegistro: Array.from({ length: 20 }, (_, i) => ({ id: idDe(100 + i), nome: nome(100 + i), ultimoRegistro: '2026-10-05' })),
  ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 2, pastasParaRenovar: [200, 201].map((n, i) => ({ pasta: { id: `pa${n}`, titulo: 'Pasta de outubro' }, aluno: { id: idDe(n), nome: nome(n) }, fim: `2026-10-2${i + 1}` })),
  alunosSemPastaComPeriodo: 1, alunosSemRegistroTotal: 31, alunosSemAcesso: 0, alunosInativos: 2, sessoesConcluidas7Dias: 12,
};
const PARA_REVISAR: PaginaDeAtualizacoes = {
  total: 14,
  itens: Array.from({ length: 14 }, (_, i): AtualizacaoDaLista => ({
    id: `at${i + 1}`, pastaId: `pp${i + 1}`, alunoId: idDe(300 + i), nomeAluno: nome(300 + i), dataAtualizacao: '2026-10-12',
    fase: 'ENVIADA', diasParaData: 0, diasDeAtraso: 0, atrasoAte: null,
  })),
};
const devedor = (n: number, dias: number): Inadimplente => ({
  alunoId: idDe(n), alunoNome: nome(n), totalCentavos: 31_000, cobrancasEmAberto: 1, maiorAtrasoDias: dias, cobrancaMaisAntigaId: `c${n}`, ultimoLembreteEm: null,
});
const INADIMPLENTES: PaginaInadimplentes = { itens: [devedor(400, 44), devedor(401, 9)], total: 2, cobrancas: 2, valorTotalCentavos: 62_000, pagina: 0 };
// A lista do bloco "Sem registro" vem da rota da tela (14/12): a lista inteira, mais dias primeiro.
const SEM_REGISTRO: TelaSemRegistro = {
  dias: 7, total: 31, voltaram: [], avisosEnviados7Dias: 0, mensagem: 'Oi, {primeiro_nome}!',
  itens: Array.from({ length: 31 }, (_, i) => ({
    id: idDe(100 + i), nome: nome(100 + i), ultimoRegistro: '2026-10-05', ultimaSessao: null, planoDesde: null, dias: 14, avisoEnviadoEm: null,
    telefone: null, pasta: null, responsavel: null, tags: [], motivo: 'PAROU' as const,
  })),
};
const RECORDES: RecordesDaSemana = { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] };
const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'REGISTRO_LER', 'TREINO_LER', 'FINANCEIRO_LER'];

async function abrir(page: Page, largura: number, altura: number, opcoes: { permissoes?: string[]; extra?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: opcoes.permissoes ?? TODAS, pagamentosHabilitados: true, retornoHabilitado: true })),
    'GET /painel': { corpo: PAINEL },
    'GET /painel/sem-registro': { corpo: SEM_REGISTRO },
    'GET /recordes/semana': { corpo: RECORDES },
    'GET /trocas-de-exercicio/pendentes': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, trocas: [] } },
    'GET /financeiro/painel': { corpo: PAINEL_COM_DADOS },
    'GET /financeiro/inadimplentes/por-aluno': { corpo: INADIMPLENTES },
    'GET /financeiro/pendencias-de-cobranca': { corpo: { itens: [], total: 0 } },
    'GET /alunos/aniversariantes': { corpo: [] },
    'GET /atualizacoes/pagina': { corpo: PARA_REVISAR },
    ...opcoes.extra,
  });
  await page.goto('/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  return api;
}

const lista = (page: Page, rotulo: string) => page.getByRole('list', { name: rotulo });
const pedidosDeRevisar = (api: Awaited<ReturnType<typeof abrir>>) => api.pedidos.filter((p) => p.caminho.endsWith('/atualizacoes/pagina'));

test('3440×1440: os quatro blocos listam os nomes, com teto e "Ver todos"', async ({ page }) => {
  const api = await abrir(page, 3440, 1440);
  const revisar = lista(page, 'Para revisar');
  await expect(revisar.getByRole('link')).toHaveCount(8);
  await expect(revisar.getByRole('link').first()).toHaveAccessibleName(`${nome(300)}, atualização de 12/10. Abrir a revisão`);
  await expect(lista(page, 'Alunos sem registro').getByRole('link')).toHaveCount(8);
  await expect(lista(page, 'A renovar em 7 dias').getByRole('link')).toHaveCount(2);
  const vencidas = lista(page, 'Com cobrança vencida');
  await expect(vencidas.getByRole('link')).toHaveCount(2);
  await expect(vencidas.getByText('44 dias')).toBeVisible();
  // Sem valor por aluno na lista (o cartão mostra o total).
  await expect(vencidas.getByText(/R\$/)).toHaveCount(0);
  // Cabe tudo: sem "Ver todos". Sobra: o total da API.
  await expect(page.getByRole('button', { name: 'Ver todos (2): A renovar em 7 dias' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ver todos (14): Para revisar' })).toBeVisible();
  // O padrão do membro é Meus: a lista vem do mesmo escopo do bloco.
  expect(pedidosDeRevisar(api).at(-1)?.busca.get('situacao')).toBe('PARA_REVISAR');
  expect(pedidosDeRevisar(api).at(-1)?.busca.get('meus')).toBe('true');
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/inicio-listas-3440x1440.png` });

  // A linha de "Para revisar" abre a revisão, na fila certa.
  await revisar.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/treinador\/atualizacoes\/at1\?situacao=PARA_REVISAR&meus=true$/);
  await page.goBack();

  // "Ver todos" de Sem registro (no bloco próprio desde 14/12) leva à tela "Sem registro", no escopo do bloco.
  await page.getByRole('button', { name: 'Ver todos sem registro (31)' }).click();
  await expect(page).toHaveURL(/\/treinador\/sem-registro\?meus=true$/);
});

test('3440×1440: o Todos do bloco pede a lista de todos', async ({ page }) => {
  const api = await abrir(page, 3440, 1440);
  await expect(lista(page, 'Para revisar').getByRole('link')).toHaveCount(8);
  await page.getByRole('button', { name: /^Filtro de Atualizações: mostrando só os meus alunos/ }).click();
  await expect.poll(() => pedidosDeRevisar(api).some((p) => p.busca.get('meus') === 'false')).toBe(true);
  await expect(page.getByRole('button', { name: 'Ver todos (14): Para revisar' })).toBeVisible();
});

test('3440×1440: "Para revisar" que falha não derruba o bloco', async ({ page }) => {
  await abrir(page, 3440, 1440, { extra: { 'GET /atualizacoes/pagina': erroApi(500, 'Erro.') } });
  await expect(page.getByText('A lista não carregou.')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Atualizações para revisar: 14/ })).toBeVisible();
  await expect(lista(page, 'Alunos sem registro').getByRole('link')).toHaveCount(8);
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/inicio-listas-3440x1440-erro.png` });
});

test('3440×1440: sem permissão das atualizações, o pedido da lista não sai', async ({ page }) => {
  const api = await abrir(page, 3440, 1440, { permissoes: TODAS.filter((p) => p !== 'ATUALIZACAO_LER') });
  await expect(lista(page, 'Alunos sem registro').getByRole('link')).toHaveCount(8);
  await expect(lista(page, 'Para revisar')).toHaveCount(0);
  expect(pedidosDeRevisar(api)).toEqual([]);
});

for (const [largura, altura] of [[1920, 1080], [2560, 1080], [390, 844]] as const) {
  test(`${largura}×${altura}: o Início fica como estava (só contagens) e o pedido da lista não sai`, async ({ page }) => {
    const api = await abrir(page, largura, altura);
    await expect(page.getByRole('link', { name: /^Atualizações para revisar: 14/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Alunos sem registro há 7 dias: 31/ })).toBeVisible();
    for (const rotulo of ['Para revisar', 'A renovar em 7 dias', 'Com cobrança vencida']) await expect(lista(page, rotulo)).toHaveCount(0);
    // O bloco "Sem registro" (14/12) mostra os nomes em qualquer tela, no teto do tamanho Médio (5).
    await expect(lista(page, 'Alunos sem registro').getByRole('link')).toHaveCount(5);
    expect(pedidosDeRevisar(api)).toEqual([]);
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/inicio-listas-${largura}x${altura}.png` });
  });
}
