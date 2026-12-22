import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe, Receita, Refeicao } from '../src/api/tipos';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/*
 * "Trazer pronto" da dieta com texto colado (11/12; janela única em 22/12): o texto passa pela conferência (dúvidas primeiro) e
 * só "Trazer para o editor" mexe no RASCUNHO, com Desfazer; nada é salvo antes. Quem só vê não tem o botão. Dados
 * fictícios, API simulada.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000004c1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000004c2';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000004c3';
const ARROZ_ID = 'f0000000-0000-4000-8000-0000000004c4';
// Endereços do editor num lugar só (a frente das rotas de 11/12 leva o editor para `/:id/editar`).
const EDITOR_DA_DIETA = `/treinador/dietas/${PLANO_ID}/editar`;
const EDITOR_DO_MODELO = `/treinador/planejamento/modelo/${MODELO_ID}/editar`;

const ARROZ: Alimento = {
  id: ARROZ_ID, nome: 'Arroz fictício', baseQuantidade: 100, baseUnidade: 'g', kcal: 130, proteina: 2.5, carboidrato: 28, gordura: 0.3,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null,
};

const TEXTO = [
  'Refeição 1 – Café da manhã (07:00)',
  '2 ovos fictícios',
  '1 colher de sopa de azeite fictício',
  '',
  'Almoço 12h30',
  'Arroz fictício – 150g',
  'Frango fictício 120 g',
  'Ou: Peixe fictício 150 g',
  '',
  'Lanche da tarde',
  '1 fruta fictícia (90 g)',
].join('\n');

const item = (uid: string, nome: string): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal: 100, proteina: 1, carboidrato: 1, gordura: 1, manual: true });
const refeicao = (uid: string, nome: string, itens: ItemDieta[]): Refeicao =>
  ({ uid, nome, horario: null, observacao: null, modoDePreparo: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }] });
const conteudo = (refeicoes: Refeicao[]): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null,
  refeicoes, variacoes: [], suplementacao: [], ergogenicos: null,
});

const detalhe = (refeicoes: Refeicao[]): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: null, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo(refeicoes),
  versoes: [],
} as unknown as PlanoDetalhe<ConteudoDieta>);

async function abrirDieta(page: Page, { largura = 1280, refeicoes = [] as Refeicao[], permissoes = ['DIETA_LER', 'DIETA_ALTERAR'], apelidos = [] as { tipo: string; termoOriginal: string; valorMapeado: string }[] } = {}) {
  await page.setViewportSize({ width: largura, height: largura >= 1280 ? 900 : 844 });
  const base = detalhe(refeicoes);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...permissoes] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [ARROZ] },
    'GET /importacoes/assistidas/apelidos': { corpo: apelidos.map((a, i) => ({ id: `ap-${i}`, ...a, referenciaId: null, criadoEm: '2026-12-01T12:00:00Z' })) },
    'POST /importacoes/assistidas/apelidos': { status: 204 },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: base },
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: (pedido, route) => route.fulfill({ json: {
      ...base, rascunho: (pedido.corpo as { conteudo: ConteudoDieta }).conteudo, plano: { ...base.plano, versao: base.plano.versao + 1 },
    } }),
  });
  await page.goto(EDITOR_DA_DIETA);
  return api;
}

const titulo = (page: Page) => page.getByTestId('titulo-das-refeicoes');
const colar = (page: Page) => page.getByRole('button', { name: 'Trazer pronto', exact: true }).first();
const folhaDeColar = (page: Page) => page.getByRole('dialog', { name: 'Trazer dieta pronta' });
const itensLidos = (page: Page) => folhaDeColar(page).getByTestId('item-da-conferencia');
/** Cola o texto e passa à conferência. */
async function conferir(page: Page, texto: string) {
  await colar(page).click();
  const folha = folhaDeColar(page);
  await folha.getByRole('textbox', { name: 'Texto da dieta', exact: true }).fill(texto);
  await folha.getByRole('button', { name: 'Conferir', exact: true }).click();
  return folha;
}
async function trazer(page: Page) {
  await folhaDeColar(page).getByRole('button', { name: 'Continuar', exact: true }).click();
  await folhaDeColar(page).getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
}
// Gravações do plano (o `POST /auth/refresh` da sessão não conta).
const enviados = (api: Awaited<ReturnType<typeof simularApi>>) => api.pedidos.filter((p) => p.metodo === 'PUT');

