import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';
import { RESOLUCOES } from './sem-faixa-vazia/base';
import { medirFaixasInternas } from './sem-faixa-vazia/faixas';

/**
 * Escolher alimento no padrão do "Escolher exercício" (pedido do Gustavo, 14/12; `docs/planos/escolher-alimento-modal-14-12.md`):
 * Adicionar, Trocar e Adicionar substituto pela mesma folha, com busca, chips "Filtrando", painel de filtros com contagens
 * (ao lado em ≥ 1440, por cima de 1024 a 1439, "Filtros" na etapa abaixo), origem na linha, "Atual" no trocado, a abertura
 * filtrada pelo macro do item e, no substituto, a quantidade sugerida igual à que o substituto grava. Só dados fictícios.
 */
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

async function abrir(page: Page, largura: number, altura = 1000, tema?: 'ESCURO' | 'AREIA', biblioteca: Alimento[] = BIBLIOTECA, salvar = false) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify(tema ? { tema } : {})]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', ...(salvar ? ['BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] : [])] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: biblioteca },
    'GET /alimentos/similares': { corpo: [] },
    'GET /catalogo/alimentos/similares': { corpo: [] },
    'POST /alimentos': { corpo: alimento('f0000000-0000-4000-8000-0000000000ff', 'Pera fictícia', 85, 1, 10, 0,
      { grupo: 'Frutas', criadoNaMontagem: true }) },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /catalogo/alimentos': { corpo: { itens: [], total: 0 } },
    'GET /catalogo/alimentos/grupos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  await expect(linha(page, ARROZ.nome)).toBeVisible();
  if (await fechada.count()) await fechada.click();
  return api;
}

