import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, ExercicioPlano, PlanoDetalhe, Receita, Serie } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { contagensFalsas, detalheFalso, idDe, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Arrastar para reordenar (18/11, plano `docs/planos/dieta-tabela-e-arrastar.md`): a alça ≡ no começo do item, a linha
 * guia de 2 px onde ele vai cair, o aviso "Ordem alterada." com Desfazer e, como alternativa sem arrastar, "Mover para
 * cima/baixo" no ⋯ do item. Arraste de verdade com o mouse em 1280 px (o toque, com o toque longo, só se confere no
 * aparelho). Só dados fictícios. Capturas só com `CAPTURAS` (pasta fora do repositório).
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000b1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000b2';

const refeicao = (uid: string, nome: string, horario: string, alimentos = ['Alimento fictício']): ConteudoDieta['refeicoes'][number] => ({
  uid, nome, horario, observacao: null, modoDePreparo: null,
  opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens: alimentos.map((a, i) => ({ uid: `${uid}-i${i}`, alimentoId: null, nome: a, quantidade: 100, unidade: 'g' as const, kcal: 120, proteina: 5, carboidrato: 20, gordura: 2, manual: false })) }],
});

const DIETA: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: {
    objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [],
    suplementacao: [], ergogenicos: [],
    refeicoes: [refeicao('cafe', 'Café da manhã', '07:00', ['Pão fictício', 'Leite fictício', 'Fruta fictícia']), refeicao('almoco', 'Almoço', '12:00'), refeicao('jantar', 'Jantar', '19:00')],
  },
  versoes: [],
};

async function abrirDieta(page: Page, escuro = false, rascunho: ConteudoDieta = DIETA.rascunho!) {
  if (escuro) await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: { ...DIETA, rascunho } },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)3 refeiç/ })).toBeVisible();
  return api;
}

// A alça também é botão desde 22/12 (reordena pelo teclado): os itens são os outros.
const BOTOES = 'button:not([data-testid="alca-de-arraste"])';
const ordemDasRefeicoes = (page: Page) =>
  page.getByRole('group', { name: 'Refeições do plano' }).locator(BOTOES).evaluateAll((bs) => bs.map((b) => (b.getAttribute('aria-label') ?? '').replace(/^Refeição \d+ de \d+: (?:\d\d:\d\d · )?([^.,]+).*$/, '$1')));

/**
 * Segura a alça e leva o ponteiro, em passos, até o topo do `alvo` (4 px abaixo da borda de cima); `noMeio` roda com o
 * botão ainda apertado. Mede tudo depois de a página parar de rolar (abrir um cartão rola até ele).
 */
async function arrastar(page: Page, alca: Locator, alvo: Locator, noMeio?: () => Promise<void>) {
  await alca.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const de = (await alca.boundingBox())!;
  const y = (await alvo.boundingBox())!.y + 4;
  const x = de.x + de.width / 2;
  const y0 = de.y + de.height / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  for (let k = 1; k <= 10; k += 1) await page.mouse.move(x, y0 + ((y - y0) * k) / 10);
  await noMeio?.();
  await page.mouse.up();
}

const capturas = process.env.CAPTURAS;

