import { expect, test, type Page } from '@playwright/test';

import type { PainelTreinador, PrimeirosPassosDaApi } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { historicoAssentado } from './historico';

/**
 * Teste grátis em curso (PR 2 de `docs/planos/teste-gratis-avisos-e-fim.md`): o cartão do Início (dias, data, barra, primeiros
 * passos, alunos e planos; a etiqueta do canto some ali) e a janela dos 2 dias e do último dia, liberada pelo servidor uma vez
 * por dia e só numa tela livre. API simulada e dados fictícios.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000e1';
const FIM = Date.parse('2026-12-22T03:00:00Z');
const DIA = 86_400_000;
/** Prazo com `restam` milissegundos para o fim, pela hora do servidor. */
const prazo = (restam: number) => ({ terminaEm: new Date(FIM).toISOString(), servidorEm: new Date(FIM - restam).toISOString() });

const PERMISSOES = [...new Set([
  ...PERMISSOES_TREINADOR, 'PAINEL_VER', 'CONTA_LER', 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR',
])];
const ADMINISTRADOR = { perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true }, permissoes: PERMISSOES };

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 1, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 3,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
  alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
};
const NO_MEIO: PrimeirosPassosDaApi = { feitos: ['ALUNO', 'TREINO'], dispensado: false, alunoId: ALUNO_ID, plano: null };
const CONSUMO = {
  planoNome: 'Teste grátis', versaoDireitos: 1, direitosConfirmadosEm: null, consultadoEm: '2026-12-15T12:00:00Z',
  itens: [{ codigo: 'alunos_ativos', nome: 'Alunos ativos', usado: 3, limite: 10, disponivel: 7, unidade: 'unidade', estado: 'NORMAL' }],
};

interface Cenario {
  restam?: number;
  passos?: PrimeirosPassosDaApi;
  eu?: Parameters<typeof sessao>[2];
  extra?: RespostasApi;
  caminho?: string;
  tema?: 'CLARO' | 'ESCURO';
}

/** `avisos`: quantas vezes a janela foi pedida ao servidor; ele libera só a primeira do dia. */
async function abrir(page: Page, { restam = 5 * DIA, passos = NO_MEIO, eu = ADMINISTRADOR, extra, caminho = '/treinador', tema = 'ESCURO' }: Cenario = {}) {
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, tema] as const);
  const avisos = { pedidos: 0 };
  const falsa = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { ...eu, prazoTeste: prazo(restam) })),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /agenda/agendas': { corpo: [] },
    'GET /agenda/compromissos': { corpo: [] },
    'GET /alunos': { corpo: { itens: [], total: 0, pagina: 0, tamanho: 20 } },
    'GET /primeiros-passos': { corpo: passos },
    'GET /minha-conta': erroApi(404, 'Conta ainda indisponível.'),
    'GET /minha-conta/consumo': { corpo: CONSUMO },
    'GET /minha-conta/planos': { corpo: [] },
    'GET /minha-conta/resumo': { corpo: { alunos: 8, equipe: 1, treinos: 14, dietas: 6 } },
    'POST /minha-conta/aviso-do-teste': (_p, route) => json(route, { mostrar: ++avisos.pedidos === 1 }),
    ...extra,
  });
  await page.goto(caminho);
  return { ...falsa, avisos };
}

const cartao = (page: Page) => page.getByTestId('cartao-do-teste');
const tarja = (page: Page) => page.getByTestId('rodape-teste-gratis');
const janela = (page: Page, nome: string) => page.getByRole('dialog', { name: nome });
const DOIS_DIAS = 'Faltam 2 dias do seu teste';
const ULTIMO_DIA = 'Hoje é o último dia do seu teste';

const captura = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
};
async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

