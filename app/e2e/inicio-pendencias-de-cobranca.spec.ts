import { expect, test, type Page } from '@playwright/test';

import type { LembretesDaCobranca, PaginaInadimplentes, PendenciaDeCobranca, PendenciasDeCobranca } from '../src/api/financeiroTipos';
import type { PainelTreinador } from '../src/api/tipos';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { PAINEL_COM_DADOS } from './financeiro-falso';

/**
 * Início do treinador: pendências de cobrança no "Próximo passo" (plano `docs/planos/inadimplencia.md`, passos 1 e 3).
 * "Cobrar <nome> pelo WhatsApp" depois do último lembrete (a mensagem só é buscada no toque) e "<nome> está com o pagamento
 * atrasado" (abre a ficha). Sem valor em dinheiro no texto; falha da busca esconde só estas pendências. Dados fictícios.
 */
const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 3,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0,
  sessoesConcluidas7Dias: 0,
};
const INADIMPLENTES: PaginaInadimplentes = { itens: [], total: 2, cobrancas: 2, valorTotalCentavos: 30_000, pagina: 0 };
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c1';
const COBRANCA_ID = 'c0000000-0000-4000-8000-0000000000c1';

const pendencia = (extra: Partial<PendenciaDeCobranca> = {}): PendenciaDeCobranca => ({
  tipo: 'SEM_PAGAMENTO_APOS_LEMBRETE', alunoId: ALUNO_ID, alunoNome: 'Ana Fictícia Souza', cobrancaId: COBRANCA_ID, diasDeAtraso: 12,
  ultimoLembreteEm: '2026-10-10T12:00:00Z', ...extra,
});
const pendencias = (...itens: PendenciaDeCobranca[]): { corpo: PendenciasDeCobranca } => ({ corpo: { itens, total: itens.length } });
const lembretes = (telefone: string | null): { corpo: LembretesDaCobranca } => ({
  corpo: { itens: [], whatsapp: { telefone, mensagem: 'Olá! Sua mensalidade venceu. Qualquer dúvida, fale comigo.' }, motivoSemWhatsapp: null, alunoDesligou: false, paraResponsavel: false },
});

// Todas as fontes do resumo acessíveis: assim "Tudo em dia" e "Não foi possível conferir tudo" dependem só das cobranças.
const SEM_FINANCEIRO = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'TREINO_LER', 'REGISTRO_LER'];
const COM_FINANCEIRO = [...SEM_FINANCEIRO, 'FINANCEIRO_LER'];
const passo = (page: Page) => page.getByTestId('proximo-passo');

async function abrir(page: Page, respostas: RespostasApi, permissoes = COM_FINANCEIRO, painel = PAINEL) {
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, pagamentosHabilitados: true })),
    'GET /painel': { corpo: painel },
    'GET /financeiro/painel': { corpo: PAINEL_COM_DADOS },
    'GET /financeiro/inadimplentes/por-aluno': { corpo: INADIMPLENTES },
    ...respostas,
  });
}

