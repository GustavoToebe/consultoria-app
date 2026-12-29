import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi, json, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * "Criar alimento" reorganizado (pedido do Gustavo, 18/12; `docs/planos/criar-alimento-18-12.md`): explicação no topo,
 * base por 100 g / porção da embalagem / unidade, calorias em destaque, parecido com "Usar este", grupo novo, rodapé fixo
 * com o "Falta: …" e sem rolagem horizontal da folha em nenhuma largura. Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000c1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c2';

const alimento = (id: string, nome: string, kcal: number, p: number, c: number, g: number, extra: Partial<Alimento> = {}): Alimento =>
  ({ id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...extra });
const ARROZ = alimento('f0000000-0000-4000-8000-0000000000c3', 'Arroz fictício, tipo 1, cozido', 128, 2.5, 28.1, 0.2,
  { fonte: 'TACO 4ª ed. (2011), NEPA/UNICAMP', origem: 'CATALOGO', grupo: 'Cereais e derivados' });
const AVEIA = alimento('f0000000-0000-4000-8000-0000000000c4', 'Aveia fictícia em flocos', 394, 13.9, 66.6, 8.5, { fonte: 'TACO 4ª ed. (2011), NEPA/UNICAMP', origem: 'CATALOGO', grupo: 'Cereais e derivados' });
const item = (a: Alimento, quantidade: number): ItemDieta => ({
  uid: 'arroz', alimentoId: a.id, nome: a.nome, quantidade, unidade: 'g', kcal: 192, proteina: 3.8, carboidrato: 42.2, gordura: 0.3, manual: false,
});
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [item(ARROZ, 150)] }] }],
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000c5', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrirCriar(page: Page, largura: number, altura: number, nome = 'Granola fictícia', criar: RespostasApi[string] | null = null) {
  await page.setViewportSize({ width: largura, height: altura });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [ARROZ] },
    'GET /alimentos/similares': (pedido, route) => json(route, /^avei/i.test(pedido.busca.get('nome') ?? '') ? [AVEIA] : []),
    'GET /catalogo/alimentos/similares': { corpo: [] },
    'POST /alimentos': criar ?? ((pedido, route) => json(route, { ...(pedido.corpo as object), id: 'f0000000-0000-4000-8000-0000000000ff', origem: 'MANUAL', criadoNaMontagem: true })),
    'GET /alimentos/fatores': { corpo: [] },
    'GET /catalogo/alimentos': { corpo: { itens: [], total: 0 } },
    'GET /catalogo/alimentos/grupos': { corpo: ['Cereais e derivados', 'Frutas e derivados'] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByRole('button', { name: new RegExp(`^${ARROZ.nome}, quantidade`) })).toBeVisible();
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  if (await fechada.count()) await fechada.click();
  await page.getByRole('button', { name: 'Novo alimento', exact: true }).click();
  const escolha = page.getByRole('dialog', { name: 'Escolher alimento' });
  await escolha.getByRole('textbox', { name: 'Buscar alimento' }).fill(nome);
  await escolha.getByRole('option', { name: `Criar “${nome}”` }).click();
  const folha = page.getByRole('dialog', { name: 'Criar alimento' });
  await expect(folha).toBeVisible();
  return { api, folha };
}

const salvar = (folha: ReturnType<Page['getByRole']>) => folha.getByRole('button', { name: 'Salvar na biblioteca' });

