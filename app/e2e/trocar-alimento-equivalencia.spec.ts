import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi, json } from './api-falsa';
import { caixaParada } from './layoutEstavel';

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

async function abrir(page: Page, largura = 1280, altura = 1000) {
  await page.setViewportSize({ width: largura, height: altura });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'],
    })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': (pedido, route) => json(route, pedido.busca.get('tipo') === 'SUPLEMENTO' ? [] : BIBLIOTECA),
    'GET /alimentos/fatores': { corpo: [] },
    'GET /alimentos/similares': { corpo: [] },
    'GET /catalogo/alimentos/similares': { corpo: [] },
    'GET /catalogo/alimentos': { corpo: { itens: [], total: 0 } },
    'GET /catalogo/alimentos/grupos': { corpo: [] },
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
  await expect(batata).toContainText('370 g');
  await expect(batata).toContainText('192 kcal');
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
  // 19/12: o alimento de hoje não entra na lista; ele fica no topo, em "No lugar de".
  const noLugarDe = folha.getByRole('group', { name: 'Item que será trocado' });
  await expect(noLugarDe).toContainText(ARROZ.nome);
  await expect(folha.getByRole('option', { name: new RegExp(`^${ARROZ.nome},`) })).toHaveCount(0);
  // Fechando, o item da dieta continua o arroz, sem nada a salvar.
  await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(page.getByRole('button', { name: new RegExp(`^${ARROZ.nome}, quantidade`) })).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(`^${BATATA.nome}, quantidade`) })).toHaveCount(0);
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
  await criar.getByRole('button', { name: /^Grupo na lista de compras: / }).click();
  await page.getByRole('option', { name: 'Gorduras e óleos', exact: true }).click();

  await expect(criar.getByText('Não dá para igualar a proteína com este alimento.')).toBeVisible();
  const salvar = criar.getByRole('button', { name: 'Salvar na biblioteca' });
  await expect(salvar).toBeDisabled();
  await criar.getByRole('textbox', { name: 'Proteína (g)' }).fill('1');
  await expect(salvar).toBeEnabled();
  expect(api.pedidos.filter((pedido) => pedido.metodo === 'POST' && pedido.caminho === '/alimentos')).toEqual([]);
});

// 17/12: topo fixo (cartão de referência e "Manter"), chips com "Limpar filtros" uma vez só, painel em uma coluna e dicas na janela.
for (const [largura, altura] of [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440], [390, 844]] as const) {
  test(`topo, filtros e painel da troca cabem em ${largura} px`, async ({ page }) => {
    await abrir(page, largura, altura);
    const folha = page.getByRole('dialog', { name: 'Trocar alimento' });
    await expect(folha.getByText('No lugar de:')).toBeVisible();
    await expect(folha.getByText(/^Arroz fictício, tipo 1, cozido$/).first()).toBeVisible();
    await expect(folha.getByText('150 g · 192 kcal · P 4 · C 42 · G 0')).toBeVisible();
    await expect(folha.getByRole('radiogroup', { name: 'Manter' })).toBeVisible();
    // A abertura já filtra pelo macro predominante do item: "Limpar filtros" é um só, na barra dos chips (não no cabeçalho do painel).
    await expect(folha.getByText('Filtrando:')).toBeVisible();
    await expect(folha.getByRole('button', { name: /^Limpar filtros/ })).toHaveCount(1);
    // Sem rolagem horizontal na janela nem na folha.
    // Com `poll`: o painel ao lado entra deslizando da direita (180 ms) e no meio do caminho passa uns px da borda.
    await expect.poll(async () => Math.max(...await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]') as HTMLElement;
      return [document.documentElement.scrollWidth - document.documentElement.clientWidth, d.scrollWidth - d.clientWidth];
    }))).toBeLessThanOrEqual(1);
    // A dica do "Manter" abre dentro da janela, com as três regras.
    await folha.getByRole('button', { name: 'Como funciona o Manter' }).click();
    const dica = page.getByText('A quantidade é recalculada para manter o que você escolheu.').last();
    await expect(dica).toBeVisible();
    await expect(page.getByText('Mais de 10 g de diferença: vermelho se sobe, verde se desce.').last()).toBeVisible();
    await expect(page.getByText('Cru e cozido têm pesos diferentes.').last()).toBeVisible();
    const caixa = (await caixaParada(dica))!;
    expect(caixa.x).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
    expect(caixa.y + caixa.height).toBeLessThanOrEqual(altura);
    await page.keyboard.press('Escape');
    // Painel ao lado (a partir de 1440): grupo em uma coluna e nome sem quebra.
    if (largura >= 1440) {
      const painel = page.getByRole('region', { name: 'Filtros de alimentos' });
      await expect(painel).toBeVisible();
      const grupo = painel.getByRole('group', { name: 'Grupo do alimento' });
      for (const nome of ['Verduras, hortaliças e derivados', 'Cereais e derivados']) {
        const caixaDoNome = (await caixaParada(grupo.getByText(nome, { exact: true })))!;
        // Uma linha tem ~29 px (14 px de fonte + 4 de folga em cima e embaixo); duas passariam de 48.
        expect(caixaDoNome.height).toBeLessThan(40);
      }
      const colunas = new Set(await grupo.getByRole('checkbox').evaluateAll((nos) => nos.map((n) => Math.round(n.getBoundingClientRect().left))));
      expect(colunas.size).toBe(1);
    }
    expect(await folha.getByText(/^\d+ alimentos?$/).count()).toBe(1);
  });
}
