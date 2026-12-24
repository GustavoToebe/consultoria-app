import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Item sem kcal e macros marcado na linha do editor de dieta (pedido do Gustavo, 14/12; `docs/planos/dieta-item-sem-valor-14-12.md`):
 * ⚠ e faixa âmbar na linha, "sem valor" nas células, só a fibra faltando sem ícone (a dica na célula), o item aberto com
 * "Trocar alimento" e, no manual, "Informar valores", o chip "parcial · N itens sem valor" na refeição, o aviso do Total
 * do dia com um link por item, a marca também na opção B, e os totais de sempre. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PLANO_ID = 'p0000000-0000-4000-8000-0000000014a1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000014a2';

const item = (uid: string, nome: string, valores: [number, number, number, number] | null, fibra: number | null = null, manual = false): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', fibra, manual,
  kcal: valores?.[0] ?? null, proteina: valores?.[1] ?? null, carboidrato: valores?.[2] ?? null, gordura: valores?.[3] ?? null,
});

// Opção A do dia: 125 + 100 + 192 + 191 = 608 kcal; P 53,8; C 65,0; G 13,3; fibra 5,4 (parcial). Quatro itens sem valor.
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [], observacoes: null, orientacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [
    { uid: 'lanche', nome: 'Lanche da manhã', horario: '09:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'la', rotulo: 'A', itens: [
      item('i1', 'Pão integral fictício', [125, 5, 22, 2], 3),
      item('i2', 'Queijo fictício', [100, 7, 1, 8]),
      item('i3', 'Frutas (fictícias)', null),
    ] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:30', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'aa', rotulo: 'A', itens: [item('i4', 'Arroz cozido fictício', [192, 3.8, 42, 0.3], 2.4), item('i5', 'Legumes (fictícios)', null)] },
      { uid: 'ab', rotulo: 'B', itens: [item('i6', 'Batata fictícia', [86, 2, 20, 0.1], 1.8), item('i7', 'Legumes da opção B (fictícios)', null)] },
    ] },
    { uid: 'jantar', nome: 'Jantar', horario: '19:30', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ja', rotulo: 'A', itens: [
      item('i8', 'Legumes do jantar (fictícios)', null),
      item('i9', 'Frango grelhado fictício', [191, 38, 0, 3]),
      item('i10', 'Salada manual (fictícia)', null, null, true),
    ] }] },
  ],
};

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000014a4', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrirEditor(page: Page, largura = 1366) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)3 refeiç/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

/** A refeição aberta: empilhada, abre pelo título; em duas colunas, escolhe na lista da esquerda. */
async function abrirRefeicao(page: Page, titulo: string) {
  const fechada = page.getByRole('button', { name: `${titulo}, fechado` });
  if (await fechada.isVisible()) return fechada.click();
  const lista = page.getByRole('group', { name: 'Refeições do plano' });
  if (await lista.isVisible()) await lista.getByRole('button', { name: new RegExp(`: ${titulo}\\.`) }).first().click();
}

