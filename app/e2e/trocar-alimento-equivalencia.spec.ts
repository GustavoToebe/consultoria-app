import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi, json } from './api-falsa';

/** Troca e gravação por equivalência, exclusivamente com alimentos e aluno fictícios. */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000e1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000e2';

const alimento = (id: string, nome: string, kcal: number, p: number, c: number, g: number, extra: Partial<Alimento> = {}): Alimento =>
  ({ id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...extra });
const TACO = 'TACO 4ª ed. (2011), NEPA/UNICAMP';
const ARROZ = alimento('f0000000-0000-4000-8000-0000000000e3', 'Arroz fictício, tipo 1, cozido', 128, 2.5, 28.1, 0.2,
  { fonte: TACO, origem: 'CATALOGO', grupo: 'Cereais e derivados', fibra: 1.6, medidasCaseiras: [{ nome: 'concha', quantidade: 100 }] });
const ARROZ_CASA = alimento('f0000000-0000-4000-8000-0000000000e4', 'Arroz fictício branco da casa', 130, 2.7, 28, 0.3, { grupo: 'Cereais e derivados' });
const BATATA = alimento('f0000000-0000-4000-8000-0000000000e5', 'Batata fictícia cozida', 52, 1.2, 11.9, 0, { fonte: TACO, origem: 'CATALOGO', grupo: 'Verduras, hortaliças e derivados', fibra: 1.3 });
const FRANGO = alimento('f0000000-0000-4000-8000-0000000000e6', 'Frango fictício grelhado', 159, 32, 0, 2.5, { grupo: 'Carnes e derivados' });
const AZEITE = alimento('f0000000-0000-4000-8000-0000000000e7', 'Azeite fictício', 884, 0, 0, 100, { origem: 'IMPORTACAO', grupo: 'Gorduras e óleos' });
const BIBLIOTECA = [ARROZ, ARROZ_CASA, BATATA, FRANGO, AZEITE];

const item = (uid: string, a: Alimento, quantidade: number): ItemDieta => {
  const v = (x: number | null) => (x === null ? null : Math.round(x * quantidade / 10) / 10);
  return { uid, alimentoId: a.id, nome: a.nome, quantidade, unidade: 'g', kcal: v(a.kcal), proteina: v(a.proteina), carboidrato: v(a.carboidrato), gordura: v(a.gordura), manual: false };
};
const ITEM_ARROZ = item('arroz', ARROZ, 150);
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [ITEM_ARROZ, item('frango', FRANGO, 120)] }] }],
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000e8', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrir(page: Page) {
  await page.setViewportSize({ width: 1280, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'],
    })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': (pedido, route) => json(route, pedido.busca.get('tipo') === 'SUPLEMENTO' ? [] : BIBLIOTECA),
    'GET /alimentos/fatores': { corpo: [] },
    'GET /alimentos/similares': { corpo: [] },
    'GET /catalogo/alimentos': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: (pedido, route) => route.fulfill({ json: {
      ...DETALHE, rascunho: (pedido.corpo as { conteudo: ConteudoDieta }).conteudo,
      plano: { ...DETALHE.plano, versao: 2, rascunhoAlteradoDepoisDePublicar: true },
    } }),
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes')).toBeVisible();
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  if (await fechada.count()) await fechada.click();
  await page.getByRole('button', { name: new RegExp(`^${ARROZ.nome}, quantidade`) }).click();
  await page.getByRole('region', { name: `Editando ${ARROZ.nome}` })
    .getByRole('button', { name: `Trocar alimento: ${ARROZ.nome}` }).click();
  return api;
}

