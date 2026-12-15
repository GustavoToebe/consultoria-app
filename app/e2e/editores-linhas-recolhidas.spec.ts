import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ConteudoMobilidadeApi, ItemDieta, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID as ALUNO_DO_TREINO, BIBLIOTECA, conteudoDoPlano, PLANO_ID as TREINO_ID, planoDetalhe } from './editor-inspetor.dados';
import { linhaDaSerie } from './linhaDaSerie';

/**
 * Nada vem expandido ao abrir um editor (pedido de 11/12, `docs/planos/editores-linhas-recolhidas-11-12.md`): nos editores
 * de treino, dieta e mobilidade, do aluno e modelos do Planejamento, as linhas (séries e blocos de cardio, alimentos,
 * itens de mobilidade) nascem recolhidas ao abrir, ao trocar de exercício, refeição, seção ou sessão e ao recarregar; um
 * exercício, refeição ou seção continua escolhido. Só abrem sozinhas a linha recém-criada (em edição, com o foco no 1º campo)
 * e a da pendência clicada (com o foco no campo). Só dados fictícios.
 */

/** As linhas abertas de todos os editores: a série e o bloco de cardio, o alimento e o item de mobilidade. */
const abertas = (page: Page) => page.locator('[data-testid="bloco-aberto"], [data-testid="bloco-de-cardio-aberto"], [data-testid="alimento-aberto"], [data-testid="item-aberto"]');
/** O nome da região de edição (a linha aberta) em que está o foco; nulo fora de uma. */
const regiaoDoFoco = (page: Page) => page.evaluate(() => document.activeElement?.closest('[role="region"]')?.getAttribute('aria-label') ?? null);
/** O elemento com foco é um campo (texto ou escolha), não um botão de linha. */
const focoNumCampo = (page: Page) => page.evaluate(() => {
  const e = document.activeElement;
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.hasAttribute('aria-haspopup'));
});

type Contexto = 'aluno' | 'modelo';
const CONTEXTOS: Contexto[] = ['aluno', 'modelo'];

// ---------------------------------------------------------------- Treino

const MODELO_DE_TREINO = 'm0000000-0000-4000-8000-0000000011c1';