const linha = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}, (quantidade|falta a quantidade)`) });
const opcao = (page: Page, nome: string) => page.getByRole('option', { name: new RegExp(`^${nome},`) });
const nomesDasOpcoes = async (page: Page) => (await page.getByRole('option', { name: /, / }).allTextContents()).map((t) => BIBLIOTECA.find((a) => t.startsWith(a.nome))?.nome);
async function abrirAlimento(page: Page, nome: string) {
  await linha(page, nome).click();
  await expect(linha(page, nome)).toHaveAttribute('aria-expanded', 'true');
  return page.getByRole('region', { name: `Editando ${nome}` });
}
const painel = (page: Page) => page.getByRole('region', { name: 'Filtros de alimentos' });

test('alimento salvo na montagem reaparece na seleção sem recarregar a página', async ({ page }) => {
  await abrir(page, 1280, 1000, undefined, BIBLIOTECA, true);
  const novo = page.getByRole('button', { name: 'Novo alimento', exact: true });
  await novo.click();
  const folha = page.getByRole('dialog', { name: 'Escolher alimento' });
  await folha.getByRole('textbox', { name: 'Buscar alimento' }).fill('Pera fictícia');
  await folha.getByRole('option', { name: 'Criar “Pera fictícia”' }).click();
  const criar = page.getByRole('dialog', { name: 'Criar alimento' });
  await criar.getByRole('textbox', { name: 'Calorias (kcal)' }).fill('85');
  await criar.getByRole('textbox', { name: 'Proteína (g)' }).fill('1');
  await criar.getByRole('textbox', { name: 'Carboidrato (g)' }).fill('10');
  await criar.getByRole('textbox', { name: 'Gordura (g)' }).fill('0');
  await criar.getByRole('button', { name: /^Grupo na lista de compras: / }).click();
  await page.getByLabel('Buscar ou digitar um grupo').fill('Frutas');
  await page.getByRole('option', { name: 'Usar “Frutas”, Novo grupo' }).click();
  await criar.getByRole('button', { name: 'Salvar na biblioteca' }).click();
  await expect(linha(page, 'Pera fictícia')).toBeVisible();
  await novo.click();
  await expect(opcao(page, 'Pera fictícia').getByText('Criado na montagem')).toBeVisible();
});

test('montagem local de alimento mantém as calorias informadas e abre na quantidade', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('button', { name: 'Novo alimento', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Escolher alimento' });
  await folha.getByRole('textbox', { name: 'Buscar alimento' }).fill('Pera fictícia');
  await folha.getByRole('option', { name: 'Criar “Pera fictícia”' }).click();
  const criar = page.getByRole('dialog', { name: 'Criar alimento' });
  await criar.getByRole('textbox', { name: 'Calorias (kcal)' }).fill('85');
  await criar.getByRole('textbox', { name: 'Proteína (g)' }).fill('1');
  await criar.getByRole('textbox', { name: 'Carboidrato (g)' }).fill('10');
  await criar.getByRole('textbox', { name: 'Gordura (g)' }).fill('0');
  await criar.getByRole('button', { name: /^Grupo na lista de compras: / }).click();
  await page.getByLabel('Buscar ou digitar um grupo').fill('Frutas');
  await page.getByRole('option', { name: 'Usar “Frutas”, Novo grupo' }).click();
  await expect(criar.getByText('As calorias não batem com os macros. Confira.')).toBeVisible();
  await criar.getByRole('button', { name: 'Usar só nesta dieta' }).click();
  const editor = page.getByRole('region', { name: 'Editando Pera fictícia' });
  await expect(editor.getByRole('textbox', { name: 'Quantidade' })).toBeFocused();
  await expect(editor.getByRole('textbox', { name: /kcal/i })).toHaveValue('85');
});

test('adicionar alimento: lista com ícone, origem e macros; painel com contagens; filtrar e escolher', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  await page.getByRole('button', { name: 'Novo alimento', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Escolher alimento' });
  await expect(folha).toBeVisible();
  // Em ordem de nome (pt-BR, a vírgula não conta), sem filtro (adicionar não tem item atual).
  await expect(folha.getByRole('listbox', { name: 'Alimentos da biblioteca' })).toBeVisible();
  expect(await nomesDasOpcoes(page)).toEqual([ARROZ_CASA.nome, ARROZ.nome, AZEITE.nome, BATATA.nome, FRANGO.nome]);
  // A origem separa os quase iguais; o nome acessível também a diz.
  await expect(opcao(page, ARROZ.nome)).toHaveAccessibleName(`${ARROZ.nome}, TACO`);
  await expect(opcao(page, ARROZ_CASA.nome)).toHaveAccessibleName(`${ARROZ_CASA.nome}, Consultoria`);
  await expect(opcao(page, ARROZ.nome).getByText('TACO', { exact: true })).toBeVisible();
  await expect(opcao(page, ARROZ.nome).getByText('Por 100 g · 128 kcal', { exact: true })).toBeVisible();
  // A legenda dos macros fica no ⓘ, não solta no topo.
  await expect(folha.getByText(/P = proteína/)).toBeHidden();
  await expect(folha.getByRole('button', { name: 'Como ler a lista' })).toHaveAccessibleDescription(/P = proteína, C = carboidrato, G = gordura e Fibra/);

  // O painel ao lado (1920) com as contagens sobre a biblioteca inteira.
  await expect(painel(page).getByRole('checkbox', { name: 'Cereais e derivados, 2 alimentos' })).toBeVisible();
  await expect(painel(page).getByRole('checkbox', { name: 'TACO, 2 alimentos' })).toBeVisible();
  await expect(painel(page).getByRole('checkbox', { name: 'Consultoria, 2 alimentos' })).toBeVisible();
  await expect(painel(page).getByRole('checkbox', { name: 'Importado, 1 alimento' })).toBeVisible();
  await expect(painel(page).getByRole('checkbox', { name: 'Carboidrato, 3 alimentos' })).toBeVisible();
  await expect(painel(page).getByRole('checkbox', { name: 'Proteína, 1 alimento' })).toBeVisible();
  await expect(painel(page).getByRole('checkbox', { name: 'Gordura, 1 alimento' })).toBeVisible();

  await painel(page).getByRole('checkbox', { name: 'TACO, 2 alimentos' }).click();
  await expect(folha.getByRole('button', { name: 'Tirar filtro: Origem: TACO' })).toBeVisible();
  await expect.poll(() => nomesDasOpcoes(page)).toEqual([ARROZ.nome, BATATA.nome]);
  await painel(page).getByRole('radiogroup', { name: 'Medida caseira' }).getByRole('radio', { name: 'Com' }).click();
  await expect.poll(() => nomesDasOpcoes(page)).toEqual([ARROZ.nome]);
  await folha.getByRole('button', { name: 'Tirar filtro: Medida caseira: Com medida caseira' }).click();
  await painel(page).getByRole('radiogroup', { name: 'Fibra informada' }).getByRole('radio', { name: 'Sem' }).click();
  await expect.poll(() => nomesDasOpcoes(page)).toEqual([]);
  await expect(folha.getByText('Nenhum alimento com esses filtros.')).toBeVisible();
  await painel(page).getByRole('button', { name: 'Limpar filtros' }).click();
  await expect.poll(() => nomesDasOpcoes(page)).toHaveLength(5);

  // A busca pega cada palavra no nome ou no grupo.
  await folha.getByRole('textbox', { name: 'Buscar alimento' }).fill('arroz casa');
  await expect.poll(() => nomesDasOpcoes(page)).toEqual([ARROZ_CASA.nome]);
  // Tocar marca (31/12): a folha só fecha no "Adicionar", e a marca continua ao limpar a busca.
  await opcao(page, ARROZ_CASA.nome).click();
  await folha.getByRole('textbox', { name: 'Buscar alimento' }).fill('');
  await expect(opcao(page, ARROZ_CASA.nome)).toHaveAttribute('aria-selected', 'true');
  await opcao(page, AZEITE.nome).click();
  await expect(folha.getByText(`2 marcados: ${ARROZ_CASA.nome}, ${AZEITE.nome}`, { exact: true })).toBeVisible();
  await folha.getByRole('button', { name: 'Adicionar 2 alimentos', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(linha(page, ARROZ_CASA.nome)).toBeVisible();
  await expect(linha(page, AZEITE.nome)).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('trocar alimento: abre filtrado pelo macro do atual, sem o próprio alimento (nem na contagem); escolher troca', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const aberto = await abrirAlimento(page, ARROZ.nome);
  await aberto.getByRole('button', { name: `Trocar alimento: ${ARROZ.nome}` }).click();
  const folha = page.getByRole('dialog', { name: 'Trocar alimento' });
  await expect(folha.getByRole('button', { name: 'Tirar filtro: Macro predominante: Carboidrato' })).toBeVisible();
  // O próprio alimento do item não aparece (19/12): nem na lista nem na contagem.
  expect(await nomesDasOpcoes(page)).toEqual([ARROZ_CASA.nome, BATATA.nome]);
  await expect(folha.getByText('2 alimentos', { exact: true })).toBeVisible();

  // Tirar o chip mostra os outros macros (ainda sem o atual); escolher troca.
  await folha.getByRole('button', { name: 'Tirar filtro: Macro predominante: Carboidrato' }).click();
  await expect.poll(() => nomesDasOpcoes(page)).toHaveLength(4);
  expect(await nomesDasOpcoes(page)).not.toContain(ARROZ.nome);
  await opcao(page, FRANGO.nome).click();
  await expect(page.getByText(`“${ARROZ.nome}” trocado por “${FRANGO.nome}”.`)).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('adicionar substituto: Calorias por padrão, o Manter da troca, a quantidade sugerida igual à que é salva e "Mais parecido com o atual" por padrão', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const aberto = await abrirAlimento(page, ARROZ.nome);
  await aberto.getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` }).click();
  const folha = page.getByRole('dialog', { name: 'Adicionar substituto' });
  await expect(folha.getByRole('button', { name: 'Tirar filtro: Macro predominante: Carboidrato' })).toBeVisible();
  // O próprio item não aparece (19/12), e a ordem abre em "Mais parecido com o atual".
  expect(await nomesDasOpcoes(page)).toEqual([ARROZ_CASA.nome, BATATA.nome]);
  // A frase da quantidade sugerida fica no ⓘ, com a legenda.
  await expect(folha.getByText(/A quantidade sugerida mantém o que você escolhe/)).toBeHidden();
  await expect(folha.getByRole('button', { name: 'Como ler a lista' })).toHaveAccessibleDescription(/A quantidade sugerida mantém o que você escolhe em Manter \(Calorias, por padrão\)/);

  // O mesmo "Manter" da troca, em Calorias (padrão do substituto): a quantidade e o que sobra de kcal.
  const manter = folha.getByRole('radiogroup', { name: 'Manter' });
  await expect(manter.getByRole('radio', { name: 'Calorias', exact: true })).toBeChecked();
  // 150 g de arroz = 192 kcal; a batata (52 kcal por 100 g) pede 369,2 g → 370 g (192,4 kcal: sobra menos de 5). No cartão do
  // candidato, o mesmo do Trocar alimento (18/12): a quantidade em destaque e a diferença de calorias.
  await expect(opcao(page, BATATA.nome).getByText('370 g', { exact: true })).toBeVisible();
  await expect(opcao(page, BATATA.nome).getByText('≈ mesmas calorias', { exact: true })).toBeVisible();

  // Pelo carboidrato, a conta de antes.
  await manter.getByRole('radio', { name: 'Carboidrato', exact: true }).click();
  const daBatata = 355; // 42,2 g de carboidrato ÷ 11,9 por 100 g, no passo de 5 g
  await expect(opcao(page, BATATA.nome).getByText(`${daBatata} g`, { exact: true })).toBeVisible();
  await expect(opcao(page, ARROZ_CASA.nome).getByText('150 g', { exact: true })).toBeVisible();

  // "Mais parecido com o atual" (o padrão do substituto): sem o filtro, o mesmo macro primeiro e a kcal mais perto; "Nome" volta à ordem alfabética.
  await folha.getByRole('button', { name: 'Tirar filtro: Macro predominante: Carboidrato' }).click();
  await expect.poll(() => nomesDasOpcoes(page)).toEqual([ARROZ_CASA.nome, BATATA.nome, FRANGO.nome, AZEITE.nome]);
  await folha.getByRole('radiogroup', { name: 'Ordenar por' }).getByRole('radio', { name: 'Nome' }).click();
  await expect.poll(() => nomesDasOpcoes(page)).toEqual([ARROZ_CASA.nome, AZEITE.nome, BATATA.nome, FRANGO.nome]);

  // Marcar e adicionar (seleção múltipla, 18/12).
  await opcao(page, BATATA.nome).click();
  await folha.getByRole('button', { name: 'Adicionar 1 substituto' }).click();
  await expect(folha).toHaveCount(0);
  await expect(aberto.getByRole('textbox', { name: `Quantidade de ${BATATA.nome} (g)` })).toHaveValue(String(daBatata));
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('celular: o substituto com o "Manter" cabe na largura, sem rolagem horizontal', async ({ page }) => {
  for (const largura of [360, 390, 430]) {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, 844);
    const aberto = await abrirAlimento(page, ARROZ.nome);
    await aberto.getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` }).click();
    const folha = page.getByRole('dialog', { name: 'Adicionar substituto' });
    await expect(folha.getByRole('radiogroup', { name: 'Manter' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `página em ${largura}`).toBeLessThanOrEqual(0);
    expect(await folha.evaluate((el) => el.scrollWidth - el.clientWidth), `folha em ${largura}`).toBeLessThanOrEqual(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  }
});

test('celular: filtros pelo botão "Filtros" com a contagem, na etapa da folha', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 390, 844);
  const aberto = await abrirAlimento(page, ARROZ.nome);
  await aberto.getByRole('button', { name: `Trocar alimento: ${ARROZ.nome}` }).click();
  await expect(painel(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Filtros, 1 ligado' }).click();
  const etapa = page.getByRole('dialog', { name: 'Filtros de alimentos' });
  // As contagens do painel também sem o próprio alimento do item (19/12).
  await expect(etapa.getByRole('checkbox', { name: 'Carboidrato, 2 alimentos' })).toBeChecked();
  await etapa.getByRole('checkbox', { name: 'Proteína, 1 alimento' }).click();
  await etapa.getByRole('button', { name: 'Mostrar 3 alimentos' }).click();
  await expect(page.getByRole('dialog', { name: 'Trocar alimento' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filtros, 1 ligado' })).toBeVisible();
  await expect.poll(() => nomesDasOpcoes(page)).toEqual([ARROZ_CASA.nome, BATATA.nome, FRANGO.nome]);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const tema of ['ESCURO', 'AREIA'] as const) {
  test(`tema ${tema}: a folha abre com a lista e o painel`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, 1920, 1000, tema);
    await page.getByRole('button', { name: 'Novo alimento', exact: true }).click();
    await expect(opcao(page, ARROZ.nome)).toBeVisible();
    await expect(painel(page)).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// Teste-guarda "sem faixa vazia" com o modal aberto (a medida de `sem-faixa-vazia/faixas.ts` dentro da folha), com uma
// biblioteca longa de nomes curtos, quase toda de carboidrato: a lista enche a altura e uma coluna vazia ao lado dos nomes
// (entre eles e a quantidade sugerida) apareceria.
const LONGA = [...BIBLIOTECA, ...Array.from({ length: 30 }, (_, i) =>
  alimento(`f0000000-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`, `Pão ${i + 1}`, 250 + i, 8, 50, 2, { grupo: 'Cereais e derivados' }))];
for (const resolucao of RESOLUCOES) {
  for (const estado of ['novo alimento', 'substituto'] as const) {
    test(`sem faixa vazia com o modal aberto (${estado}) · ${resolucao.nome}`, async ({ page }) => {
      await abrir(page, resolucao.largura, resolucao.altura, undefined, LONGA);
      if (estado === 'novo alimento') await page.getByRole('button', { name: 'Novo alimento', exact: true }).click();
      else await (await abrirAlimento(page, ARROZ.nome)).getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` }).click();
      await expect(opcao(page, 'Pão 1')).toBeVisible();
      await page.waitForTimeout(400);
      const medida = await medirFaixasInternas(page, '[role="dialog"]');
      expect(medida, 'a folha não foi medida').not.toBeNull();
      expect(medida!.faixas, `faixas vazias em ${resolucao.nome}`).toEqual([]);
    });
  }
}
