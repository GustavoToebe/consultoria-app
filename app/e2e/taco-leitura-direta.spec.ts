import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { erroApi, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { DO_BATEL, FEIJAO_DA_TACO, SEM_KCAL_DA_TACO } from './taco-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * A TACO como base de leitura direta (17/12, `docs/planos/taco-biblioteca-base.md`): na dieta, a seção "TACO" depois dos
 * alimentos da consultoria (busca de 2 letras, só o que a consultoria não tem, selo, "Tr" e "—"); escolher grava o id do
 * catálogo no item e o editor recalcula por ele; a dieta já gravada com item da TACO busca os ids que faltam numa chamada; e,
 * na Biblioteca, "Duplicar para editar" com a seleção só de alimentos da TACO. Só dados fictícios.
 */
const PLANO_ID = 'p7000000-0000-4000-8000-000000000001';
const ALUNO_ID = 'a7000000-0000-4000-8000-000000000002';

const alimento = (id: string, nome: string, kcal: number, p: number, c: number, g: number, extra: Partial<Alimento> = {}): Alimento =>
  ({ id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...extra });
const FEIJAO_DA_CASA = alimento('f7000000-0000-4000-8000-000000000003', 'Feijão fictício da casa', 90, 5, 15, 1, { grupo: 'Leguminosas e derivados' });
const FRANGO = alimento('f7000000-0000-4000-8000-000000000004', 'Frango fictício grelhado', 159, 32, 0, 2.5, { grupo: 'Carnes e derivados' });

const item = (uid: string, a: { id: string; nome: string; kcal: number | null; proteina: number | null; carboidrato: number | null; gordura: number | null }, quantidade: number): ItemDieta => {
  const v = (x: number | null) => (x === null ? null : Math.round(x * quantidade) / 100);
  return { uid, alimentoId: a.id, nome: a.nome, quantidade, unidade: 'g', kcal: v(a.kcal), proteina: v(a.proteina), carboidrato: v(a.carboidrato), gordura: v(a.gordura), manual: false };
};
const conteudo = (itens: ItemDieta[]): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens }] }],
});
const detalhe = (c: ConteudoDieta): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: c,
  versoes: [{ id: 'v7000000-0000-4000-8000-000000000005', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
});