test('o cartão é o guia do Início no teste; a etiqueta do canto fica nas outras telas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page);
  await expect(page.getByRole('heading', { name: 'Teste grátis · faltam 5 dias', level: 2 })).toBeVisible();
  await expect(page.getByText('até 21/12')).toBeVisible();
  await expect(cartao(page).getByRole('progressbar', { name: 'Dias restantes' })).toBeVisible();
  await expect(cartao(page).getByText('3 de 10 alunos do teste')).toBeVisible();
  const itens = cartao(page).getByRole('list', { name: 'Primeiros passos' }).getByRole('listitem');
  await expect(itens).toHaveCount(4);
  await expect(itens.nth(0).getByRole('img', { name: 'Feito' })).toBeVisible();
  await expect(itens.nth(0).getByRole('button')).toHaveCount(0);
  await expect(itens.nth(2).getByRole('button', { name: 'Montar uma dieta' })).toBeVisible();
  // Um guia só: o bloco dos Primeiros passos não aparece; as pendências do dia continuam no Próximo passo.
  await expect(page.getByTestId('primeiros-passos')).toHaveCount(0);
  await expect(page.getByText('Próximo passo', { exact: true })).toBeVisible();
  await expect(tarja(page)).toHaveCount(0);

  // Teclado: o passo abre a ficha na aba certa.
  await itens.nth(2).getByRole('button').press('Enter');
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=planos`));
  await expect(tarja(page)).toBeVisible();
  await page.goBack();
  await cartao(page).getByRole('button', { name: 'Ver planos' }).click();
  await expect(page).toHaveURL(/\/treinador\/minha-conta/);
  expect(errosDaPagina).toEqual([]);
});

test('o primeiro dia diz 7; o relógio do aparelho errado não muda nada', async ({ page }) => {
  await page.clock.setSystemTime(new Date('2031-05-01T12:00:00Z'));
  const { avisos } = await abrir(page, { restam: 7 * DIA });
  await expect(page.getByRole('heading', { name: 'Teste grátis · faltam 7 dias' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(avisos.pedidos).toBe(0);
});

test('sem aluno nenhum, o Próximo passo não repete o passo do cartão; a Ajuda aponta para o cartão', async ({ page }) => {
  await abrir(page, {
    passos: { ...NO_MEIO, feitos: [], alunoId: null },
    extra: { 'GET /painel': { corpo: { ...PAINEL, alunosAtivos: 0, atualizacoesParaRevisar: 0 } } },
  });
  await expect(cartao(page).getByRole('button', { name: 'Cadastrar o primeiro aluno' })).toBeVisible();
  await expect(page.getByText('Próximo passo', { exact: true })).toHaveCount(0);
  await page.goto('/treinador/ajuda');
  await expect(page.getByText('os primeiros passos estão no cartão Teste grátis', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mostrar no Início de novo' })).toHaveCount(0);
});

test('tudo feito: a lista some; passo sem permissão não aparece; consulta que falha não derruba o cartão', async ({ page }) => {
  await abrir(page, { passos: { ...NO_MEIO, feitos: ['ALUNO', 'TREINO', 'DIETA', 'ACESSO'] } });
  await expect(cartao(page).getByRole('button', { name: 'Ver planos' })).toBeVisible();
  await expect(cartao(page).getByRole('list')).toHaveCount(0);

  await abrir(page, { eu: { ...ADMINISTRADOR, permissoes: PERMISSOES.filter((p) => p !== 'DIETA_ALTERAR') } });
  await expect(cartao(page).getByRole('listitem')).toHaveCount(3);
  await expect(cartao(page).getByText('Montar uma dieta')).toHaveCount(0);

  await abrir(page, { extra: { 'GET /primeiros-passos': erroApi(500, 'Inesperado.'), 'GET /minha-conta/consumo': erroApi(500, 'Inesperado.') } });
  await expect(cartao(page).getByRole('button', { name: 'Ver planos' })).toBeVisible();
  await expect(cartao(page).getByRole('listitem')).toHaveCount(0);
  await expect(cartao(page).getByText(/alunos do teste/)).toHaveCount(0);
});

test('sem CONTA_LER não há cartão nem janela', async ({ page }) => {
  const { avisos } = await abrir(page, { restam: DIA, eu: { permissoes: PERMISSOES.filter((p) => p !== 'CONTA_LER') } });
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  await expect(cartao(page)).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(avisos.pedidos).toBe(0);
});

test('quem consulta a conta sem ser administrador vê o cartão, não a janela', async ({ page }) => {
  const { avisos } = await abrir(page, { restam: DIA, eu: { ...ADMINISTRADOR, perfil: { id: 'p-fin', nome: 'Financeiro', acessoTotal: false } } });
  await expect(page.getByRole('heading', { name: 'Teste grátis · último dia' })).toBeVisible();
  await expect(cartao(page).getByRole('button', { name: 'Ver planos' })).toBeVisible();
  expect(avisos.pedidos).toBe(0);
});

test('a janela dos 2 dias diz até quando vai, fecha e não volta', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { avisos, errosDaPagina } = await abrir(page, { restam: 2 * DIA });
  const dialogo = janela(page, DOIS_DIAS);
  await expect(dialogo.getByText('Vai até 21/12')).toBeVisible();
  await expect(dialogo.getByText('No dia 22 o acesso fecha')).toBeVisible();
  await expect(dialogo.getByText('Seus 8 alunos, treinos e dietas ficam guardados')).toBeVisible();
  await expect(dialogo.getByText('Sua equipe e seus alunos também ficam sem acesso')).toBeVisible();
  await dialogo.getByRole('button', { name: 'Agora não' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await historicoAssentado(page);
  await page.reload();
  await expect(cartao(page)).toBeVisible();
  await expect.poll(() => avisos.pedidos).toBe(2);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('no formulário a janela espera; abre na próxima tela livre e leva aos planos', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { avisos } = await abrir(page, { restam: DIA, caminho: '/treinador/alunos/novo' });
  await page.getByLabel('Nome', { exact: false }).first().fill('Aluno Fictício');
  expect(avisos.pedidos).toBe(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('link', { name: 'Início' }).first().click();
  const sair = page.getByRole('button', { name: 'Sair sem salvar' });
  if (await sair.isVisible()) await sair.click();
  await janela(page, ULTIMO_DIA).getByRole('button', { name: 'Escolher plano' }).click();
  await expect(page).toHaveURL(/\/treinador\/minha-conta/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a virada do dia com o app aberto passa de 3 para 2 dias e abre a janela', async ({ page }) => {
  const { avisos } = await abrir(page, { restam: 2 * DIA + 8_000 });
  await expect(page.getByRole('heading', { name: 'Teste grátis · faltam 3 dias' })).toBeVisible();
  expect(avisos.pedidos).toBe(0);
  await expect(janela(page, DOIS_DIAS)).toBeVisible({ timeout: 20_000 });
});

test('assinou com o app aberto: cartão, etiqueta e janela somem', async ({ page }) => {
  let pago = false;
  await fixarHoje(page);
  const base = await sessao(page, TREINADOR, { ...ADMINISTRADOR, prazoTeste: prazo(5 * DIA) });
  const eu = (base['GET /eu'] as { corpo: Record<string, unknown> }).corpo;
  await abrir(page, { extra: { 'GET /eu': (_p, route) => json(route, pago ? { ...eu, prazoTeste: undefined } : eu) } });
  await expect(cartao(page)).toBeVisible();
  pago = true;
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  await expect(cartao(page)).toHaveCount(0);
  await expect(tarja(page)).toHaveCount(0);
});

for (const largura of [390, 1280, 1440, 1920]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`cartão e janela em ${largura}px, ${tema.toLowerCase()}`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura < 600 ? 844 : 900 });
      await abrir(page, { restam: 2 * DIA, tema });
      await expect(janela(page, DOIS_DIAS).getByText('Seus 8 alunos', { exact: false })).toBeVisible();
      await semRolagemHorizontal(page);
      await page.waitForTimeout(500);
      await captura(page, `janela-${largura}-${tema.toLowerCase()}`);
      await janela(page, DOIS_DIAS).getByRole('button', { name: 'Agora não' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(cartao(page)).toBeVisible();
      await semRolagemHorizontal(page);
      await page.waitForTimeout(500);
      await captura(page, `cartao-${largura}-${tema.toLowerCase()}`);
    });
  }
}
