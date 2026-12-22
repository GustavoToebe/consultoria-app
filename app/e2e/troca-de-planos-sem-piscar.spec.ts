import { expect, test, type Page } from '@playwright/test';

import type { PlanoDetalhe, PlanoResumo, TipoPlano } from '../src/api/tipos';
import { json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { ALUNO_ID, PASTA, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';
import { DIETA, MOBILIDADE, TREINO } from './sem-faixa-vazia/dados-b/planejamento';

/**
 * Troca entre os editores do aluno sem piscar (pedido de 11/12, `docs/planos/troca-de-planos-e-configuracao-11-12.md`): o
 * cabeçalho e o seletor "Treino · Dieta · Mobilidade" são o MESMO elemento antes e depois da troca (a moldura não desmonta),
 * as opções têm a mesma largura, a segunda troca abre do cache sem esqueleto, salvar atualiza o selo do seletor e o da Folha
 * da pasta, e sair da conta apaga o cache. Ao lado do título não há avatar (sem presença de outra pessoa). Só dados fictícios.
 */

const CAMINHO: Record<TipoPlano, string> = { treino: '/treinador/treinos', dieta: '/treinador/dietas', mobilidade: '/treinador/mobilidades' };
const PREFIXO: Record<TipoPlano, string> = { treino: 'planos-treino', dieta: 'planos-dieta', mobilidade: 'planos-mobilidade' };
const CONTEUDO: Record<TipoPlano, unknown> = { treino: TREINO, dieta: DIETA, mobilidade: MOBILIDADE };
const H1: Record<TipoPlano, string> = { treino: 'Treino de Aluno fictício 07', dieta: 'Dieta de Aluno fictício 07', mobilidade: 'Mobilidade de Aluno fictício 07' };

const resumo = (id: string, titulo: string, extra: Partial<PlanoResumo> = {}): PlanoResumo => ({
  id, alunoId: ALUNO_ID, pastaId: PASTA.id, titulo, inicio: PASTA.inicio, fim: PASTA.fim, ativo: false,
  versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1, ...extra,
});
const detalhe = (tipo: TipoPlano, p: PlanoResumo): PlanoDetalhe<unknown> => ({
  plano: p, rascunho: CONTEUDO[tipo], versoes: p.versaoPublicada ? [{ id: `v-${p.id}`, numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }] : [],
});
const T1 = resumo('p1000000-0000-4000-8000-0000000000e1', 'Treino da pasta');
const D1 = resumo('p1000000-0000-4000-8000-0000000000e2', 'Dieta da pasta', { ativo: true, versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z' });
const M1 = resumo('p1000000-0000-4000-8000-0000000000e3', 'Mobilidade da pasta');
const ID: Record<TipoPlano, string> = { treino: T1.id, dieta: D1.id, mobilidade: M1.id };

/** O "servidor": as listas e o detalhe de cada plano saem do estado atual (o salvar o muda). */
function rotasDosPlanos(planos: Record<TipoPlano, PlanoResumo>): RespostasApi {
  const rotas: RespostasApi = {};
  for (const tipo of ['treino', 'dieta', 'mobilidade'] as const) {
    rotas[`GET /alunos/${ALUNO_ID}/${PREFIXO[tipo]}`] = (_p, route) => json(route, [planos[tipo]]);
    rotas[`GET /${PREFIXO[tipo]}/${planos[tipo].id}`] = (_p, route) => json(route, detalhe(tipo, planos[tipo]));
  }
  return rotas;
}

async function abrir(page: Page, tipo: TipoPlano, { largura = 1280, extra = {} as RespostasApi, planos = { treino: T1, dieta: D1, mobilidade: M1 } } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const sessaoFalsa = await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] });
  // O "Entrar" de novo (teste do sair) devolve a mesma sessão do treinador fictício.
  const api = await simularApi(page, {
    ...sessaoFalsa, 'POST /auth/login': sessaoFalsa['POST /auth/refresh'], ...PAINEL_BASE, ...ROTAS_DOS_EDITORES, ...rotasDosPlanos(planos), ...extra,
  });
  await page.goto(`${CAMINHO[tipo]}/${ID[tipo]}/editar`);
  await pronto(page, tipo);
  return { api };
}

const seletor = (page: Page) => page.getByRole('tablist', { name: 'Planos desta pasta' });
const aba = (page: Page, nome: RegExp) => seletor(page).getByRole('tab', { name: nome });
const ABA: Record<TipoPlano, RegExp> = { treino: /^Treino/, dieta: /^Dieta/, mobilidade: /^Mobilidade/ };

/** O editor do tipo aberto e pronto para usar (título e o "Salvar rascunho"). */
async function pronto(page: Page, tipo: TipoPlano) {
  await expect(page).toHaveURL(new RegExp(`${CAMINHO[tipo]}/${ID[tipo]}/editar$`));
  await expect(page.getByRole('heading', { level: 1, name: H1[tipo] })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar rascunho' }).first()).toBeVisible();
  await expect(aba(page, ABA[tipo])).toHaveAttribute('aria-selected', 'true');
}

/** Marca (propriedade no nó do DOM) o título e o seletor: depois da troca, a marca só continua se o nó é o mesmo. */
async function marcar(page: Page) {
  await page.getByRole('heading', { level: 1 }).evaluate((el) => { (el as unknown as { marca: string }).marca = 'h1'; });
  await seletor(page).evaluate((el) => { (el as unknown as { marca: string }).marca = 'seletor'; });
}
async function mesmosElementos(page: Page) {
  expect(await page.getByRole('heading', { level: 1 }).evaluate((el) => (el as unknown as { marca?: string }).marca)).toBe('h1');
  expect(await seletor(page).evaluate((el) => (el as unknown as { marca?: string }).marca)).toBe('seletor');
}
const largurasDasOpcoes = async (page: Page) => Promise.all((await seletor(page).getByRole('tab').all()).map(async (t) => Math.round((await t.boundingBox())!.width)));

/** Ao lado do título não há avatar: nem foto nem iniciais, e a foto do aluno nem é pedida. */
async function semAvatar(page: Page, api: { pedidos: { caminho: string }[] }) {
  // A foto (`Foto de perfil de …`) ou as iniciais do aluno fictício ("AF") / "?" quando sem nome.
  await expect(page.getByRole('img', { name: /^Foto de perfil/ })).toHaveCount(0);
  await expect(page.getByText(/^(AF|\?)$/)).toHaveCount(0);
  expect(api.pedidos.some((p) => p.caminho.endsWith('/foto-perfil'))).toBe(false);
}

/** Liga um vigia: se algum esqueleto (`role=progressbar`) aparecer depois disto, a página guarda. */
async function vigiarEsqueleto(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { esqueleto: boolean };
    w.esqueleto = false;
    new MutationObserver(() => { if (document.querySelector('[role="progressbar"]')) w.esqueleto = true; }).observe(document.body, { childList: true, subtree: true });
  });
}
const viuEsqueleto = (page: Page) => page.evaluate(() => (window as unknown as { esqueleto: boolean }).esqueleto);