for (const escuro of [false, true]) {
  test(`dieta: arrastar a refeição pela alça, linha guia, Ordem alterada e Desfazer (1280, ${escuro ? 'escuro' : 'claro'})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrirDieta(page, escuro);
    expect(await ordemDasRefeicoes(page)).toEqual(['Café da manhã', 'Almoço', 'Jantar']);
    const alcas = page.getByRole('group', { name: 'Refeições do plano' }).getByTestId('alca-de-arraste');
    await expect(alcas).toHaveCount(3);
    await page.getByRole('group', { name: 'Refeições do plano' }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    // A alça tem nome e reordena pelo teclado (22/12; antes ficava fora da árvore de acessibilidade).
    await expect(alcas.first()).toHaveAccessibleName('Reordenar, posição 1 de 3');
    await arrastar(page, alcas.nth(2), page.getByRole('button', { name: /^Refeição 1 de 3: 07:00 · Café da manhã/ }), async () => {
      if (capturas) await page.screenshot({ path: `${capturas}/dieta-arrastando-1280-${escuro ? 'escuro' : 'claro'}.png` });
    });
    expect(await ordemDasRefeicoes(page)).toEqual(['Jantar', 'Café da manhã', 'Almoço']);
    const aviso = page.getByRole('alert').filter({ hasText: 'Ordem alterada.' });
    await expect(aviso).toBeVisible();
    if (capturas) await page.screenshot({ path: `${capturas}/dieta-ordem-alterada-1280-${escuro ? 'escuro' : 'claro'}.png` });
    await aviso.getByRole('button', { name: 'Desfazer' }).click();
    expect(await ordemDasRefeicoes(page)).toEqual(['Café da manhã', 'Almoço', 'Jantar']);
    // Clicar no item (fora da alça) continua escolhendo a refeição; soltar no mesmo lugar não muda nada nem avisa.
    await page.getByRole('button', { name: /^Refeição 2 de 3: 12:00 · Almoço/ }).click();
    await expect(page.getByRole('button', { name: /^Refeição 2 de 3: 12:00 · Almoço/ })).toHaveAttribute('aria-current', 'true');
    await arrastar(page, alcas.nth(1), page.getByRole('button', { name: /^Refeição 2 de 3: 12:00 · Almoço/ }));
    expect(await ordemDasRefeicoes(page)).toEqual(['Café da manhã', 'Almoço', 'Jantar']);
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });
}

for (const escuro of [false, true]) {
  const tema = escuro ? 'escuro' : 'claro';
  test(`dieta: arrastar o alimento da opção pela alça e ⋯ do alimento com Mover (1280, ${tema})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrirDieta(page, escuro);
    const refeicaoAberta = page.locator('#refeicao-cafe');
    const alcas = refeicaoAberta.getByTestId('alca-de-arraste');
    await expect(alcas).toHaveCount(3);
    const nomes = () => refeicaoAberta.getByText(/^(Pão|Leite|Fruta) fictíci[oa]$/).allTextContents();
    expect(await nomes()).toEqual(['Pão fictício', 'Leite fictício', 'Fruta fictícia']);
    await arrastar(page, alcas.nth(2), refeicaoAberta.getByText('Pão fictício', { exact: true }), async () => {
      if (capturas) await page.screenshot({ path: `${capturas}/alimentos-arrastando-1280-${tema}.png` });
    });
    expect(await nomes()).toEqual(['Fruta fictícia', 'Pão fictício', 'Leite fictício']);
    const aviso = page.getByRole('alert').filter({ hasText: 'Ordem alterada.' });
    await aviso.getByRole('button', { name: 'Desfazer' }).click();
    expect(await nomes()).toEqual(['Pão fictício', 'Leite fictício', 'Fruta fictícia']);
    // A alternativa sem arrastar: ⋯ do alimento → "Mover para baixo" (o nome acessível traz o "Descer X" de antes).
    await page.getByRole('button', { name: 'Mais ações de Pão fictício', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Mover para cima/ })).toHaveCount(0);
    if (capturas) await page.screenshot({ path: `${capturas}/menu-alimento-1280-${tema}.png` });
    await page.getByRole('button', { name: /^Mover para baixo, Descer Pão fictício/ }).click();
    expect(await nomes()).toEqual(['Leite fictício', 'Pão fictício', 'Fruta fictícia']);
    // E o da refeição, no cabeçalho do inspetor.
    await page.getByRole('button', { name: 'Mais ações de 07:00 · Café da manhã', exact: true }).click();
    await page.getByRole('button', { name: /^Mover para baixo, Descer 07:00 · Café da manhã/ }).click();
    expect(await ordemDasRefeicoes(page)).toEqual(['Almoço', 'Café da manhã', 'Jantar']);
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });
}

const ID_MODELO = 'm0000000-0000-4000-8000-0000000000b3';
const serie = (uid: string, tipo: string): Serie => ({
  uid, tipo, repsMin: 8, repsMax: 10, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: 90, tecnica: null,
});
const exercicio = (uid: string, nome: string, series: Serie[]): ExercicioPlano => ({
  uid, exercicioId: null, nome, modalidade: 'LIVRE', videoUrl: null, observacao: null, progressao: true, unidade: 'kg', grupoUid: null, series,
});

