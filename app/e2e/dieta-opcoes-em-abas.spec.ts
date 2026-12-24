import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe, Refeicao } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Opções em abas (19/11; 25/11 à noite: a barra aparece também com uma opção, com o "+ Nova opção" tracejado no fim e o
 * ⋯ da aba aberta, que exclui): com duas ou mais opções, também a comparação dos totais; as abas seguem o padrão Tabs da
 * APG (setas, Home/End, a aberta com `aria-selected`) e a opção aberta fica na largura toda. Os alimentos são linhas
 * expansíveis (30/11): uma aberta por vez (a primeira nasce aberta), e o "Trocar alimento" (secundário compacto) fica no
 * formulário da aberta, embaixo da linha. Só dados fictícios.
 * Com `CAPTURAS=<pasta>`, guarda as telas (tema escuro).
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000e1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000e2';

const alimento = (id: string, nome: string, kcal: number, p: number, c: number, g: number, fibra: number | null): Alimento =>
  ({ id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, fibra, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null });
const PAO = alimento('f0000000-0000-4000-8000-0000000000e3', 'Pão fictício integral', 250, 9, 45, 3.5, 6.9);
const IOGURTE = alimento('f0000000-0000-4000-8000-0000000000e4', 'Iogurte fictício natural desnatado com granola e mel', 72, 4, 11, 1.3, 0.8);
const BANANA = alimento('f0000000-0000-4000-8000-0000000000e5', 'Banana fictícia', 98, 1.3, 26, 0.1, 2);
const AVEIA = alimento('f0000000-0000-4000-8000-0000000000e6', 'Aveia fictícia em flocos', 394, 14, 67, 8.5, null);
const ARROZ = alimento('f0000000-0000-4000-8000-0000000000e7', 'Arroz fictício', 128, 2.5, 28.1, 0.2, 1.6);
const FRANGO = alimento('f0000000-0000-4000-8000-0000000000e8', 'Frango fictício grelhado', 159, 32, 0, 2.5, null);
const BATATA = alimento('f0000000-0000-4000-8000-0000000000e9', 'Batata fictícia cozida', 52, 1.2, 11.9, 0, 1.3);
const ALIMENTOS = [PAO, IOGURTE, BANANA, AVEIA, ARROZ, FRANGO, BATATA];

const doAlimento = (uid: string, a: Alimento, quantidade: number): ItemDieta => {
  const f = quantidade / 100;
  const v = (x: number | null | undefined) => (x == null ? null : Math.round(x * f * 10) / 10);
  return { uid, alimentoId: a.id, nome: a.nome, quantidade, unidade: 'g', kcal: v(a.kcal), proteina: v(a.proteina), carboidrato: v(a.carboidrato), gordura: v(a.gordura), fibra: v(a.fibra), manual: false };
};

const CAFE: Refeicao = { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [
  { uid: 'cafe-a', rotulo: 'A', itens: [doAlimento('pao', PAO, 50), doAlimento('iogurte', IOGURTE, 170), doAlimento('banana', BANANA, 80), doAlimento('aveia', AVEIA, 30)] },
] };
const ALMOCO: Refeicao = { uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [
  { uid: 'almoco-a', rotulo: 'A', itens: [doAlimento('arroz', ARROZ, 150), doAlimento('frango', FRANGO, 120)] },
  { uid: 'almoco-b', rotulo: 'B', itens: [doAlimento('batata', BATATA, 250)] },
  { uid: 'almoco-c', rotulo: 'C', itens: [] },
] };
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [CAFE, ALMOCO],
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000ea', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

async function abrir(page: Page, largura: number, escuro = true) {
  await page.setViewportSize({ width: largura, height: 1000 });
  if (escuro) await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: ALIMENTOS },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    // A batata da opção B sem quantidade: o erro fica atrás de uma aba fechada.
    [`POST /planos-dieta/${PLANO_ID}/validar`]: { corpo: { erros: [{ caminho: 'refeicoes[1].opcoes[1].itens[0].quantidade', mensagem: 'Informe a quantidade.' }], avisos: [] } },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible();
  return api;
}