async function abrirTreino(page: Page, contexto: Contexto, largura: number, comProblema = false) {
  await page.setViewportSize({ width: largura, height: 900 });
  const modelo: Receita = { id: MODELO_DE_TREINO, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: conteudoDoPlano(comProblema) };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR'] })),
    [`GET /alunos/${ALUNO_DO_TREINO}`]: { corpo: { id: ALUNO_DO_TREINO, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_DO_TREINO}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [] },
    [`GET /planos-treino/${TREINO_ID}`]: (_p, route) => json(route, planoDetalhe(comProblema)),
    [`POST /planos-treino/${TREINO_ID}/validar`]: { corpo: { erros: [], avisos: [] } },
    [`GET /receitas/${MODELO_DE_TREINO}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(contexto === 'aluno' ? `/treinador/treinos/${TREINO_ID}/editar` : `/treinador/planejamento/modelo/${MODELO_DE_TREINO}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

const exercicio = (page: Page, n: number, total: number, nome: string) => page.getByRole('button', { name: new RegExp(`^Exercício ${n} de ${total}: ${nome}`) });
const sessaoTab = (page: Page, nome: string) => page.getByRole('tab', { name: new RegExp(nome) });

for (const contexto of CONTEXTOS) {
  test(`treino do ${contexto} (1280): abre recolhido com um exercício escolhido; trocar exercício e sessão recolhe; série e bloco novos abrem com foco; recarregar recolhe`, async ({ page }) => {
    const api = await abrirTreino(page, contexto, 1280);
    await expect(exercicio(page, 1, 7, 'Supino reto com barra')).toHaveAttribute('aria-current', 'true');
    await expect(linhaDaSerie(page, /^Série 1 · FS/)).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);

    // Trocar de exercício e voltar: nada reaberto.
    await linhaDaSerie(page, /^Série 2 · WS/).click();
    await expect(abertas(page)).toHaveCount(1);
    await exercicio(page, 3, 7, 'Crucifixo na máquina').click();
    await expect(exercicio(page, 3, 7, 'Crucifixo na máquina')).toHaveAttribute('aria-current', 'true');
    await expect(abertas(page)).toHaveCount(0);
    await exercicio(page, 1, 7, 'Supino reto com barra').click();
    await expect(exercicio(page, 1, 7, 'Supino reto com barra')).toHaveAttribute('aria-current', 'true');
    await expect(abertas(page)).toHaveCount(0);

    // Trocar de sessão e voltar: o 1º exercício escolhido, nada aberto.
    await linhaDaSerie(page, /^Série 2 · WS/).click();
    await sessaoTab(page, 'Costas e bíceps').click();
    await expect(exercicio(page, 1, 3, 'Remada curvada')).toHaveAttribute('aria-current', 'true');
    await expect(abertas(page)).toHaveCount(0);
    await sessaoTab(page, 'Peito e tríceps').click();
    await expect(exercicio(page, 1, 7, 'Supino reto com barra')).toHaveAttribute('aria-current', 'true');
    await expect(abertas(page)).toHaveCount(0);

    // "Nova série": só ela abre, em edição, com o foco no 1º campo.
    await page.getByRole('button', { name: 'Nova série', exact: true }).click();
    await expect(abertas(page)).toHaveCount(1);
    await expect(page.getByRole('region', { name: /^Editando série 4(,|$)/ })).toBeVisible();
    await expect.poll(() => regiaoDoFoco(page)).toMatch(/^Editando série 4(,|$)/);
    expect(await focoNumCampo(page)).toBe(true);

    // Cardio: o bloco novo abre com o foco no 1º campo.
    await exercicio(page, 7, 7, 'Esteira').click();
    await expect(abertas(page)).toHaveCount(0);
    await page.getByTestId('novo-bloco-de-cardio').click();
    await expect(abertas(page)).toHaveCount(1);
    await expect.poll(() => regiaoDoFoco(page)).toBe('Editando bloco 2');
    expect(await focoNumCampo(page)).toBe(true);

    // Recarregar: nada lembrado.
    await page.reload();
    await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible({ timeout: 30_000 });
    await expect(linhaDaSerie(page, /^Série 1 · FS/)).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`treino do ${contexto} (1280): a pendência clicada abre a série dela com o foco no campo`, async ({ page }) => {
    const api = await abrirTreino(page, contexto, 1280, true);
    await expect(abertas(page)).toHaveCount(0);
    if (contexto === 'aluno') {
      // O botão de estado vem depois do primeiro "Validar" (10/12); validar sozinho não abre nada.
      await page.getByRole('button', { name: 'Validar', exact: true }).click();
      await expect(page.getByRole('button', { name: /Ir à primeira pendência$/ })).toBeVisible();
      await expect(abertas(page)).toHaveCount(0);
      await page.getByRole('button', { name: /Ir à primeira pendência$/ }).click();
    } else {
      await page.getByTestId('botao-da-validacao').click();
    }
    await expect(exercicio(page, 2, 7, 'Supino inclinado com halteres')).toHaveAttribute('aria-current', 'true');
    await expect(abertas(page)).toHaveCount(1);
    await expect(page.getByRole('region', { name: /^Editando série 2(,|$)/ })).toBeVisible();
    await expect(page.locator(':focus')).toHaveAttribute('aria-invalid', 'true');
    expect(await regiaoDoFoco(page)).toMatch(/^Editando série 2(,|$)/);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`treino do ${contexto} (390): o exercício aberto mostra as séries recolhidas; trocar de exercício recolhe; série nova abre com foco`, async ({ page }) => {
    const api = await abrirTreino(page, contexto, 390);
    await expect(abertas(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Editar Supino reto com barra', exact: true }).click();
    await expect(linhaDaSerie(page, /^Série 1 · FS/)).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);
    await linhaDaSerie(page, /^Série 2 · WS/).click();
    await expect(abertas(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Editar Crucifixo na máquina', exact: true }).click();
    await expect(abertas(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Editar Supino reto com barra', exact: true }).click();
    await expect(abertas(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Nova série', exact: true }).click();
    await expect(abertas(page)).toHaveCount(1);
    await expect.poll(() => regiaoDoFoco(page)).toMatch(/^Editando série 4(,|$)/);
    expect(await focoNumCampo(page)).toBe(true);
    await page.reload();
    await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible({ timeout: 30_000 });
    await expect(abertas(page)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

// ---------------------------------------------------------------- Dieta

const DIETA_ID = 'p0000000-0000-4000-8000-0000000011d1';
const ALUNO_DA_DIETA = 'a0000000-0000-4000-8000-0000000011d2';
const MODELO_DE_DIETA = 'r0000000-0000-4000-8000-0000000011d3';

const alimento = (uid: string, nome: string): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal: 120, proteina: 5, carboidrato: 20, gordura: 2, fibra: 1, manual: false });
const DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [], observacoes: null,
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ca', rotulo: 'A', itens: [alimento('pao', 'Pão fictício'), alimento('ovo', 'Ovo fictício')] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [alimento('arroz', 'Arroz fictício')] }] },
  ],
  orientacoes: [], suplementacao: [], ergogenicos: null,
};

async function abrirDieta(page: Page, contexto: Contexto, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const detalhe: PlanoDetalhe<ConteudoDieta> = {
    plano: {
      id: DIETA_ID, alunoId: ALUNO_DA_DIETA, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
      versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
    },
    rascunho: DIETA, versoes: [],
  };
  const modelo: Receita = { id: MODELO_DE_DIETA, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Dieta modelo fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: DIETA };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /receitas': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_DA_DIETA}`]: { corpo: { id: ALUNO_DA_DIETA, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_DA_DIETA}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${DIETA_ID}`]: { corpo: detalhe },
    [`PUT /planos-dieta/${DIETA_ID}/rascunho`]: { corpo: { ...detalhe, plano: { ...detalhe.plano, versao: 2 } } },
    // A pendência: falta a quantidade do 2º alimento do café.
    [`POST /planos-dieta/${DIETA_ID}/validar`]: { corpo: { erros: [{ caminho: 'refeicoes[0].opcoes[0].itens[1].quantidade', mensagem: 'Informe a quantidade.' }], avisos: [] } },
    [`GET /receitas/${MODELO_DE_DIETA}`]: { corpo: modelo },
  });
  await page.goto(contexto === 'aluno' ? `/treinador/dietas/${DIETA_ID}/editar` : `/treinador/planejamento/modelo/${MODELO_DE_DIETA}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

const refeicao = (page: Page, n: number, nome: string) => page.getByRole('group', { name: 'Refeições do plano' }).getByRole('button', { name: new RegExp(`^Refeição ${n} de 2: [^,.]*${nome}`) });
const linhaDoAlimento = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}, (quantidade|falta a quantidade)`) });

for (const contexto of CONTEXTOS) {
  test(`dieta do ${contexto} (1280): abre recolhida com uma refeição escolhida; trocar de refeição recolhe; item novo abre com foco; recarregar recolhe`, async ({ page }) => {
    const api = await abrirDieta(page, contexto, 1280);
    await expect(refeicao(page, 1, 'Café da manhã')).toHaveAttribute('aria-current', 'true');
    await expect(linhaDoAlimento(page, 'Pão fictício')).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);

    await linhaDoAlimento(page, 'Ovo fictício').click();
    await expect(abertas(page)).toHaveCount(1);
    await refeicao(page, 2, 'Almoço').click();
    await expect(refeicao(page, 2, 'Almoço')).toHaveAttribute('aria-current', 'true');
    await expect(linhaDoAlimento(page, 'Arroz fictício')).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);
    await refeicao(page, 1, 'Café da manhã').click();
    await expect(linhaDoAlimento(page, 'Pão fictício')).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);

    // "Item manual": só ele abre, em edição, com o foco no 1º campo.
    await page.getByRole('button', { name: 'Item manual', exact: true }).click();
    await expect(abertas(page)).toHaveCount(1);
    await expect.poll(() => regiaoDoFoco(page)).toMatch(/^Editando /);
    expect(await focoNumCampo(page)).toBe(true);

    await page.reload();
    await expect(page.getByTestId('titulo-das-refeicoes')).toBeVisible({ timeout: 30_000 });
    await expect(linhaDoAlimento(page, 'Pão fictício')).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`dieta do ${contexto} (390): os cartões das refeições mostram os alimentos recolhidos; item novo abre com foco`, async ({ page }) => {
    const api = await abrirDieta(page, contexto, 390);
    await expect(abertas(page)).toHaveCount(0);
    const cafe = page.getByRole('button', { name: /^Abrir .*Café da manhã|Café da manhã/ }).first();
    if (!(await linhaDoAlimento(page, 'Pão fictício').isVisible())) await cafe.click();
    await expect(linhaDoAlimento(page, 'Pão fictício')).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Item manual', exact: true }).first().click();
    await expect(abertas(page)).toHaveCount(1);
    await expect.poll(() => regiaoDoFoco(page)).toMatch(/^Editando /);
    expect(await focoNumCampo(page)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('dieta do aluno (1280): validar não abre nada; a pendência clicada abre o alimento dela com o foco no campo', async ({ page }) => {
  const api = await abrirDieta(page, 'aluno', 1280);
  await refeicao(page, 2, 'Almoço').click();
  await page.getByRole('button', { name: 'Validar', exact: true }).click();
  const irAoPrimeiro = page.getByRole('button', { name: /· ir ao primeiro$/ });
  await expect(irAoPrimeiro).toBeVisible();
  await expect(abertas(page)).toHaveCount(0);
  await irAoPrimeiro.click();
  await expect(refeicao(page, 1, 'Café da manhã')).toHaveAttribute('aria-current', 'true');
  await expect(abertas(page)).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Editando Ovo fictício' })).toBeVisible();
  await expect.poll(() => regiaoDoFoco(page)).toBe('Editando Ovo fictício');
  // Trocar de refeição e voltar: a linha da pendência não reabre sozinha.
  await refeicao(page, 2, 'Almoço').click();
  await expect(abertas(page)).toHaveCount(0);
  await refeicao(page, 1, 'Café da manhã').click();
  await expect(linhaDoAlimento(page, 'Ovo fictício')).toBeVisible();
  await expect(abertas(page)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

// ---------------------------------------------------------------- Mobilidade

const MOB_ID = 'p0000000-0000-4000-8000-0000000011m1';
const ALUNO_DA_MOB = 'a0000000-0000-4000-8000-0000000011m2';
const MODELO_DE_MOB = 'r0000000-0000-4000-8000-0000000011m3';

const MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: 'Antes do treino.',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [
      { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: null },
      // A pendência: sem prescrição.
      { uid: 'i2', nome: 'Lunge', prescricao: '', videoUrl: null },
    ] },
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i3', nome: 'Posterior', prescricao: '30s', videoUrl: null }] },
  ],
};

async function abrirMobilidade(page: Page, contexto: Contexto, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const detalhe: PlanoDetalhe<ConteudoMobilidadeApi> = {
    plano: {
      id: MOB_ID, alunoId: ALUNO_DA_MOB, pastaId: null, titulo: 'Mobilidade fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
      versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
    },
    rascunho: MOBILIDADE, versoes: [],
  };
  const modelo: Receita = { id: MODELO_DE_MOB, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Mobilidade modelo fictícia', descricao: 'Modelo fictício.', conteudo: MOBILIDADE, ordem: 0, pastaId: null, versao: 1 };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /alunos/${ALUNO_DA_MOB}`]: { corpo: { id: ALUNO_DA_MOB, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_DA_MOB}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: detalhe },
    [`POST /planos-mobilidade/${MOB_ID}/validar`]: { corpo: { erros: [], avisos: [] } },
    [`GET /receitas/${MODELO_DE_MOB}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(contexto === 'aluno' ? `/treinador/mobilidades/${MOB_ID}/editar` : `/treinador/planejamento/modelo/${MODELO_DE_MOB}/editar`);
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

const secaoNaAba = (page: Page, titulo: string) => page.getByRole('tab', { name: new RegExp(`^${titulo}, `) });
const linhaDoItem = (page: Page, n: number, total: number, nome: string) => page.getByRole('button', { name: new RegExp(`^Item ${n} de ${total}: ${nome}`) });
/** Na estrutura do treino (14/12), em duas colunas o item escolhido fica sempre no centro (o "exercício escolhido" do treino): o
 * que não vem aberto sozinho é o foco num campo, que só o item novo e a pendência clicada recebem. */
const semFocoNumCampo = (page: Page) => expect(page.locator('input:focus, textarea:focus')).toHaveCount(0);

for (const contexto of CONTEXTOS) {
  test(`mobilidade do ${contexto} (1280): abre com a 1ª seção e o 1º item escolhidos, sem foco; trocar de seção escolhe o 1º; item novo e pendência abrem com foco; recarregar volta`, async ({ page }) => {
    const api = await abrirMobilidade(page, contexto, 1280);
    await expect(secaoNaAba(page, 'Aquecimento')).toHaveAttribute('aria-selected', 'true');
    await expect(abertas(page)).toHaveCount(1);
    await expect(abertas(page)).toContainText('Item 1 de 2 · Aquecimento');
    await semFocoNumCampo(page);

    await linhaDoItem(page, 2, 2, 'Lunge').click();
    await expect(abertas(page)).toContainText('Item 2 de 2 · Aquecimento');
    await secaoNaAba(page, 'Alongamento').click();
    await expect(abertas(page)).toHaveCount(1);
    await expect(abertas(page)).toContainText('Item 1 de 1 · Alongamento');
    await semFocoNumCampo(page);
    await secaoNaAba(page, 'Aquecimento').click();
    await expect(abertas(page)).toContainText('Item 1 de 2 · Aquecimento');
    await semFocoNumCampo(page);

    if (contexto === 'aluno') {
      // O botão de estado (valida e vai à primeira pendência) também abre o item dela com o foco no campo que falta.
      await page.getByRole('button', { name: /· Ir à primeira pendência$/ }).click();
      await expect(abertas(page)).toContainText('Item 2 de 2 · Aquecimento');
      await expect(page.getByRole('textbox', { name: 'Prescrição do item 2' })).toBeFocused();
      await linhaDoItem(page, 1, 2, 'Gato-vaca').click();
      await expect(abertas(page)).toContainText('Item 1 de 2 · Aquecimento');
    }

    // "Novo item": ele fica escolhido, com o foco no Nome.
    await page.getByRole('button', { name: 'Novo item', exact: true }).first().click();
    await expect(abertas(page)).toHaveCount(1);
    await expect(page.getByRole('textbox', { name: 'Nome do item 3' })).toBeFocused();

    await page.reload();
    await expect(page.getByTestId('titulo-das-secoes')).toBeVisible({ timeout: 30_000 });
    await expect(abertas(page)).toContainText('Item 1 de 2 · Aquecimento');
    await semFocoNumCampo(page);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`mobilidade do ${contexto} (390): uma seção por vez com os itens recolhidos; item novo abre com foco`, async ({ page }) => {
    const api = await abrirMobilidade(page, contexto, 390);
    await expect(linhaDoItem(page, 1, 2, 'Gato-vaca')).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);
    await secaoNaAba(page, 'Alongamento').click();
    await expect(linhaDoItem(page, 1, 1, 'Posterior')).toBeVisible();
    await expect(abertas(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Novo item', exact: true }).click();
    await expect(abertas(page)).toHaveCount(1);
    await expect(page.getByRole('textbox', { name: 'Nome do item 2' })).toBeFocused();
    expect(api.errosDaPagina).toEqual([]);
  });
}
