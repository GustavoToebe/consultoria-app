import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita, Refeicao } from '../src/api/tipos';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/*
 * Folha "Modelo de dieta" do editor de dieta (01/12, no padrão da "Usar semana de treino"): no PC, lista (busca, abas Todos ·
 * Padrão do app · Da consultoria, chips de objetivo, uma linha por modelo com a kcal do dia) e prévia fixa lado a lado
 * (refeições, itens, total do dia com kcal e macros; variações por dia uma de cada vez), rodapé fixo com o aviso, "Usar
 * este modelo" e "Cancelar"; no celular, a lista e a prévia em passos, com "Voltar à lista". Depois de usar, o "Desfazer"
 * vem na barra do editor. Só dados fictícios; nada chega ao banco.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000002d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000002d2';

const item = (uid: string, nome: string, quantidade: number, unidade: ItemDieta['unidade'], kcal: number | null, p: number, c: number, g: number): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade, unidade, kcal, proteina: p, carboidrato: c, gordura: g, manual: false });
const refeicao = (uid: string, nome: string, horario: string, itens: ItemDieta[]): Refeicao =>
  ({ uid, nome, horario, observacao: null, modoDePreparo: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }] });
const conteudo = (parcial: Partial<ConteudoDieta>): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null,
  refeicoes: [], variacoes: [], suplementacao: [], ergogenicos: null, ...parcial,
});
const modelo = (id: string, nome: string, origem: Receita['origem'], c: ConteudoDieta, descricao: string | null = null): Receita =>
  ({ id, tipo: 'PLANO_DIETA', origem, nome, descricao, pastaId: null, ordem: 1, versao: 1, conteudo: c });

// Dia de 1036 kcal: P 93, C 125, G 16.
const DIA = [
  refeicao('cafe', 'Café da manhã', '07:00', [item('c1', 'Aveia fictícia', 40, 'g', 150, 5, 27, 3), item('c2', 'Banana fictícia', 1, 'un', 96, 1, 23, 0)]),
  refeicao('almoco', 'Almoço', '12:00', [item('a1', 'Arroz fictício', 120, 'g', 150, 3, 34, 0), item('a2', 'Frango fictício', 120, 'g', 190, 37, 0, 4), item('a3', 'Salada fictícia', 80, 'g', 20, 1, 3, 0)]),
  refeicao('lanche', 'Lanche', '16:00', [item('l1', 'Iogurte fictício', 170, 'g', 100, 10, 8, 3)]),
  refeicao('jantar', 'Jantar', '20:00', [item('j1', 'Batata fictícia', 150, 'g', 130, 3, 30, 0), item('j2', 'Peixe fictício', 150, 'g', 200, 33, 0, 6)]),
];
const CEIA: Refeicao = {
  uid: 'ceia', nome: 'Ceia', horario: '22:30', observacao: null, modoDePreparo: null, opcoes: [
    { uid: 'ceia-a', rotulo: 'A', itens: [item('s1', 'Pasta de amendoim fictícia', 30, 'g', null, 7, 6, 15)] },
    { uid: 'ceia-b', rotulo: 'B', itens: [item('s2', 'Castanha fictícia', 20, 'g', 130, 3, 3, 12)] },
  ],
};
const EMAGRECIMENTO = modelo('r0000000-0000-4000-8000-0000000002e1', 'Emagrecimento 1800 kcal', 'PADRAO', conteudo({ objetivo: 'Emagrecimento', refeicoes: DIA }), 'Modelo-rascunho para o treinador revisar e ajustar.');
const MANUTENCAO = modelo('r0000000-0000-4000-8000-0000000002e2', 'Manutenção 2200 kcal', 'PADRAO', conteudo({
  objetivo: 'Manutenção',
  variacoes: [
    { uid: 'v-treino', rotulo: 'Dia de treino', dias: [1, 3, 5], refeicoes: [...DIA, refeicao('pos', 'Pós-treino', '18:30', [item('p1', 'Whey fictício', 30, 'g', 120, 24, 3, 2)])] },
    { uid: 'v-descanso', rotulo: 'Descanso', dias: [2, 4, 6], refeicoes: DIA.slice(0, 3) },
  ],
}), 'Modelo-rascunho para o treinador revisar e ajustar.');
const HIPERTROFIA = modelo('r0000000-0000-4000-8000-0000000002e3', 'Hipertrofia da casa', 'CONSULTORIA', conteudo({ objetivo: 'Ganho de massa', refeicoes: [...DIA, CEIA] }));
const CASA = modelo('r0000000-0000-4000-8000-0000000002e4', 'Dieta da casa fictícia', 'CONSULTORIA', conteudo({ refeicoes: DIA.slice(1) }), 'Base para quem treina de manhã.');
const MODELOS = [EMAGRECIMENTO, MANUTENCAO, HIPERTROFIA, CASA];

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo({ objetivo: 'Objetivo do plano fictício', refeicoes: DIA.slice(0, 2) }),
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000002d3', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrir(page: Page, { largura, altura, tema = 'ESCURO', modelos = MODELOS, erroNaLista = false }: {
  largura: number; altura?: number; tema?: 'CLARO' | 'ESCURO'; modelos?: Receita[]; erroNaLista?: boolean;
}) {
  await page.setViewportSize({ width: largura, height: altura ?? (largura >= 1280 ? 1080 : 844) });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  let falhar = erroNaLista;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'MODELO_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    'GET /receitas': (p, route) => {
      if (p.busca.get('tipo') !== 'PLANO_DIETA') return json(route, []);
      if (falhar) { falhar = false; const e = erroApi(500, 'Erro interno.'); return json(route, e.corpo, e.status); }
      return json(route, modelos);
    },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible();
  await page.getByRole('button', { name: 'Modelos prontos', exact: true }).first().click();
  await page.getByRole('dialog', { name: 'Modelos prontos' }).getByRole('button', { name: 'Usar modelo de dieta', exact: true }).click();
  return api;
}

const folha = (page: Page) => page.getByRole('dialog', { name: 'Modelo de dieta' });
const opcao = (page: Page, nome: string) => folha(page).getByRole('option', { name: new RegExp(`^${nome}:`) });
const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const AVISO = 'As refeições do plano, e as variações por dia, serão trocadas pelas do modelo. O objetivo, as orientações, as observações, a água e a suplementação ficam.';

for (const tema of ['ESCURO', 'CLARO'] as const) {
  for (const largura of [1920, 1280]) {
    test(`modelo de dieta no PC: abas, chips, prévia com total e variação, setas + Enter e desfazer (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const api = await abrir(page, { largura, tema });
      const f = folha(page);
      expect(Math.round((await caixaParada(f))!.width)).toBe(1100);
      await expect(f.getByRole('tab', { name: 'Todos (4)', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(f.getByRole('tab', { name: 'Padrão do app (2)', exact: true })).toBeVisible();
      await expect(f.getByRole('tab', { name: 'Da consultoria (2)', exact: true })).toBeVisible();
      await expect(f.getByRole('option')).toHaveCount(4);
      // Uma linha por modelo com a kcal do dia; com variações, a faixa; item sem kcal, "—" (nunca 0).
      await expect(opcao(page, 'Emagrecimento 1800 kcal')).toHaveAttribute('aria-selected', 'true');
      await expect(opcao(page, 'Emagrecimento 1800 kcal').getByText('1036 kcal · 4 refeições', { exact: true })).toBeVisible();
      await expect(opcao(page, 'Manutenção 2200 kcal').getByText('706 a 1156 kcal · 2 variações', { exact: true })).toBeVisible();
      // A ceia só tem um item sem kcal: a soma é a dos outros (1036) com o selo "parcial" ao lado da opção, nunca "—" (03/12).
      await expect(opcao(page, 'Hipertrofia da casa').getByText('1036 kcal · 5 refeições', { exact: true })).toBeVisible();
      const selo = f.getByRole('button', { name: 'Parcial: itens sem valor', exact: true });
      await expect(selo).toHaveCount(1);
      const itens = f.getByTestId('itens-sem-valor');
      await selo.click(); // a lista rola: o selo mostra os itens sem kcal em linha, sem balão
      await expect(itens).toHaveText('Pasta de amendoim fictícia sem kcal.');
      await page.keyboard.press('Escape');
      await expect(itens).toHaveCount(0);
      await expect(f).toBeVisible(); // o Esc do selo não fecha a folha
      await expect(f.getByRole('listbox', { name: 'Modelos de dieta' }).getByRole('button', { name: /Usar este modelo/ })).toHaveCount(0);
      // Prévia: nome, origem e objetivo, total do dia com macros e as refeições com os itens.
      const previa = f.getByRole('region', { name: 'Prévia do modelo' });
      await expect(previa.getByRole('heading', { name: 'Emagrecimento 1800 kcal' })).toBeVisible();
      await expect(previa.getByText('Padrão do app · Emagrecimento', { exact: true })).toBeVisible();
      await expect(previa.getByText('1036 kcal', { exact: true })).toBeVisible();
      await expect(previa.getByText('P 93,0 g', { exact: true })).toBeVisible();
      await expect(previa.getByRole('list', { name: 'Refeições do modelo' }).getByRole('listitem')).toHaveCount(4);
      await expect(previa.getByText('Frango fictício', { exact: true })).toBeVisible();
      await expect(previa.getByText('120 g', { exact: true }).first()).toBeVisible();
      // Rodapé: o aviso uma vez e as duas ações.
      await expect(f.getByText(AVISO, { exact: true })).toHaveCount(1);
      await expect(f.getByRole('button', { name: 'Usar este modelo: Emagrecimento 1800 kcal', exact: true })).toBeEnabled();
      await expect(f.getByRole('button', { name: 'Cancelar', exact: true })).toBeVisible();
      expect(await semRolagemDeLado(page)).toBe(true);

      // Variações: uma de cada vez, nunca somadas; dia sem variação dito.
      await opcao(page, 'Manutenção 2200 kcal').click();
      await expect(previa.getByText('Sem dieta marcada: Dom.', { exact: true })).toBeVisible();
      await expect(previa.getByRole('group', { name: 'Total do dia · Dia de treino' })).toBeVisible();
      await expect(previa.getByText('1156 kcal', { exact: true })).toBeVisible();
      await previa.getByRole('radio', { name: /^Descanso/ }).click();
      await expect(previa.getByRole('group', { name: 'Total do dia · Descanso' })).toBeVisible();
      await expect(previa.getByText('706 kcal', { exact: true })).toBeVisible();
      await expect(previa.getByRole('list', { name: 'Refeições do modelo' }).getByRole('listitem')).toHaveCount(3);

      // Item sem kcal: o total soma só os itens com kcal, com "(parcial)" (hotfix de 01/12), e o aviso; a ceia, só com ele,
      // fica "— kcal"; a opção B não entra no total.
      await opcao(page, 'Hipertrofia da casa').click();
      await expect(previa.getByText('1036 kcal (parcial)', { exact: true })).toBeVisible();
      await expect(previa.getByText('— kcal', { exact: true }).first()).toBeVisible();
      await expect(previa.getByText(/^1 item da opção A sem kcal/)).toBeVisible();
      await expect(previa.getByText('Mostrando a opção A; mais 1 opção no modelo.', { exact: true })).toBeVisible();
      await expect(previa.getByText('Sem valor nutricional', { exact: true })).toBeVisible();

      // Chip de objetivo: só os de ganho de massa; a escolha vai ao que sobrou.
      await f.getByRole('radio', { name: 'Ganho de massa', exact: true }).click();
      await expect(f.getByRole('option')).toHaveCount(1);
      await expect(opcao(page, 'Hipertrofia da casa')).toHaveAttribute('aria-selected', 'true');
      await f.getByRole('radio', { name: 'Todos', exact: true }).click();
      // Aba da consultoria: só as duas, o modelo sem objetivo incluído.
      await f.getByRole('tab', { name: 'Da consultoria (2)', exact: true }).click();
      await expect(f.getByRole('option')).toHaveCount(2);
      await f.getByRole('tab', { name: 'Todos (4)', exact: true }).click();

      // Setas trocam a escolha (sem dar a volta) e Enter usa uma vez só.
      await opcao(page, 'Emagrecimento 1800 kcal').click();
      await opcao(page, 'Emagrecimento 1800 kcal').focus();
      await page.keyboard.press('ArrowDown');
      await expect(opcao(page, 'Manutenção 2200 kcal')).toHaveAttribute('aria-selected', 'true');
      await expect(opcao(page, 'Manutenção 2200 kcal')).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(opcao(page, 'Emagrecimento 1800 kcal')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(f).toHaveCount(0);
      await expect(page.getByText('Modelo “Emagrecimento 1800 kcal” aplicado.', { exact: true })).toHaveCount(1);
      await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)4 refeiç/ })).toBeVisible();
      // O "Desfazer" da barra do editor volta às refeições de antes.
      await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
      await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible();
      expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
      expect(api.errosDaPagina).toEqual([]);
      expect(api.naoTratadas).toEqual([]);
    });
  }
}

for (const tema of ['ESCURO', 'CLARO'] as const) {
  test(`modelo de dieta no celular: lista, prévia por cima, Voltar e usar (390px, ${tema.toLowerCase()})`, async ({ page }) => {
    const api = await abrir(page, { largura: 390, tema });
    const f = folha(page);
    await expect(f.getByRole('option')).toHaveCount(4);
    // Na lista não há ações: elas aparecem na prévia.
    await expect(f.getByRole('button', { name: /^Usar este modelo/ })).toHaveCount(0);
    expect(await semRolagemDeLado(page)).toBe(true);
    await opcao(page, 'Manutenção 2200 kcal').click();
    await expect(f.getByRole('heading', { name: 'Manutenção 2200 kcal' })).toBeVisible();
    await expect(f.getByRole('option')).toHaveCount(0);
    await expect(f.getByRole('group', { name: 'Total do dia · Dia de treino' })).toBeVisible();
    await expect(f.getByText(AVISO, { exact: true })).toBeVisible();
    expect(await semRolagemDeLado(page)).toBe(true);
    // "Voltar à lista", o X e o voltar do navegador voltam à lista sem fechar.
    await f.getByRole('button', { name: 'Voltar à lista', exact: true }).click();
    await expect(opcao(page, 'Manutenção 2200 kcal')).toHaveAttribute('aria-selected', 'true');
    await opcao(page, 'Manutenção 2200 kcal').click();
    await f.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(f.getByRole('option')).toHaveCount(4);
    await opcao(page, 'Dieta da casa fictícia').click();
    await page.goBack();
    await expect(opcao(page, 'Dieta da casa fictícia')).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(new RegExp(PLANO_ID));
    await opcao(page, 'Dieta da casa fictícia').click();
    await f.getByRole('button', { name: 'Usar este modelo: Dieta da casa fictícia', exact: true }).click();
    await expect(f).toHaveCount(0);
    await expect(page.getByText('Modelo “Dieta da casa fictícia” aplicado.', { exact: true })).toBeVisible();
    await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)3 refeiç/ })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(PLANO_ID));
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('modelo de dieta: rodapé parado em 1366×768, busca e chip sem resultado, Cancelar fecha sem mudar nada', async ({ page }) => {
  const api = await abrir(page, { largura: 1366, altura: 768, tema: 'CLARO' });
  const f = folha(page);
  const usar = f.getByRole('button', { name: /^Usar este modelo/ });
  const antes = (await caixaParada(usar))!;
  const pe = async () => { const b = (await caixaParada(f))!; return b.y + b.height; };
  const peAntes = await pe();
  expect(antes.y + antes.height).toBeLessThanOrEqual(768);
  // O corpo da folha não rola: só a lista e a prévia (as partes têm altura fixa).
  const corpoRola = () => f.evaluate((dialogo) => {
    const rolavel = [...dialogo.querySelectorAll<HTMLElement>('*')].find((el) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowY));
    return rolavel ? rolavel.scrollHeight > rolavel.clientHeight + 1 : false;
  });
  expect(await corpoRola()).toBe(false);
  const busca = f.getByRole('textbox', { name: 'Buscar modelo', exact: true });
  await f.getByRole('radio', { name: 'Ganho de massa', exact: true }).click();
  await expect(f.getByRole('option')).toHaveCount(1);
  expect((await caixaParada(usar))!.y).toBe(antes.y);
  await f.getByRole('radio', { name: 'Todos', exact: true }).click();
  await busca.fill('nada assim');
  await expect(f.getByText('Nenhum modelo com essa busca.', { exact: true })).toBeVisible();
  await expect(f.getByRole('button', { name: 'Usar este modelo', exact: true })).toBeDisabled();
  // O motivo sob o botão desabilitado faz a folha crescer para cima (`ui/ancoraDoRodape`): o pé da folha fica.
  expect(await pe()).toBe(peAntes);
  expect(await corpoRola()).toBe(false);
  await f.getByRole('button', { name: 'Limpar busca', exact: true }).click();
  expect((await caixaParada(usar))!.y).toBe(antes.y);
  await f.getByRole('radio', { name: 'Ganho de massa', exact: true }).click();
  await busca.fill('emagrecimento');
  await expect(f.getByText('Nenhum modelo de ganho de massa nessa busca.', { exact: true })).toBeVisible();
  await f.getByRole('button', { name: 'Mostrar todos os objetivos', exact: true }).click();
  await expect(opcao(page, 'Emagrecimento 1800 kcal')).toBeVisible();
  expect((await caixaParada(usar))!.y).toBe(antes.y);
  await f.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(f).toHaveCount(0);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible();
  expect(api.naoTratadas).toEqual([]);
});

test('modelo de dieta: erro ao carregar com "Tentar de novo" e consultoria sem modelos', async ({ page }) => {
  await abrir(page, { largura: 1280, erroNaLista: true });
  const f = folha(page);
  await f.getByRole('button', { name: 'Tentar de novo', exact: true }).click();
  await expect(f.getByRole('option')).toHaveCount(4);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  const outra = await page.context().newPage();
  await abrir(outra, { largura: 1280, modelos: [] });
  await expect(folha(outra).getByText('Nenhum modelo de dieta ainda', { exact: true })).toBeVisible();
  await expect(folha(outra).getByRole('button', { name: /^Usar este modelo/ })).toHaveCount(0);
});