for (const largura of [390, 1280]) {
  test(`sem pagamento depois do último lembrete: "Cobrar pelo WhatsApp" abre o wa.me com a mensagem pronta (${largura}px)`, async ({ page, context }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // O WhatsApp abre fora do app: a página de teste responde no lugar do wa.me (nada sai da máquina).
    await context.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>WhatsApp</title>' }));
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, {
      // O mais atrasado vem primeiro mesmo fora de ordem na resposta.
      'GET /financeiro/pendencias-de-cobranca': pendencias(pendencia({ tipo: 'ATRASO', alunoNome: 'Bruno Exemplo', alunoId: 'a2', cobrancaId: 'c2', diasDeAtraso: 4 }), pendencia()),
      'GET /cobrancas/{id}/lembretes': lembretes('(45) 99999-8888'),
    });
    await page.goto('/treinador');
    await expect(passo(page).getByText('Cobrar Ana pelo WhatsApp (venceu há 12 dias).')).toBeVisible();
    await expect(passo(page)).not.toContainText('R$');
    // O filtro "Meus" (padrão de quem não tem acesso total) vai na busca; a mensagem só é buscada no toque.
    expect(pedidos.some((p) => p.caminho === '/financeiro/pendencias-de-cobranca' && p.busca.get('meus') === 'true')).toBe(true);
    expect(pedidos.some((p) => p.caminho.endsWith('/lembretes'))).toBe(false);

    const [popup] = await Promise.all([page.waitForEvent('popup'), passo(page).getByRole('button', { name: 'Abrir WhatsApp' }).click()]);
    await popup.waitForLoadState();
    const url = new URL(popup.url());
    expect(url.origin + url.pathname).toBe('https://wa.me/5545999998888');
    expect(url.searchParams.get('text')).toContain('Sua mensalidade venceu');
    await popup.close();
    expect(pedidos.filter((p) => p.caminho === `/cobrancas/${COBRANCA_ID}/lembretes`)).toHaveLength(1);
    expect(naoTratadas.filter((r) => r.includes('pendencias-de-cobranca') || r.includes('/lembretes'))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('sem telefone: o aviso diz o porquê e nenhuma página nova abre', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, {
    'GET /financeiro/pendencias-de-cobranca': pendencias(pendencia()),
    'GET /cobrancas/{id}/lembretes': lembretes(null),
  });
  await page.goto('/treinador');
  await passo(page).getByRole('button', { name: 'Abrir WhatsApp' }).click();
  await expect(page.getByText('O aluno não tem telefone no cadastro.')).toBeVisible();
  expect(context.pages()).toHaveLength(1);
  expect(errosDaPagina).toEqual([]);
});

test('atraso acima do limite: "Ver ficha" abre a ficha do aluno na aba do plano contratado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const { pedidos } = await abrir(page, { 'GET /financeiro/pendencias-de-cobranca': pendencias(pendencia({ tipo: 'ATRASO', diasDeAtraso: 1 })) });
  await page.goto('/treinador');
  await expect(passo(page).getByText('Ana está com o pagamento atrasado há 1 dia.')).toBeVisible();
  await expect(passo(page)).not.toContainText('R$');
  await passo(page).getByRole('button', { name: 'Ver ficha' }).click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=ficha$`));
  expect(pedidos.some((p) => p.caminho.endsWith('/lembretes'))).toBe(false);
});

test('a busca das pendências falhou: só elas somem; o Início e o bloco Financeiro continuam', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, { 'GET /financeiro/pendencias-de-cobranca': erroApi(500, 'Erro inesperado.') });
  await page.goto('/treinador');
  await expect(passo(page)).toContainText('Não foi possível conferir tudo.');
  await expect(passo(page)).not.toContainText('Cobrar');
  await expect(passo(page).getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Cobranças vencidas: R\$\s300,00, 2 cobranças$/ })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('com Financeiro e nenhuma pendência de cobrança o Início continua "em dia"', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, { 'GET /financeiro/pendencias-de-cobranca': pendencias() });
  await page.goto('/treinador');
  await expect(passo(page)).toContainText('Tudo em dia por aqui.');
});

test('sem FINANCEIRO_LER a rota nem é chamada e o Início fica "em dia"', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos } = await abrir(page, { 'GET /financeiro/pendencias-de-cobranca': pendencias(pendencia()) }, SEM_FINANCEIRO);
  await page.goto('/treinador');
  await expect(passo(page)).toContainText('Tudo em dia por aqui.');
  expect(pedidos.some((p) => p.caminho === '/financeiro/pendencias-de-cobranca')).toBe(false);
});

test('uma pendência mais urgente (atualização para revisar) vem antes da cobrança', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page, { 'GET /financeiro/pendencias-de-cobranca': pendencias(pendencia()) },
    COM_FINANCEIRO, { ...PAINEL, atualizacoesParaRevisar: 2 });
  await page.goto('/treinador');
  await expect(passo(page).getByText('2 atualizações chegaram para revisar.')).toBeVisible();
  await expect(passo(page)).not.toContainText('Cobrar');
});