test('trocar mantendo calorias mostra quantidade equivalente e salva o rascunho', async ({ page }) => {
  const api = await abrir(page);
  const folha = page.getByRole('dialog', { name: 'Trocar alimento' });
  const manter = folha.getByRole('radiogroup', { name: 'Manter' });
  const calorias = manter.getByRole('radio', { name: 'Calorias', exact: true });
  await expect(calorias).toBeChecked();
  await manter.getByRole('radio', { name: 'Quantidade', exact: true }).click();
  await folha.getByRole('button', { name: 'Limpar filtros aplicados' }).click();
  const frango = folha.getByRole('option', { name: new RegExp(`^${FRANGO.nome},`) });
  const canais = (elemento: Element) => getComputedStyle(elemento).color.match(/\d+/g)!.map(Number);
  const [vermelhoSubida, verdeSubida] = await frango.getByText('P +44 g', { exact: true }).evaluate(canais);
  const [vermelhoQueda, verdeQueda] = await frango.getByText('C −42 g', { exact: true }).evaluate(canais);
  expect(vermelhoSubida).toBeGreaterThan(verdeSubida);
  expect(verdeQueda).toBeGreaterThan(vermelhoQueda);
  await calorias.click();
  // 150 g de arroz = 192 kcal. Batata a 52 kcal/100 g: 369,23 g → 370 g.
  const batata = folha.getByRole('option', { name: new RegExp(`^${BATATA.nome},`) });
  await expect(batata).toContainText('370 g · 192 kcal');
  await batata.click();
  await expect(folha).toHaveCount(0);
  await page.getByRole('button', { name: /^Salvar/ }).first().click();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBeGreaterThan(0);
  const enviado = api.pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo as { conteudo: ConteudoDieta };
  expect(enviado.conteudo.refeicoes[0].opcoes[0].itens[0]).toMatchObject({
    uid: ITEM_ARROZ.uid, alimentoId: BATATA.id, quantidade: 370, unidade: 'g', kcal: 192.4,
  });
  expect(enviado.conteudo.refeicoes[0].opcoes[0].itens[1]).toMatchObject({ alimentoId: FRANGO.id, quantidade: 120 });
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('candidato sem o nutriente não aplica a troca', async ({ page }) => {
  await abrir(page);
  const folha = page.getByRole('dialog', { name: 'Trocar alimento' });
  await folha.getByRole('radiogroup', { name: 'Manter' }).getByRole('radio', { name: 'Gordura', exact: true }).click();
  const batata = folha.getByRole('option', { name: new RegExp(`^${BATATA.nome},`) });
  await expect(batata).toContainText('Não dá para igualar a gordura com este alimento.');
  await batata.click();
  await expect(folha).toBeVisible();
  await expect(folha.getByRole('option', { name: new RegExp(`^${ARROZ.nome},.*atual$`) })).toBeVisible();
});

test('ao criar um alimento para a troca, avisa antes de salvar quando a equivalência é impossível', async ({ page }) => {
  const api = await abrir(page);
  const troca = page.getByRole('dialog', { name: 'Trocar alimento' });
  await troca.getByRole('radiogroup', { name: 'Manter' }).getByRole('radio', { name: 'Proteína', exact: true }).click();
  await troca.getByRole('textbox', { name: 'Buscar alimento' }).fill('Óleo fictício');
  await troca.getByRole('option', { name: /^Criar/ }).click();

  const criar = page.getByRole('dialog', { name: 'Criar alimento' });
  await criar.getByRole('textbox', { name: 'Calorias (kcal)' }).fill('900');
  await criar.getByRole('textbox', { name: 'Proteína (g)' }).fill('0');
  await criar.getByRole('textbox', { name: 'Carboidrato (g)' }).fill('0');
  await criar.getByRole('textbox', { name: 'Gordura (g)' }).fill('100');
  await criar.getByRole('textbox', { name: 'Grupo na lista de compras' }).fill('Gorduras e óleos');

  await expect(criar.getByText('Não dá para igualar a proteína com este alimento.')).toBeVisible();
  const salvar = criar.getByRole('button', { name: 'Salvar na biblioteca' });
  await expect(salvar).toBeDisabled();
  await criar.getByRole('textbox', { name: 'Proteína (g)' }).fill('1');
  await expect(salvar).toBeEnabled();
  expect(api.pedidos.filter((pedido) => pedido.metodo === 'POST' && pedido.caminho === '/alimentos')).toEqual([]);
});