async function abrirTreino(page: Page, escuro = false) {
  if (escuro) await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id]);
  const modelo: Receita = {
    id: ID_MODELO, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1,
    conteudo: {
      objetivo: null, orientacoes: null,
      metodologia: { id: null, nome: 'Metodologia fictícia', configuracao: structuredClone(CONFIGURACAO_PADRAO) },
      sessoes: [{
        uid: 'sessao-1', nome: 'Treino A', diaSemana: 1, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
        exercicios: [
          exercicio('ex-1', 'Agachamento fictício', [serie('fs-1', 'FEEDER'), serie('ws-1', 'WORKING')]),
          exercicio('ex-2', 'Remada fictícia', [serie('ws-r', 'WORKING')]),
          exercicio('ex-3', 'Supino fictício', [serie('ws-s', 'WORKING')]),
        ],
      }],
    },
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${ID_MODELO}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(`/treinador/planejamento/modelo/${ID_MODELO}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return api;
}

const rotulos = (grupo: Locator) => grupo.locator(BOTOES).evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''));
// As linhas da tabela de blocos são as sanfonas (`aria-expanded`); o editor aberto embaixo tem outros botões.
const linhas = (blocos: Locator) => blocos.locator('[aria-expanded]').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''));
const nomesDosExercicios = async (lista: Locator) => (await rotulos(lista)).map((r) => r.replace(/^Exercício \d de 3: ([^.,]+).*$/, '$1'));

for (const escuro of [false, true]) {
  const tema = escuro ? 'escuro' : 'claro';
  test(`treino: arrastar exercício na lista e bloco de série na tabela, ⋯ com Mover (1280, ${tema})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    const { naoTratadas, errosDaPagina } = await abrirTreino(page, escuro);
    const lista = page.getByRole('group', { name: 'Exercícios da sessão' });
    await lista.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const alcas = lista.getByTestId('alca-de-arraste');
    await expect(alcas).toHaveCount(3);
    await arrastar(page, alcas.nth(2), lista.getByRole('button', { name: /^Exercício 1 de 3/ }));
    expect(await nomesDosExercicios(lista)).toEqual(['Supino fictício', 'Agachamento fictício', 'Remada fictícia']);
    const aviso = page.getByRole('alert').filter({ hasText: 'Ordem alterada.' });
    await expect(aviso).toBeVisible();
    await aviso.getByRole('button', { name: 'Desfazer' }).click();
    expect(await nomesDosExercicios(lista)).toEqual(['Agachamento fictício', 'Remada fictícia', 'Supino fictício']);

    // Blocos da série do exercício escolhido (o 1º): arrastar a linha "Série 2" para cima da "Série 1".
    const blocos = page.getByRole('group', { name: 'Blocos do exercício' });
    await blocos.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    expect((await linhas(blocos))[0]).toMatch(/^Série 1 · FS/);
    await arrastar(page, blocos.getByTestId('alca-de-arraste').nth(1), blocos.locator('[aria-expanded]').first(), async () => {
      if (capturas) await page.screenshot({ path: `${capturas}/blocos-arrastando-1280-${tema}.png` });
    });
    expect((await linhas(blocos))[1]).toMatch(/^Série 2 · FS/);
    await expect(page.getByRole('alert').filter({ hasText: 'Ordem alterada.' })).toBeVisible();

    // O ⋯ do exercício traz "Mover para cima/baixo" (a alternativa sem arrastar).
    await page.getByRole('button', { name: 'Mais ações de Agachamento fictício', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Mover para baixo, Descer Agachamento fictício/ })).toBeVisible();
    if (capturas) await page.screenshot({ path: `${capturas}/menu-mover-1280-${tema}.png` });
    await page.keyboard.press('Escape');
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });

  test(`treino: alça nos blocos empilhados e ⋯ da série (390, ${tema})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrirTreino(page, escuro);
    await page.getByRole('button', { name: 'Editar Agachamento fictício', exact: true }).click();
    const blocos = page.getByRole('group', { name: 'Blocos do exercício' });
    await blocos.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(blocos.getByTestId('alca-de-arraste')).toHaveCount(2);
    await arrastar(page, blocos.getByTestId('alca-de-arraste').nth(1), blocos.locator('[aria-expanded]').first(), async () => {
      if (capturas) await page.screenshot({ path: `${capturas}/blocos-arrastando-390-${tema}.png` });
    });
    expect((await linhas(blocos))[1]).toMatch(/^Série 2 · FS/);
    // A série aberta (a FS) foi junto para a 2ª posição: o ⋯ dela só oferece subir.
    await page.getByRole('button', { name: 'Mais ações da série 2', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Mover para cima, Subir série 2/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mover para baixo/ })).toHaveCount(0);
    if (capturas) await page.screenshot({ path: `${capturas}/menu-mover-390-${tema}.png` });
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });
}

// ---- arrastar com cópia translúcida (19/11, `docs/planos/arrastar-com-copia-translucida.md`) ----

const copia = (page: Page) => page.locator('[data-copia-do-arraste]');

test('Esc cancela o arraste: a cópia some, a origem volta e a ordem não muda (dieta, 1280)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { naoTratadas, errosDaPagina } = await abrirDieta(page);
  const grupo = page.getByRole('group', { name: 'Refeições do plano' });
  await grupo.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const alca = (await grupo.getByTestId('alca-de-arraste').nth(2).boundingBox())!;
  const alvo = (await page.getByRole('button', { name: /^Refeição 1 de 3/ }).boundingBox())!;
  const x = alca.x + alca.width / 2;
  const y0 = alca.y + alca.height / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  for (let k = 1; k <= 8; k += 1) await page.mouse.move(x, y0 + ((alvo.y + 4 - y0) * k) / 8);
  // No meio: a cópia existe, fora da árvore de acessibilidade, e opaca (22/12: translúcida, o nome dela se misturava com os de baixo).
  await expect(copia(page)).toHaveCount(1);
  await expect(copia(page)).toHaveAttribute('aria-hidden', 'true');
  expect(await copia(page).evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  await page.keyboard.press('Escape');
  // Volta para a origem (encaixe curto) e some; soltar depois não muda nada nem avisa.
  await expect(copia(page)).toHaveCount(0);
  await page.mouse.up();
  expect(await ordemDasRefeicoes(page)).toEqual(['Café da manhã', 'Almoço', 'Jantar']);
  await expect(page.getByRole('alert').filter({ hasText: 'Ordem alterada.' })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

/** Kanban com duas novas, nenhuma em contato e uma em negociação; o PUT /etapa devolve a versão seguinte. */
async function abrirKanban(page: Page, largura: number, escuro = false) {
  await page.setViewportSize({ width: largura, height: 900 });
  if (escuro) await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id]);
  const novas = [resumoFalso(1, { proximoRetorno: null }), resumoFalso(2)];
  const negociacao = [resumoFalso(3, { situacao: 'EM_NEGOCIACAO' })];
  let versao = 1;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 2, EM_NEGOCIACAO: 1 }) },
    'GET /inscricoes': (p, route) => {
      const situacao = p.busca.get('situacao');
      if (situacao === 'NOVA') return json(route, { itens: novas, total: 2 });
      if (situacao === 'EM_NEGOCIACAO') return json(route, { itens: negociacao, total: 1 });
      return json(route, { itens: [], total: 0 });
    },
    [`PUT /inscricoes/${idDe(1)}/etapa`]: (p, route) => {
      versao += 1;
      const { situacao } = p.corpo as { situacao: 'NOVA' | 'EM_CONTATO' };
      return json(route, detalheFalso(novas[0], { situacao, versao }));
    },
  });
  await page.goto('/treinador/interessados?visao=kanban');
  await expect(page.getByRole('button', { name: 'Abrir inscrição de Pessoa Fictícia 1' })).toBeVisible();
  return api;
}

for (const escuro of [false, true]) {
  const tema = escuro ? 'escuro' : 'claro';
  test(`kanban: arrastar o cartão para outra coluna, coluna destacada com "Solte aqui", Movido para e Desfazer (1280, ${tema})`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrirKanban(page, 1280, escuro);
    await expect(page.getByText('Arraste pelo ⋮⋮ ou use o ⋯ do cartão.')).toBeVisible();
    const cartao = page.getByRole('button', { name: 'Abrir inscrição de Pessoa Fictícia 1' });
    const emContato = page.getByRole('list', { name: /^Em contato/ });
    // Sem arraste, a coluna vazia diz "Nenhuma inscrição."; durante, "Solte aqui".
    await expect(emContato.getByText('Nenhuma inscrição.')).toBeVisible();
    if (capturas) await page.screenshot({ path: `${capturas}/kanban-parado-1280-${tema}.png` });
    const de = (await cartao.boundingBox())!;
    const para = (await emContato.boundingBox())!;
    const x0 = de.x + de.width / 2;
    const y0 = de.y + 20;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let k = 1; k <= 12; k += 1) await page.mouse.move(x0 + ((para.x + para.width / 2 - x0) * k) / 12, y0 + ((para.y + 90 - y0) * k) / 12);
    await expect(copia(page)).toHaveCount(1);
    await expect(emContato.getByText('Solte aqui')).toBeVisible();
    // A coluna de destino ganha a borda na cor de ação; as outras seguem com a borda comum.
    const bordas = await page.getByRole('list').evaluateAll((els) => els.map((el) => getComputedStyle(el).borderTopColor));
    expect(new Set(bordas).size).toBe(2);
    if (capturas) await page.screenshot({ path: `${capturas}/kanban-arrastando-1280-${tema}.png` });
    await page.mouse.up();
    await expect(page.getByText('Movido para Em contato.')).toBeVisible();
    await expect(copia(page)).toHaveCount(0);
    const etapas = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/etapa')).map((p) => p.corpo);
    expect(etapas()).toEqual([{ situacao: 'EM_CONTATO', versao: 1 }]);
    // Soltar não abre a folha da inscrição (o clique depois do arraste é ignorado).
    expect(pedidos.some((p) => p.metodo === 'GET' && p.caminho === `/inscricoes/${idDe(1)}`)).toBe(false);
    await page.getByRole('alert').filter({ hasText: 'Movido para Em contato.' }).getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByText('Voltou para Novas.')).toBeVisible();
    expect(etapas()).toEqual([{ situacao: 'EM_CONTATO', versao: 1 }, { situacao: 'NOVA', versao: 2 }]);
    // O ⋯ do cartão abre os destinos ("Mover para"), com o nome acessível de antes.
    await page.getByRole('button', { name: 'Mover Pessoa Fictícia 2 para', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Mover Pessoa Fictícia 2' }).getByRole('button', { name: 'Em contato', exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });
}

test('kanban no celular (390): sem arrastar (uma coluna por vez), ⋯ no canto do cartão e sem ⋮⋮', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirKanban(page, 390);
  await expect(page.getByText('Use o ⋯ do cartão para mudar de etapa.')).toBeVisible();
  const cartao = page.getByRole('button', { name: 'Abrir inscrição de Pessoa Fictícia 1' });
  const mais = page.getByRole('button', { name: 'Mover Pessoa Fictícia 1 para', exact: true });
  const c = (await cartao.boundingBox())!;
  const m = (await mais.boundingBox())!;
  // O ⋯ fica à direita do conteúdo, no alto do cartão, com 44 px de alvo.
  expect(m.x).toBeGreaterThan(c.x + c.width - 2);
  expect(Math.abs(m.y - c.y)).toBeLessThan(12);
  expect(Math.min(m.width, m.height)).toBeGreaterThanOrEqual(43.5);
  expect(await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).touchAction === 'none').length)).toBe(0);
  if (capturas) await page.screenshot({ path: `${capturas}/kanban-parado-390-claro.png` });
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

// Desde 09/12 a lista das refeições gruda abaixo da barra e rola por dentro quando passa da janela (sem faixa vazia embaixo
// dela): em 1280×600 é ela que rola no arraste perto da borda, não a página.
test('rolagem automática perto da borda de baixo: a lista rola com o mouse parado, o tracejado acompanha a origem e soltar cai no fim (dieta, 1280×600)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const { naoTratadas, errosDaPagina } = await abrirDieta(page);
  const grupo = page.getByRole('group', { name: 'Refeições do plano' });
  // No centro: com `start` a lista fica embaixo da barra fixa do editor e o clique cai nela.
  await grupo.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const coluna = page.getByTestId('coluna-lista-dieta');
  const rolado = () => coluna.evaluate((el) => el.scrollTop);
  const antes = await rolado();
  const alca = (await grupo.getByTestId('alca-de-arraste').first().boundingBox())!;
  const x = alca.x + alca.width / 2;
  const y0 = alca.y + alca.height / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  for (let k = 1; k <= 8; k += 1) await page.mouse.move(x, y0 + ((590 - y0) * k) / 8);
  await expect(copia(page)).toHaveCount(1);
  // Parado perto da borda: a página continua rolando sozinha.
  await page.waitForTimeout(600);
  expect((await rolado()) - antes).toBeGreaterThan(60);
  // O espaço tracejado acompanhou a origem (que subiu com a rolagem), em vez de ficar onde ela estava.
  const origem = (await page.getByRole('button', { name: /^Refeição 1 de 3/ }).boundingBox())!;
  const espaco = (await page.locator('[data-espaco-do-arraste]').boundingBox())!;
  expect(origem.y + origem.height / 2).toBeGreaterThan(espaco.y);
  expect(origem.y + origem.height / 2).toBeLessThan(espaco.y + espaco.height);
  await page.mouse.up();
  expect(await ordemDasRefeicoes(page)).toEqual(['Almoço', 'Jantar', 'Café da manhã']);
  await expect(page.locator('[data-espaco-do-arraste]')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

test('treino: arrastar o chip da sessão, Desfazer e o clique continua trocando de sessão (1280)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { naoTratadas, errosDaPagina } = await abrirTreino(page);
  await page.getByRole('button', { name: 'Adicionar sessão', exact: true }).click();
  await page.getByRole('button', { name: 'Adicionar sessão', exact: true }).click();
  const abas = page.getByRole('tablist', { name: 'Sessões do plano' }).getByRole('tab');
  const nomes = () => abas.evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''));
  await expect(abas).toHaveCount(3);
  const antes = await nomes();
  // Arrasta o primeiro chip para depois do último; a aberta continua a mesma.
  await abas.nth(0).click();
  await arrastarDeLado(page, abas.nth(0), abas.nth(2));
  await expect.poll(nomes).toEqual([antes[1], antes[2], antes[0]]);
  await expect(abas.nth(2)).toHaveAttribute('aria-selected', 'true');
  const aviso = page.getByRole('alert').filter({ hasText: 'Ordem alterada.' });
  await aviso.getByRole('button', { name: 'Desfazer' }).click();
  await expect.poll(nomes).toEqual(antes);
  await abas.nth(0).click();
  await expect(abas.nth(0)).toHaveAttribute('aria-selected', 'true');
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

/** Pega `origem` pelo meio e solta na ponta direita de `alvo`. */
async function arrastarDeLado(page: Page, origem: Locator, alvo: Locator) {
  await origem.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const de = (await origem.boundingBox())!;
  const ate = (await alvo.boundingBox())!;
  const y = de.y + de.height / 2;
  const x0 = de.x + de.width / 2;
  const x1 = ate.x + ate.width - 2;
  await page.mouse.move(x0, y);
  await page.mouse.down();
  for (let k = 1; k <= 10; k += 1) await page.mouse.move(x0 + ((x1 - x0) * k) / 10, y);
  await page.mouse.up();
}

test('mobilidade: arrastar o chip da seção e Desfazer (1280)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const item = (uid: string) => ({ uid, nome: `Item ${uid}`, prescricao: '2 x 10', videoUrl: null });
  const modelo: Receita = {
    id: ID_MODELO, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Mobilidade fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1,
    conteudo: { orientacoes: null, secoes: [{ uid: 's1', titulo: 'Quadril', itens: [item('a')] }, { uid: 's2', titulo: 'Ombro', itens: [item('b')] }] },
  };
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'TREINO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${ID_MODELO}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(`/treinador/planejamento/modelo/${ID_MODELO}/editar`);
  const abas = page.getByRole('tablist', { name: 'Seções da mobilidade' }).getByRole('tab');
  const nomes = () => abas.evaluateAll((bs) => bs.map((b) => (b.getAttribute('aria-label') ?? '').split(',')[0]));
  await expect.poll(nomes).toEqual(['Quadril', 'Ombro']);
  await arrastarDeLado(page, abas.nth(0), abas.nth(1));
  await expect.poll(nomes).toEqual(['Ombro', 'Quadril']);
  await expect(abas.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('alert').filter({ hasText: 'Ordem alterada.' }).getByRole('button', { name: 'Desfazer' }).click();
  await expect.poll(nomes).toEqual(['Quadril', 'Ombro']);
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

test('dieta: arrastar a aba da variação pela alça e Mover pelo ⋯ (1280)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const base = DIETA.rascunho!;
  const { naoTratadas, errosDaPagina } = await abrirDieta(page, false, {
    ...base, refeicoes: [], variacoes: [
      { uid: 'v1', rotulo: 'Dia de treino', dias: [1, 3, 5], refeicoes: base.refeicoes },
      { uid: 'v2', rotulo: 'Dia de folga', dias: [2, 4, 6, 7], refeicoes: base.refeicoes.map((r) => ({ ...r, uid: `${r.uid}-2`, opcoes: [] })) },
    ],
  });
  const faixa = page.getByRole('tablist', { name: 'Variações da dieta' });
  const abas = faixa.getByRole('tab');
  const nomes = () => abas.evaluateAll((bs) => bs.map((b) => (b.getAttribute('aria-label') ?? '').split(',')[0]));
  await expect.poll(nomes).toEqual(['Dia de treino', 'Dia de folga']);
  // A alça está nas duas abas (22/12), não só na aberta.
  await expect(faixa.getByTestId('alca-de-arraste')).toHaveCount(2);
  await arrastarDeLado(page, faixa.getByTestId('alca-de-arraste').first(), abas.nth(1));
  await expect.poll(nomes).toEqual(['Dia de folga', 'Dia de treino']);
  await expect(abas.nth(1)).toHaveAttribute('aria-selected', 'true');
  if (capturas) {
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${capturas}/variacoes-1280.png` });
  }
  // O ⋯ (em todas as abas desde 22/12) acompanha a aba para o lugar novo, na ponta dela; reordenar não muda os dias.
  await expect(page.getByRole('button', { name: /^Mais ações da variação/ })).toHaveCount(2);
  await expect(abas.nth(1)).toHaveAccessibleName(/^Dia de treino, Seg, Qua e Sex/);
  const menu = page.getByRole('button', { name: 'Mais ações da variação Dia de treino', exact: true });
  await expect.poll(async () => {
    const m = (await menu.boundingBox())!;
    const a = (await abas.nth(1).boundingBox())!;
    return Math.abs(m.x + m.width - (a.x + a.width)) <= 2;
  }).toBe(true);
  await menu.click();
  await page.getByRole('button', { name: /^Mover para a esquerda/ }).click();
  await expect.poll(nomes).toEqual(['Dia de treino', 'Dia de folga']);
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