for (const [largura, altura] of [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440], [360, 780], [390, 844], [430, 932]] as const) {
  test(`criar alimento em ${largura} px: sem rolagem horizontal, rodapé fixo à vista e o que falta`, async ({ page }) => {
    const { api, folha } = await abrirCriar(page, largura, altura);
    // Explicação logo abaixo do título, antes do Nome.
    const explicacao = (await caixaParada(folha.getByText('Fica salvo na biblioteca da consultoria.')))!;
    const nome = (await caixaParada(folha.getByRole('textbox', { name: 'Nome' })))!;
    expect(explicacao.y).toBeLessThan(nome.y);
    await folha.getByRole('radiogroup', { name: 'Base dos valores' }).getByRole('radio', { name: 'Por porção da embalagem' }).click();
    await expect(folha.getByRole('textbox', { name: 'Porção (g)' })).toBeVisible();
    // Rodapé fixo: Cancelar e Salvar à vista sem rolar, com o motivo.
    await expect(salvar(folha)).toBeDisabled();
    await expect(folha.getByText('Falta: peso da porção, calorias')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Cancelar' })).toBeVisible();
    for (const botao of [salvar(folha), folha.getByRole('button', { name: 'Cancelar' })]) {
      const caixa = (await caixaParada(botao))!;
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(altura);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
    }
    // P · C · G na mesma linha no PC; 2 + 1 no celular.
    const topo = async (rotulo: string) => Math.round((await caixaParada(folha.getByRole('textbox', { name: rotulo })))!.y);
    const [p, c, g] = [await topo('Proteína (g)'), await topo('Carboidrato (g)'), await topo('Gordura (g)')];
    expect(p).toBe(c);
    if (largura >= 768) expect(g).toBe(p); else expect(g).toBeGreaterThan(p);
    const estouro = await page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]') as HTMLElement;
      return [document.documentElement.scrollWidth - document.documentElement.clientWidth, d.scrollWidth - d.clientWidth];
    });
    expect(estouro.every((x) => x <= 1)).toBe(true);
    // O corpo rola por dentro: o fim do formulário chega à vista com o rodapé no mesmo lugar.
    const antes = (await caixaParada(salvar(folha)))!.y;
    await folha.getByRole('button', { name: /^Grupo na lista de compras: / }).scrollIntoViewIfNeeded();
    expect((await caixaParada(salvar(folha)))!.y).toBe(antes);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('por porção da embalagem: converte para 100 g, grupo novo e salva', async ({ page }) => {
  const { api, folha } = await abrirCriar(page, 1280, 900);
  await folha.getByRole('radiogroup', { name: 'Base dos valores' }).getByRole('radio', { name: 'Por porção da embalagem' }).click();
  await folha.getByRole('textbox', { name: 'Porção (g)' }).fill('40');
  await folha.getByRole('textbox', { name: 'Proteína (g)' }).fill('3');
  await folha.getByRole('textbox', { name: 'Carboidrato (g)' }).fill('28,7');
  await folha.getByRole('textbox', { name: 'Gordura (g)' }).fill('11,3');
  // Calorias vazias com os três macros: o rodapé libera e "Calcular pelos macros" preenche (4/4/9).
  await folha.getByRole('button', { name: 'Calcular pelos macros' }).click();
  await expect(folha.getByRole('textbox', { name: 'Calorias (kcal)' })).toHaveValue('228,5');
  await folha.getByRole('textbox', { name: 'Calorias (kcal)' }).fill('235,2');
  await expect(folha.getByText('= 588 kcal por 100 g')).toBeVisible();
  await expect(folha.getByText('As calorias não batem com os macros. Confira.')).toHaveCount(0);
  await folha.getByRole('button', { name: /^Grupo na lista de compras: / }).click();
  await page.getByLabel('Buscar ou digitar um grupo').fill('Granolas');
  await page.getByRole('option', { name: 'Usar “Granolas”, Novo grupo' }).click();
  await expect(folha.getByRole('button', { name: 'Grupo na lista de compras: Granolas. Escolher.' })).toBeVisible();
  await salvar(folha).click();
  await expect(folha).toHaveCount(0);
  const post = api.pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/alimentos');
  expect(post?.corpo).toMatchObject({ nome: 'Granola fictícia', baseQuantidade: 100, baseUnidade: 'g', kcal: 588, proteina: 7.5, carboidrato: 71.75, gordura: 28.25, grupo: 'Granolas' });
  await expect(page.getByRole('button', { name: /^Granola fictícia, (quantidade|falta a quantidade)/ })).toBeVisible();
});

test('parecido da biblioteca: "Usar este" escolhe o existente sem criar', async ({ page }) => {
  const { api, folha } = await abrirCriar(page, 390, 844, 'Aveia fictícia');
  await expect(folha.getByText('Já existe parecido: Aveia fictícia em flocos (TACO)')).toBeVisible();
  await folha.getByRole('button', { name: 'Usar este: Aveia fictícia em flocos' }).click();
  await expect(folha).toHaveCount(0);
  expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/alimentos')).toEqual([]);
  await expect(page.getByRole('button', { name: new RegExp(`^${AVEIA.nome}, (quantidade|falta a quantidade)`) })).toBeVisible();
});

test('por unidade exige o peso; erro da API aparece no rodapé e o formulário fica', async ({ page }) => {
  const { folha } = await abrirCriar(page, 1280, 800, 'Pão fictício', erroApi(422, 'Confira os dados do alimento.', 'ALIMENTO_INVALIDO'));
  await folha.getByRole('radiogroup', { name: 'Base dos valores' }).getByRole('radio', { name: 'Por unidade' }).click();
  await folha.getByRole('textbox', { name: 'Calorias (kcal)' }).fill('140');
  await expect(folha.getByText('Falta: peso da unidade')).toBeVisible();
  await expect(folha.getByRole('textbox', { name: /^Medida caseira/ })).toHaveCount(0);
  await folha.getByRole('textbox', { name: 'Peso da unidade (g)' }).fill('50');
  await expect(salvar(folha)).toBeEnabled();
  await salvar(folha).click();
  await expect(folha.getByText('Confira os dados do alimento.')).toBeVisible();
  await expect(folha.getByRole('textbox', { name: 'Calorias (kcal)' })).toHaveValue('140');
});