for (const largura of [390, 1280]) {
  test(`colar a dieta, ver a prévia, trazer para o rascunho (plano vazio) e desfazer (${largura}px)`, async ({ page }, testInfo) => {
    const api = await abrirDieta(page, { largura });
    await expect(titulo(page)).toContainText('0 refeições');
    await colar(page).click();
    const folha = folhaDeColar(page);
    await expect(folha.getByRole('button', { name: 'Conferir', exact: true })).toBeDisabled();
    await folha.getByRole('textbox', { name: 'Texto da dieta', exact: true }).fill(TEXTO);
    await folha.getByRole('button', { name: 'Conferir', exact: true }).click();

    // A conferência mostra o que foi entendido antes de mexer em qualquer coisa: as dúvidas primeiro, em âmbar.
    await expect(folha.getByRole('heading', { name: 'Achamos 3 refeições · 5 alimentos', exact: true })).toBeVisible();
    await expect(itensLidos(page)).toHaveCount(5);
    const duvidas = folha.getByTestId('duvidas');
    await expect(duvidas.getByRole('heading', { name: '4 itens para confirmar', exact: true })).toBeVisible();
    await expect(duvidas.getByText('Fora da biblioteca', { exact: true })).toHaveCount(4);
    await expect(duvidas.getByRole('group', { name: 'azeite fictício', exact: true })).toContainText('Sem quantidade');
    await expect(duvidas.getByRole('group', { name: 'azeite fictício', exact: true })).toContainText('Café da manhã · 07:00');
    await expect(duvidas.getByRole('group', { name: 'Frango fictício', exact: true })).toContainText('ou Peixe fictício 150 g');
    const reconhecido = folha.getByTestId('grupo-reconhecido');
    await expect(reconhecido).toHaveCount(1);
    await expect(reconhecido).toContainText('Almoço · 12:30');
    await expect(reconhecido.getByRole('textbox', { name: 'Quantidade' })).toHaveValue('150');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`colar-dieta-previa-${largura}.png`), fullPage: true });
    expect(enviados(api)).toEqual([]);
    await expect(titulo(page)).toContainText('0 refeições');

    await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(folha.getByRole('heading', { name: '3 refeições · 5 alimentos', exact: true })).toBeVisible();
    await expect(folha.getByText('4 alimentos ainda têm dúvida: dá para acertar no editor.', { exact: true })).toBeVisible();
    await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
    await expect(folha).toHaveCount(0);
    await expect(titulo(page)).toContainText('3 refeições');
    await expect(titulo(page)).toContainText('5 itens');
    await expect(page.getByText('Almoço').first()).toBeVisible();

    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(titulo(page)).toContainText('0 refeições');
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('plano com alimentos: as refeições entram no fim', async ({ page }) => {
  const api = await abrirDieta(page, { refeicoes: [refeicao('r1', 'Café antigo', [item('i1', 'Pão antigo')])] });
  await expect(titulo(page)).toContainText('1 refeição');
  const folha = await conferir(page, 'Jantar\nArroz fictício 100 g');
  await expect(itensLidos(page)).toHaveCount(1);
  await expect(folha.getByTestId('duvidas')).toHaveCount(0);
  await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(folha.getByText('As refeições entram no fim das que já existem.', { exact: true })).toBeVisible();
  await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
  await expect(titulo(page)).toContainText('2 refeições');
  await expect(page.getByText('Café antigo').first()).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('modelo de dieta: o botão está lá e traz para o rascunho do modelo, que só salva quando mandar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let modelo: Receita = { id: MODELO_ID, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Modelo fictício', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: conteudo([]) };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [ARROZ] },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': (_p, route) => json(route, []),
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${MODELO_ID}/conteudo`]: (p, route) => { modelo = { ...modelo, ...(p.corpo as Receita), versao: modelo.versao + 1 }; return json(route, modelo); },
  });
  await page.goto(EDITOR_DO_MODELO);
  await conferir(page, TEXTO);
  await trazer(page);
  await expect(titulo(page)).toContainText('3 refeições');
  expect(enviados(api)).toEqual([]);
  await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
  await expect.poll(() => enviados(api).length).toBe(1);
  const salvo = (modelo.conteudo as ConteudoDieta).refeicoes;
  expect(salvo.map((r) => [r.nome, r.horario])).toEqual([['Café da manhã', '07:00'], ['Almoço', '12:30'], ['Lanche da tarde', null]]);
  expect(salvo[1].opcoes[0].itens.map((i) => [i.nome, i.alimentoId, i.quantidade])).toEqual([['Arroz fictício', ARROZ_ID, 150], ['Frango fictício', null, 120]]);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem permissão de alterar: quem só vê a dieta não tem o botão', async ({ page }) => {
  await abrirDieta(page, { refeicoes: [refeicao('r1', 'Café antigo', [item('i1', 'Pão antigo')])], permissoes: ['DIETA_LER'] });
  await expect(page.getByRole('button', { name: 'Ver como o aluno', exact: true })).toBeVisible();
  await expect(colar(page)).toHaveCount(0);
});

test('sem permissão de alterar: quem só vê o modelo de dieta não tem o botão', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const modelo: Receita = { id: MODELO_ID, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Modelo fictício', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: conteudo([refeicao('r1', 'Café antigo', [item('i1', 'Pão antigo')])]) };
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': (_p, route) => json(route, []),
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(EDITOR_DO_MODELO);
  await expect(page.getByRole('button', { name: 'Ver como o aluno', exact: true })).toBeVisible();
  await expect(colar(page)).toHaveCount(0);
});

// Dicionário da consultoria (A1 do bloco 7): o termo ensinado antes já vem ligado e o corrigido na hora é lembrado.
test('termo que a consultoria já ensinou vem ligado à biblioteca, sem dúvida', async ({ page }) => {
  const api = await abrirDieta(page, { apelidos: [{ tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'Arroz da casa', valorMapeado: 'Arroz fictício' }] });
  const folha = await conferir(page, 'Almoço\nArroz da casa 150 g');
  await expect(itensLidos(page)).toHaveCount(1);
  await expect(itensLidos(page)).toContainText('Arroz fictício');
  await expect(itensLidos(page)).toContainText('No texto: “Arroz da casa”');
  await expect(folha.getByTestId('duvidas')).toHaveCount(0);
  expect(api.naoTratadas).toEqual([]);
});

test('escolher na biblioteca um alimento em dúvida: liga na hora e, ao trazer, ensina o termo à consultoria só com o termo e o nome da biblioteca', async ({ page }) => {
  const api = await abrirDieta(page);
  const folha = await conferir(page, 'Almoço\nArroz da casa 150 g');
  await expect(folha.getByText('Fora da biblioteca', { exact: true })).toHaveCount(1);
  await folha.getByRole('button', { name: 'Escolher da biblioteca: Arroz da casa' }).click();
  const escolha = page.getByRole('dialog', { name: 'Escolher alimento' });
  await escolha.getByRole('searchbox').or(escolha.getByRole('textbox')).first().fill('Arroz');
  await escolha.getByText('Arroz fictício').first().click();
  await expect(folha.getByRole('heading', { name: 'Dúvidas resolvidas', exact: true })).toBeVisible();
  await expect(folha.getByRole('switch', { name: /Lembrar para as próximas vezes/ })).toBeChecked();
  await trazer(page);
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/importacoes/assistidas/apelidos')).length).toBe(1);
  const ensino = api.pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/importacoes/assistidas/apelidos'));
  expect(ensino?.corpo).toEqual({ tipo: 'ALIMENTO_NAO_RECONHECIDO', termoOriginal: 'Arroz da casa', valorMapeado: 'Arroz fictício' });
  expect(api.errosDaPagina).toEqual([]);
});