/** A faixa (a caixa com a borda) da linha do alimento, aberta ou não. */
const faixa = (page: Page, nome: string) => page.locator('[data-testid="alimento-sem-valor"], [data-testid="alimento-aberto"]').filter({ hasText: nome });
const linha = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome.replace(/[()]/g, '\\$&')},`) });
const focado = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');

test('linha do item sem valor: ⚠, faixa âmbar, "sem valor" nas células; só a fibra faltando sem ícone', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirEditor(page);
  await abrirRefeicao(page, '09:00 · Lanche da manhã');

  // O leitor ouve na linha; a faixa âmbar (3 px) só no item sem valor.
  await expect(linha(page, 'Frutas (fictícias)')).toHaveAccessibleName(/^Frutas \(fictícias\), sem kcal e macros, não entra no total,/);
  const frutas = faixa(page, 'Frutas (fictícias)');
  await expect(frutas).toHaveCount(1);
  expect(await frutas.evaluate((e) => getComputedStyle(e).borderLeftWidth)).toBe('3px');
  await expect(frutas.getByText('sem valor', { exact: true })).toHaveCount(4);
  await expect(frutas.locator('[title^="Sem kcal e macros: não entra no total."]')).toHaveCount(1);

  // Pão completo e Queijo só sem fibra: nenhum dos dois é marcado; o Queijo tem a dica na célula da fibra.
  for (const nome of ['Pão integral fictício', 'Queijo fictício']) {
    await expect(linha(page, nome)).not.toHaveAccessibleName(/sem kcal e macros/);
    await expect(faixa(page, nome)).toHaveCount(0);
  }
  await expect(page.locator('[title="Fibra não informada para este alimento"]').filter({ hasText: '—' })).not.toHaveCount(0);

  // Clicar na linha abre o item com o foco em "Trocar alimento", que abre a folha de troca.
  await linha(page, 'Frutas (fictícias)').click();
  await expect.poll(() => focado(page)).toBe('Trocar alimento: Frutas (fictícias)');
  await expect(page.getByTestId('saidas-sem-valor')).toBeVisible();
  // Item da biblioteca: não tem campos de valor, então não há "Informar valores".
  await expect(page.getByRole('button', { name: /^Informar valores/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Trocar alimento: Frutas (fictícias)' }).click();
  await expect(page.getByRole('dialog').getByText('Trocar alimento', { exact: true }).first()).toBeVisible();

  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('item manual sem valor: "Trocar alimento" e "Informar valores", que leva ao campo Kcal', async ({ page }) => {
  const { errosDaPagina } = await abrirEditor(page);
  await abrirRefeicao(page, '19:30 · Jantar');
  await linha(page, 'Salada manual (fictícia)').click();
  await expect.poll(() => focado(page)).toBe('Trocar alimento: Salada manual (fictícia)');
  await page.getByRole('button', { name: 'Informar valores de Salada manual (fictícia)' }).click();
  await expect.poll(() => focado(page)).toMatch(/^Kcal/);
  expect(errosDaPagina).toEqual([]);
});

test('chip "parcial · N itens sem valor" na refeição: abre o primeiro item sem valor', async ({ page }) => {
  const { errosDaPagina } = await abrirEditor(page);
  await abrirRefeicao(page, '19:30 · Jantar');
  const chip = page.getByRole('button', { name: 'parcial · 2 itens sem valor: mostrar o item' });
  await expect(chip).toBeVisible();
  // O "(parcial)" solto do subtotal virou o chip (o "Por refeição" e a lista da esquerda seguem com o deles).
  const subtotal = page.getByRole('group', { name: 'Subtotal da refeição' });
  await expect(subtotal.getByText('191 kcal', { exact: true })).toHaveCount(1);
  await expect(subtotal.getByText('191 kcal (parcial)', { exact: true })).toHaveCount(0);
  await chip.click();
  await expect.poll(() => focado(page)).toBe('Trocar alimento: Legumes do jantar (fictícios)');
  await expect(page.getByTestId('alimento-aberto')).toContainText('Legumes do jantar (fictícios)');
  expect(errosDaPagina).toEqual([]);
});

test('aviso do Total do dia: um link por item, que rola e abre cada um; os totais de antes', async ({ page }) => {
  const { errosDaPagina } = await abrirEditor(page);
  // Os totais (só a opção A, só os itens com valor) não mudam.
  await expect(page.getByRole('listitem', { name: 'Calorias: 608 kcal, parcial', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Proteína: 53,8 g, parcial', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Carboidrato: 65,0 g, parcial', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Gordura: 13,3 g, parcial', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Fibra: 5,4 g, parcial', exact: true })).toBeVisible();
  // As notas de parcial estão no ⓘ do título.
  await page.getByRole('button', { name: 'Sobre o total parcial', exact: true }).click();
  const notas = page.getByTestId('notas-do-total');
  await expect(notas.getByText('Valores parciais: há itens sem valor informado.', { exact: true })).toBeVisible();
  await expect(notas.getByText('Fibra parcial: há itens sem fibra informada.', { exact: true })).toBeVisible();

  const aviso = page.getByTestId('aviso-sem-valor');
  await expect(aviso.getByText('4 itens da opção A sem kcal, proteína, carboidrato ou gordura', { exact: true })).toBeVisible();
  // Refeição primeiro (15/12); o Almoço tem duas opções, então diz qual.
  const nomes = ['Lanche da manhã · Frutas (fictícias)', 'Almoço · opção A · Legumes (fictícios)', 'Jantar · Legumes do jantar (fictícios)', 'Jantar · Salada manual (fictícia)'];
  for (const n of nomes) await expect(aviso.getByRole('link', { name: `Mostrar ${n}`, exact: true })).toBeVisible();
  // Na largura da coluna (15/12), sem estourar o Total do dia.
  const caixaDoAviso = (await caixaParada(aviso))!;
  const caixaDoTotal = (await caixaParada(page.getByTestId('cartoes-do-total')))!;
  expect(caixaDoAviso.x + caixaDoAviso.width).toBeLessThanOrEqual(caixaDoTotal.x + caixaDoTotal.width + 1);

  for (const [link, item] of [['Jantar · Legumes do jantar (fictícios)', 'Legumes do jantar (fictícios)'], ['Almoço · opção A · Legumes (fictícios)', 'Legumes (fictícios)']] as const) {
    await aviso.getByRole('link', { name: `Mostrar ${link}`, exact: true }).click();
    await expect.poll(() => focado(page)).toBe(`Trocar alimento: ${item}`);
    const botao = page.getByRole('button', { name: `Trocar alimento: ${item}` });
    await expect(botao).toBeInViewport();
  }
  expect(errosDaPagina).toEqual([]);
});

test('opção B: a mesma marca no item sem valor (fora do total do dia)', async ({ page }) => {
  const { errosDaPagina } = await abrirEditor(page);
  await abrirRefeicao(page, '12:30 · Almoço');
  await page.getByRole('tab', { name: /Opção B/ }).first().click();
  await expect(linha(page, 'Legumes da opção B (fictícios)')).toHaveAccessibleName(/sem kcal e macros, não entra no total/);
  await expect(faixa(page, 'Legumes da opção B (fictícios)').getByText('sem valor', { exact: true })).toHaveCount(4);
  await expect(linha(page, 'Batata fictícia')).not.toHaveAccessibleName(/sem kcal e macros/);
  // O item da opção B não entra no aviso do Total do dia (só a opção A soma).
  await expect(page.getByRole('link', { name: /Legumes da opção B/ })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('celular (390): a linha empilhada diz que o item não entra no total', async ({ page }) => {
  const { errosDaPagina } = await abrirEditor(page, 390);
  await abrirRefeicao(page, '09:00 · Lanche da manhã');
  await expect(faixa(page, 'Frutas (fictícias)').getByText('Sem kcal e macros: não entra no total', { exact: true })).toBeVisible();
  await expect(faixa(page, 'Queijo fictício')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});