/** Abre a refeição: no PC pela lista (inspetor), no celular pelo cabeçalho do cartão. */
async function abrirRefeicao(page: Page, largura: number, posicao: number, titulo: string) {
  if (largura >= 1280) await page.getByRole('button', { name: new RegExp(`^Refeição ${posicao} de 2: ${titulo}`) }).click();
  else await page.getByRole('button', { name: `${titulo}, fechado` }).click();
}

const abasDoAlmoco = (page: Page) => page.getByRole('tablist', { name: 'Opções de 12:00 · Almoço' });
const aba = (page: Page, rotulo: string) => abasDoAlmoco(page).getByRole('tab', { name: new RegExp(`^Opção ${rotulo},`) });

/** A linha (botão disclosure) do alimento: o nome acessível começa pelo nome dele. */
const linhaDo = (escopo: Page | ReturnType<Page['locator']>, nome: string) =>
  escopo.getByRole('button', { name: new RegExp(`^${nome}, (quantidade|falta a quantidade)`) });

/** O primeiro fundo pintado do botão (ele ou o que está dentro dele). */
const fundoDe = (l: ReturnType<Page['getByRole']>) =>
  l.evaluate((el) => [el, ...el.querySelectorAll('*')].map((e) => getComputedStyle(e).backgroundColor).find((c) => c !== 'rgba(0, 0, 0, 0)'));
/** O círculo da aba: a letra e o fundo (preenchido na cor de ação só na aberta). */
const circuloDa = (page: Page, rotulo: string) => aba(page, rotulo).getByTestId('marcador-de-opcao')
  .evaluate((el) => ({ letra: el.textContent, fundo: getComputedStyle(el).backgroundColor }));
const sublinhadoDa = (page: Page, rotulo: string) => aba(page, rotulo).evaluate((el) => getComputedStyle(el).borderBottomColor);

/** Captura (só com `CAPTURAS`): a refeição inteira e, para o contexto, a janela com ela no topo. */
async function capturar(page: Page, id: string, nome: string) {
  const pasta = process.env.CAPTURAS;
  if (!pasta) return;
  const { width } = page.viewportSize() ?? { width: 1280 };
  await page.setViewportSize({ width, height: 1800 });
  const cartao = page.locator(`#refeicao-${id}`);
  // A barra do editor gruda no topo: a margem deixa o cabeçalho da refeição abaixo dela.
  await cartao.evaluate((el) => { el.style.scrollMarginTop = '180px'; el.scrollIntoView({ block: 'start' }); });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
  await page.setViewportSize({ width, height: 1000 });
}