for (const largura of [390, 1280]) {
  test(`troca entre os três: cabeçalho e seletor são o mesmo elemento, larguras fixas, sem avatar e a 2ª volta sem esqueleto (${largura}px)`, async ({ page }) => {
    const { api } = await abrir(page, 'treino', { largura });
    await marcar(page);
    const larguras = await largurasDasOpcoes(page);
    await semAvatar(page, api);
    for (const tipo of ['dieta', 'mobilidade', 'treino'] as const) {
      await aba(page, ABA[tipo]).click();
      await pronto(page, tipo);
      await mesmosElementos(page);
      expect(await largurasDasOpcoes(page)).toEqual(larguras);
      await semAvatar(page, api);
    }
    // Segunda volta: tudo no cache da sessão, a troca abre na hora (sem esqueleto) e não pede de novo o aluno.
    const doAluno = () => api.pedidos.filter((p) => p.caminho === `/alunos/${ALUNO_ID}`).length;
    const antes = doAluno();
    await vigiarEsqueleto(page);
    for (const tipo of ['dieta', 'mobilidade', 'treino'] as const) {
      await aba(page, ABA[tipo]).click();
      await pronto(page, tipo);
    }
    expect(await viuEsqueleto(page)).toBe(false);
    expect(doAluno()).toBe(antes);
    await mesmosElementos(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('salvar atualiza o selo do seletor (também depois de trocar) e o da Folha da pasta (1280px)', async ({ page }) => {
  const planos = { treino: T1, dieta: D1, mobilidade: M1 };
  const { api } = await abrir(page, 'dieta', {
    planos,
    extra: {
      // A ficha do aluno, onde a Folha da pasta abre (dados fictícios).
      [`GET /alunos/${ALUNO_ID}`]: { corpo: {
        id: ALUNO_ID, nome: 'Aluno fictício 07', email: 'aluno07@exemplo.invalid', telefone: null, objetivo: null, ativo: true, temAcesso: true,
        conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false, emailDeAcesso: 'aluno07@exemplo.invalid', aguardandoPrimeiroAcesso: false,
      } },
      [`GET /alunos/${ALUNO_ID}/pastas/vigente`]: { corpo: { pasta: PASTA } },
      [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
      [`PUT /planos-dieta/${D1.id}/rascunho`]: (p, route) => {
        planos.dieta = { ...planos.dieta, titulo: (p.corpo as { titulo: string }).titulo, rascunhoAlteradoDepoisDePublicar: true, versao: 2 };
        return json(route, detalhe('dieta', planos.dieta));
      },
    },
  });
  await expect(aba(page, ABA.dieta)).toHaveAccessibleName('Dieta, Publicado');
  await expect(aba(page, ABA.dieta).getByTestId('ponto-publicado')).toBeVisible();
  await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Dieta da pasta (editada)');
  await page.getByRole('button', { name: 'Salvar rascunho' }).first().click();
  await expect(page.getByTestId('selo-de-estado')).toContainText('Rascunho salvo');
  await expect(aba(page, ABA.dieta)).toHaveAccessibleName('Dieta, Alterações não publicadas');
  await expect(aba(page, ABA.dieta).getByTestId('ponto-rascunho')).toBeVisible();
  // O seletor não desmonta: na troca para o treino, o selo da dieta continua o novo (o cache foi atualizado ao salvar).
  await aba(page, ABA.treino).click();
  await pronto(page, 'treino');
  await expect(aba(page, ABA.dieta)).toHaveAccessibleName('Dieta, Alterações não publicadas');
  // A Folha da pasta (pela trilha) mostra o mesmo estado.
  await page.getByRole('navigation', { name: 'Trilha' }).getByRole('link', { name: /^Pasta / }).click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}`));
  const folha = page.getByRole('dialog', { name: /^Pasta / });
  await expect(folha).toBeVisible();
  await folha.getByRole('tab', { name: /^Dieta/ }).click();
  await expect(folha.getByText('Alterações não publicadas').first()).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('sair da conta apaga o cache: de volta ao editor, o aluno e o plano são pedidos de novo (1280px)', async ({ page }) => {
  const { api } = await abrir(page, 'treino', {
    extra: { 'POST /auth/logout': { status: 204 } },
  });
  await aba(page, ABA.dieta).click();
  await pronto(page, 'dieta');
  const pedidosDe = (caminho: string) => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho === caminho).length;
  // Com o cache vivo, voltar ao treino não pede o aluno de novo.
  const alunoAntes = pedidosDe(`/alunos/${ALUNO_ID}`);
  await aba(page, ABA.treino).click();
  await pronto(page, 'treino');
  expect(pedidosDe(`/alunos/${ALUNO_ID}`)).toBe(alunoAntes);

  await page.getByRole('menubar').getByRole('button', { name: /^Conta de / }).click();
  await page.getByRole('menu', { name: 'Conta' }).getByRole('menuitem', { name: 'Sair' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/entrar$/);
  // Entra de novo pelo formulário (a página não recarrega: a memória do app é a mesma).
  await page.getByLabel('E-mail').fill(TREINADOR.email);
  await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-1');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).not.toHaveURL(/\/entrar$/);
  const aluno = pedidosDe(`/alunos/${ALUNO_ID}`);
  const plano = pedidosDe(`/planos-treino/${T1.id}`);
  // Volta ao editor pelo histórico do navegador (sem recarregar).
  await page.evaluate((url) => { history.pushState(null, '', url); dispatchEvent(new PopStateEvent('popstate')); }, `${CAMINHO.treino}/${T1.id}/editar`);
  await pronto(page, 'treino');
  expect(pedidosDe(`/alunos/${ALUNO_ID}`)).toBeGreaterThan(aluno);
  expect(pedidosDe(`/planos-treino/${T1.id}`)).toBeGreaterThan(plano);
  expect(api.errosDaPagina).toEqual([]);
});