for (const largura of [390, 800]) test(`dieta: arrastar a refeição com o editor empilhado (${largura})`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 1000 });
  const { naoTratadas, errosDaPagina } = await abrirDieta(page);
  const alcas = page.getByTestId('alca-de-arraste');
  await expect(alcas).toHaveCount(3);
  const nomes = () => page.getByRole('button', { name: /(Café da manhã|Almoço|Jantar), (aberto|fechado)$/ })
    .evaluateAll((bs) => bs.map((b) => (b.getAttribute('aria-label') ?? '').replace(/^\d\d:\d\d · /, '').split(',')[0]));
  await expect.poll(nomes).toEqual(['Café da manhã', 'Almoço', 'Jantar']);
  if (capturas) {
    await alcas.first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${capturas}/refeicoes-empilhadas-${largura}.png` });
  }
  await arrastar(page, alcas.nth(2), page.getByRole('button', { name: /Café da manhã, (aberto|fechado)$/ }));
  await expect.poll(nomes).toEqual(['Jantar', 'Café da manhã', 'Almoço']);
  await page.getByRole('alert').filter({ hasText: 'Ordem alterada.' }).getByRole('button', { name: 'Desfazer' }).click();
  await expect.poll(nomes).toEqual(['Café da manhã', 'Almoço', 'Jantar']);
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});