for (const largura of [1280, 390, 1920]) {
  test(`uma opção com a barra, três opções em abas com a comparação, a aberta na largura toda (${largura}, escuro)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    if (largura < 1280) await abrirRefeicao(page, largura, 1, '07:00 · Café da manhã');
    const cafe = page.locator('#refeicao-cafe');
    // Uma opção: a barra com a A e o "+ Nova opção", sem comparação. Os quatro alimentos são linhas expansíveis, todas
    // recolhidas ao abrir (11/12); aberta a primeira, só ela tem o "Trocar alimento" (uma aberta por vez).
    await expect(cafe.getByRole('tablist').getByRole('tab')).toHaveCount(1);
    await expect(cafe.getByRole('group', { name: 'Comparação das opções' })).toHaveCount(0);
    await expect(cafe.getByRole('button', { name: 'Adicionar opção em 07:00 · Café da manhã' })).toBeVisible();
    for (const a of [PAO, IOGURTE, BANANA, AVEIA]) await expect(linhaDo(cafe, a.nome)).toHaveAttribute('aria-expanded', 'false');
    await linhaDo(cafe, PAO.nome).click();
    for (const a of [PAO, IOGURTE, BANANA, AVEIA]) await expect(linhaDo(cafe, a.nome)).toHaveAttribute('aria-expanded', a === PAO ? 'true' : 'false');
    await expect(cafe.getByRole('button', { name: /^Trocar alimento: / })).toHaveCount(1);
    await expect(cafe.getByRole('button', { name: `Trocar alimento: ${PAO.nome}` })).toBeVisible();
    await linhaDo(cafe, IOGURTE.nome).click();
    await expect(linhaDo(cafe, IOGURTE.nome)).toHaveAttribute('aria-expanded', 'true');
    await expect(linhaDo(cafe, PAO.nome)).toHaveAttribute('aria-expanded', 'false');
    await expect(cafe.getByRole('button', { name: /^Trocar alimento: / })).toHaveCount(1);
    await expect(cafe.getByRole('button', { name: `Trocar alimento: ${IOGURTE.nome}` })).toBeVisible();
    await capturar(page, 'cafe', `1-opcao-4-alimentos-${largura}-escuro`);

    await abrirRefeicao(page, largura, 2, '12:00 · Almoço');
    const almoco = page.locator('#refeicao-almoco');
    await expect(abasDoAlmoco(page).getByRole('tab')).toHaveCount(3);
    await expect(aba(page, 'A')).toHaveAttribute('aria-selected', 'true');
    await expect(aba(page, 'A')).toHaveAccessibleName('Opção A, 383 kcal, conta no total do dia');
    await expect(aba(page, 'C')).toHaveAccessibleName('Opção C, vazia');
    await expect(almoco.getByText('Cada opção substitui a refeição inteira: o aluno escolhe uma.')).toBeVisible();
    const comparacao = almoco.getByRole('group', { name: 'Comparação das opções' });
    await expect(comparacao.getByRole('button', { name: /^Opção / })).toHaveCount(3);
    // O painel da aba: rótulo dela no `tabpanel` (Radix liga o painel à aba).
    await expect(almoco.getByRole('tabpanel', { name: /^Opção A,/ })).toBeVisible();
    await expect(almoco.getByRole('group', { name: 'Total da opção A' })).toBeVisible();
    // 25/11: o "+ Nova opção" é um só, tracejado e sem fundo. 30/11: o "Novo alimento" também (a última linha da lista,
    // como o "+ Nova série" do treino), na largura toda da lista e neutro (o "Adicionar refeição" segue com fundo).
    // Cada aba começa pelo círculo com a letra, preenchido na cor da aba aberta (a do sublinhado) só nela; com poll,
    // porque a cor transita.
    const mais = almoco.getByRole('button', { name: 'Adicionar opção em 12:00 · Almoço' });
    await expect(mais).toHaveCount(1);
    expect(await fundoDe(mais)).toBeUndefined();
    const novo = almoco.getByRole('button', { name: 'Novo alimento na opção A', exact: true });
    await expect(novo).toHaveCount(1);
    expect(await fundoDe(novo)).toBeUndefined();
    expect(await novo.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('dashed');
    expect(await fundoDe(page.getByRole('button', { name: 'Adicionar refeição' }))).toBeDefined();
    // Na largura toda: a mesma largura da faixa do alimento (o primeiro ancestral da linha com cantos de 12 px).
    const larguraDaFaixa = await linhaDo(almoco, ARROZ.nome).evaluate((el) => {
      let no: HTMLElement | null = el.parentElement;
      while (no && !(getComputedStyle(no).borderTopLeftRadius === '12px' && getComputedStyle(no).borderTopWidth === '1px')) no = no.parentElement;
      return no?.getBoundingClientRect().width ?? 0;
    });
    expect(Math.abs((await caixaParada(novo))!.width - larguraDaFaixa)).toBeLessThan(2);
    await expect.poll(async () => (await circuloDa(page, 'A')).fundo === (await sublinhadoDa(page, 'A'))).toBe(true);
    expect((await circuloDa(page, 'A')).letra).toBe('A');
    await expect.poll(async () => (await circuloDa(page, 'B')).fundo).toBe('rgba(0, 0, 0, 0)');
    await capturar(page, 'almoco', `3-opcoes-aba-A-${largura}-escuro`);

    await aba(page, 'B').click();
    await expect(aba(page, 'B')).toHaveAttribute('aria-selected', 'true');
    await expect(almoco.getByRole('group', { name: 'Total da opção B' })).toBeVisible();
    await expect.poll(async () => (await circuloDa(page, 'B')).fundo === (await sublinhadoDa(page, 'B'))).toBe(true);
    await expect.poll(async () => (await circuloDa(page, 'A')).fundo).toBe('rgba(0, 0, 0, 0)');
    await expect(almoco.getByRole('group', { name: 'Total da opção A' })).toHaveCount(0);
    await expect(almoco.getByText(FRANGO.nome, { exact: true })).toHaveCount(0);
    // A aba aberta cabe inteira na faixa das abas (o selo da A vai na linha de baixo); em 1280, as três cabem.
    const faixa = (await caixaParada(almoco.getByTestId('faixa-das-abas')))!;
    const dentro = async (rotulo: string) => {
      const c = (await caixaParada(aba(page, rotulo)))!;
      return c.x >= faixa.x - 1 && c.x + c.width <= faixa.x + faixa.width + 1;
    };
    expect(await dentro('B')).toBe(true);
    if (largura >= 1280) for (const r of ['A', 'C']) expect(await dentro(r)).toBe(true);
    await capturar(page, 'almoco', `3-opcoes-aba-B-${largura}-escuro`);

    if (largura >= 1280) {
      // Tabela (em 1280 com o menu aberto desde 20/11): cada número do total e da linha recolhida embaixo da coluna dele;
      // o "Trocar alimento" no formulário da linha aberta (o arroz, a primeira), abaixo dela.
      await aba(page, 'A').click();
      const titulo = (await caixaParada(almoco.getByTestId('cabecalho-dos-alimentos').getByText('Kcal', { exact: true })))!;
      // O total (01/12) leva a unidade junto do número ("383 kcal"): é ela que termina na borda da coluna.
      const total = (await caixaParada(almoco.getByRole('group', { name: 'Total da opção A' }).getByText('kcal', { exact: true })))!;
      expect(Math.abs(total.x + total.width - (titulo.x + titulo.width))).toBeLessThan(2);
      const kcalDoFrango = (await caixaParada(linhaDo(almoco, FRANGO.nome).getByText('191', { exact: true })))!;
      expect(Math.abs(kcalDoFrango.x + kcalDoFrango.width - (titulo.x + titulo.width))).toBeLessThan(2);
      // Pela linha: em 1920 a prévia do aluno pode abrir ao lado e repetir o nome.
      // Nada nasce aberto (11/12): abre o arroz.
      await linhaDo(almoco, ARROZ.nome).click();
      const nome = (await caixaParada(linhaDo(almoco, ARROZ.nome).getByText(ARROZ.nome, { exact: true })))!;
      const editor = almoco.getByRole('region', { name: `Editando ${ARROZ.nome}` });
      const trocar = (await caixaParada(editor.getByRole('button', { name: `Trocar alimento: ${ARROZ.nome}` })))!;
      expect(trocar.y).toBeGreaterThan(nome.y + nome.height - 1);
      expect(trocar.x).toBeGreaterThanOrEqual(nome.x - 2);
    }
    // Nada passa da janela.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('Desfazer do alimento removido fica à vista, perto da lista (390)', async ({ page }) => {
  await abrir(page, 390, false);
  await abrirRefeicao(page, 390, 1, '07:00 · Café da manhã');
  // A aveia (a quarta) está recolhida: o "Excluir alimento" fica no rodapé da linha aberta (o ⋯ também exclui).
  await expect(page.getByRole('button', { name: `Remover ${AVEIA.nome}` })).toHaveCount(0);
  await linhaDo(page, AVEIA.nome).click();
  await page.getByRole('button', { name: `Remover ${AVEIA.nome}` }).click();
  await expect(page.getByText(`Alimento “${AVEIA.nome}” removido.`)).toBeInViewport();
});

test('teclado nas abas (APG): setas movem e abrem, Home e End vão às pontas', async ({ page }) => {
  await abrir(page, 1280, false);
  await abrirRefeicao(page, 1280, 2, '12:00 · Almoço');
  await aba(page, 'A').focus();
  await page.keyboard.press('ArrowRight');
  await expect(aba(page, 'B')).toBeFocused();
  await expect(aba(page, 'B')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(aba(page, 'C')).toBeFocused();
  await expect(aba(page, 'C')).toHaveAttribute('aria-selected', 'true');
  await capturar(page, 'almoco', 'foco-na-aba-C-1280-claro');
  await page.keyboard.press('Home');
  await expect(aba(page, 'A')).toHaveAttribute('aria-selected', 'true');
  // Só a aba aberta entra na ordem do Tab.
  await expect(aba(page, 'B')).toHaveAttribute('tabindex', '-1');
  await expect(aba(page, 'A')).toHaveAttribute('tabindex', '0');
});

test('criar abre a opção nova com o foco na aba; o ⋯ exclui, pede confirmação com itens e abre a vizinha; Desfazer devolve', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, false);
  // Com uma opção só, o "+ Nova opção" cria a B, aberta e com o foco.
  await page.getByRole('button', { name: 'Adicionar opção em 07:00 · Café da manhã' }).click();
  const abaNova = page.getByRole('tablist', { name: 'Opções de 07:00 · Café da manhã' }).getByRole('tab', { name: /^Opção B,/ });
  await expect(abaNova).toHaveAttribute('aria-selected', 'true');
  await expect(abaNova).toBeFocused();
  await expect(page.getByText('Nenhum alimento nesta opção ainda. Adicione um da biblioteca ou um item manual.')).toBeVisible();

  await abrirRefeicao(page, 1280, 2, '12:00 · Almoço');
  await aba(page, 'B').click();
  await page.getByRole('button', { name: 'Mais ações da opção B' }).click();
  await page.getByText('Excluir opção', { exact: true }).click();
  const dialogo = page.getByRole('alertdialog', { name: 'Excluir a opção B?' });
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('button', { name: 'Excluir opção' }).click();
  // A letra segue a posição (26/11): a C vira a B ao excluir a B, e não sobra C.
  await expect(aba(page, 'C')).toHaveCount(0);
  // A vizinha (a antiga C, que agora é a B, a segunda) abre com o foco nela.
  await expect(aba(page, 'B')).toHaveAttribute('aria-selected', 'true');
  await expect(aba(page, 'B')).toBeFocused();
  await expect(page.getByText('Opção B removida.')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(aba(page, 'B')).toHaveCount(1);

  // A C está vazia: sai sem perguntar.
  await aba(page, 'C').click();
  await page.getByRole('button', { name: 'Mais ações da opção C' }).click();
  await page.getByText('Excluir opção', { exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(aba(page, 'C')).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('a linha da comparação abre a aba; a validação abre a opção com o erro e a aba avisa', async ({ page }) => {
  await abrir(page, 1280, false);
  await abrirRefeicao(page, 1280, 2, '12:00 · Almoço');
  const comparacao = page.locator('#refeicao-almoco').getByRole('group', { name: 'Comparação das opções' });
  await comparacao.getByRole('button', { name: /^Opção C: vazia/ }).click();
  await expect(aba(page, 'C')).toHaveAttribute('aria-selected', 'true');
  await expect(comparacao.getByRole('button', { name: /^Opção C: vazia/ })).toHaveAttribute('aria-current', 'true');
  await capturar(page, 'almoco', '3-opcoes-aba-C-vazia-1280-claro');

  await aba(page, 'A').click();
  await page.getByRole('button', { name: 'Validar', exact: true }).click();
  await expect(aba(page, 'B')).toHaveAttribute('aria-selected', 'true');
  await expect(aba(page, 'B')).toHaveAccessibleName(/com problema a corrigir$/);
  // O alimento com o erro só abre pela pendência clicada (11/12: validar não abre linha), com o campo da quantidade à vista.
  await expect(linhaDo(page, BATATA.nome)).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: /· ir ao primeiro$/ }).click();
  await expect(linhaDo(page, BATATA.nome)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('region', { name: `Editando ${BATATA.nome}` }).getByRole('textbox', { name: 'Quantidade', exact: true })).toBeVisible();
  await capturar(page, 'almoco', 'erro-na-aba-B-1280-claro');
});