const linha = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}, (quantidade|falta a quantidade)`) });
const porIds = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.caminho === '/catalogo/alimentos/por-ids');

async function abrirDieta(page: Page, largura: number, c: ConteudoDieta) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'BIBLIOTECA_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': (pedido, route) => route.fulfill({ json: pedido.busca.get('tipo') === 'SUPLEMENTO' ? [] : [FEIJAO_DA_CASA, FRANGO] }),
    'GET /alimentos/similares': { corpo: [] },
    'GET /catalogo/alimentos/similares': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /catalogo/alimentos': { corpo: { itens: [FEIJAO_DA_TACO, SEM_KCAL_DA_TACO, DO_BATEL], total: 3 } },
    'GET /catalogo/alimentos/por-ids': { corpo: [FEIJAO_DA_TACO] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe(c) },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByText('Almoço').first()).toBeVisible();
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  if (await fechada.count()) await fechada.click();
  return api;
}

for (const largura of [390, 1280]) {
  test(`dieta em ${largura}px: a seção TACO vem depois da biblioteca e escolher grava o id do catálogo`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrirDieta(page, largura, conteudo([item('frango', FRANGO, 120)]));
    await page.getByRole('button', { name: 'Novo alimento', exact: true }).first().click();
    const folha = page.getByRole('dialog', { name: 'Escolher alimento' });
    const busca = folha.getByRole('textbox', { name: 'Buscar alimento' });
    // Uma letra não consulta a TACO.
    await busca.fill('f');
    await page.waitForTimeout(500);
    expect(pedidos.filter((p) => p.caminho === '/catalogo/alimentos')).toHaveLength(0);
    await busca.fill('feij');
    const taco = folha.getByRole('group', { name: 'Alimentos da TACO' });
    await expect(taco).toBeVisible();
    const pedido = pedidos.find((p) => p.caminho === '/catalogo/alimentos');
    expect(pedido?.busca.get('busca')).toBe('feij');
    expect(pedido?.busca.get('naBiblioteca')).toBe('false');
    // Os da consultoria primeiro; a TACO depois, sem o Batel.
    const biblioteca = folha.getByRole('listbox', { name: 'Alimentos da biblioteca' });
    await expect(biblioteca.getByRole('option', { name: /^Feijão fictício da casa,/ })).toBeVisible();
    expect((await caixaParada(biblioteca))!.y).toBeLessThan((await caixaParada(taco))!.y);
    await expect(taco.getByRole('checkbox', { name: 'Feijão fictício, cozido, TACO', exact: true })).toBeVisible();
    await expect(taco.getByText(DO_BATEL.nome)).toHaveCount(0);
    // Sem dado = "—", traço = "Tr", nunca 0; a fonte e a nota no rodapé.
    const semKcal = taco.getByRole('checkbox', { name: 'Feijoada fictícia, TACO', exact: true });
    await expect(semKcal.getByText('— kcal', { exact: true })).toBeVisible();
    await expect(semKcal.getByText('G Tr', { exact: true })).toBeVisible();
    await expect(semKcal.getByText('Fibra —', { exact: true })).toBeVisible();
    await expect(semKcal.getByText('Sódio Tr', { exact: true })).toBeVisible();
    await expect(taco.getByText(/TACO 4ª ed\., NEPA\/UNICAMP, 2011 · Alimentos da TACO: carboidrato e calorias como na tabela oficial/)).toBeVisible();

    await taco.getByRole('checkbox', { name: 'Feijão fictício, cozido, TACO', exact: true }).click();
    await folha.getByRole('button', { name: 'Adicionar alimento', exact: true }).click();
    await expect(folha).toHaveCount(0);
    await expect(linha(page, FEIJAO_DA_TACO.nome)).toBeVisible();
    // O escolhido já está no mapa do editor: nada de buscar por id.
    expect(porIds(pedidos)).toHaveLength(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('dieta gravada com item da TACO: uma chamada por id e o item recalcula pela TACO', async ({ page }) => {
  const { pedidos, naoTratadas, errosDaPagina } = await abrirDieta(page, 1280, conteudo([item('feijao', FEIJAO_DA_TACO, 100), item('frango', FRANGO, 120)]));
  await expect(linha(page, FEIJAO_DA_TACO.nome)).toBeVisible();
  await expect.poll(() => porIds(pedidos).length).toBe(1);
  expect(porIds(pedidos)[0].busca.get('ids')).toBe(FEIJAO_DA_TACO.id);
  await linha(page, FEIJAO_DA_TACO.nome).click();
  const aberto = page.getByRole('region', { name: `Editando ${FEIJAO_DA_TACO.nome}` });
  await aberto.getByRole('textbox', { name: 'Quantidade' }).fill('50');
  await expect(linha(page, FEIJAO_DA_TACO.nome)).toHaveAccessibleName(/quantidade 50 g, 38 kcal, proteína 2,4 g, carboidrato 6,8 g, gordura 0,3 g/);
  await page.waitForTimeout(300);
  expect(porIds(pedidos)).toHaveLength(1);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`biblioteca em ${largura}px: catálogo com selo TACO, "—", "Tr" e sódio; "Duplicar para editar" só com TACO marcada`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    let biblioteca: Alimento[] = [];
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /exercicios': { corpo: [] },
      'GET /alimentos': (_pedido, route) => route.fulfill({ json: biblioteca }),
      'GET /catalogo/exercicios/grupos': { corpo: [] },
      'GET /catalogo/exercicios': { corpo: { itens: [], total: 0 } },
      'GET /catalogo/alimentos/grupos': { corpo: ['Leguminosas e derivados'] },
      'GET /catalogo/alimentos': { corpo: { itens: [FEIJAO_DA_TACO, SEM_KCAL_DA_TACO, DO_BATEL], total: 3 } },
      'POST /alimentos/importar-catalogo': (_pedido, route) => {
        biblioteca = [alimento('b7000000-0000-4000-8000-000000000006', SEM_KCAL_DA_TACO.nome, 0, 8.7, 11.6, 0, { fonte: SEM_KCAL_DA_TACO.fonte, origem: 'CATALOGO' })];
        return route.fulfill({ json: { importados: 1, ignorados: 0 } });
      },
    });
    await page.goto('/treinador/biblioteca?aba=catalogo');
    await page.getByRole('radiogroup', { name: 'Catálogo' }).getByRole('radio', { name: 'Alimentos' }).click();
    await expect(page.getByText(SEM_KCAL_DA_TACO.nome, { exact: true })).toBeVisible();
    await expect(page.getByText('TACO', { exact: true })).toHaveCount(2);
    await expect(page.getByText('— kcal', { exact: true })).toBeVisible();
    await expect(page.getByText('Sódio Tr', { exact: true })).toBeVisible();
    await expect(page.getByText('Sódio 2 mg', { exact: true })).toBeVisible();
    await expect(page.getByText(/TACO 4ª ed\., NEPA\/UNICAMP, 2011 · nº 502/)).toBeVisible();
    await expect(page.getByText('A TACO também pode ser usada direto na dieta, sem importar', { exact: false })).toBeVisible();
    await expect(page.getByText('Alimentos da TACO: carboidrato e calorias como na tabela oficial (o carboidrato inclui a fibra).', { exact: true })).toBeVisible();

    // Seleção mista (TACO e Batel) continua "Importar"; só TACO vira "Duplicar para editar".
    await page.getByRole('checkbox', { name: DO_BATEL.nome, exact: true }).click();
    await page.getByRole('checkbox', { name: SEM_KCAL_DA_TACO.nome, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Importar selecionados (2)' })).toBeVisible();
    await page.getByRole('checkbox', { name: DO_BATEL.nome, exact: true }).click();
    await page.getByRole('button', { name: 'Duplicar para editar (1)' }).click();
    await expect(page.getByText('1 importado.')).toBeVisible();
    expect(pedidos.find((p) => p.caminho === '/alimentos/importar-catalogo')?.corpo).toEqual({ ids: [SEM_KCAL_DA_TACO.id] });

    // A cópia, na aba Alimentos, com o selo "Baseado na TACO".
    await page.goto('/treinador/biblioteca?aba=alimentos');
    await expect(page.getByText(SEM_KCAL_DA_TACO.nome, { exact: true })).toBeVisible();
    await expect(page.getByText('Baseado na TACO', { exact: true })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
