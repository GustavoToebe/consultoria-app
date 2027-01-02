import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';
import { tocarNaBarra } from './barra-do-editor-apoio';
import { caixaParada } from './layoutEstavel';

/**
 * Dieta em tabela (18/11; em 1280 com o menu aberto desde 20/11; linhas expansíveis desde 30/11, no padrão das séries do
 * treino): o cabeçalho de colunas uma vez e cada alimento numa linha recolhida (o número, o nome com os selos, a
 * quantidade e os números sem o "g", o chevron e o ⋯), com uma aberta por vez (a primeira nasce aberta) e, embaixo dela,
 * o formulário (desde 14/12, o cabeçalho com o "Trocar" e as colunas "Quanto" e "Substitutos") e o rodapé "Excluir alimento" e "Fechar edição" (sem prévia
 * própria desde 01/12, D7). Estreita (390), a linha vira texto corrido, sem cabeçalho.
 * Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000b1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000b2';

const alimento = (id: string, nome: string, kcal: number, p: number, c: number, g: number): Alimento =>
  ({ id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null });
const ARROZ = alimento('f0000000-0000-4000-8000-0000000000b3', 'Arroz fictício', 128, 2.5, 28.1, 0.2);
const FRANGO = alimento('f0000000-0000-4000-8000-0000000000b4', 'Frango fictício grelhado em tiras', 159, 32, 0, 2.5);
const SALADA = 'Salada fictícia';
const MOLHO = 'Molho fictício';

const biblioteca = (uid: string, a: Alimento, quantidade: number | null): ItemDieta => {
  const f = quantidade === null ? null : quantidade / 100;
  const v = (x: number | null) => (f === null || x === null ? null : Math.round(x * f * 10) / 10);
  return { uid, alimentoId: a.id, nome: a.nome, quantidade, unidade: 'g', kcal: v(a.kcal), proteina: v(a.proteina), carboidrato: v(a.carboidrato), gordura: v(a.gordura), manual: false };
};
const manual = (uid: string, nome: string, quantidade: number | null): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade, unidade: 'g', kcal: 45, proteina: 1.2, carboidrato: 6, gordura: 1.8, manual: true });

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [
    biblioteca('arroz', ARROZ, 150),
    biblioteca('frango', FRANGO, null),
    manual('salada', SALADA, 80),
    manual('molho', MOLHO, 0),
  ] }] }],
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000b5', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};
/** O que a validação aponta: a quantidade que falta (âmbar) e a quantidade zero (vermelho). */
const PROBLEMAS = [
  { caminho: 'refeicoes[0].opcoes[0].itens[1].quantidade', mensagem: 'Informe a quantidade.' },
  { caminho: 'refeicoes[0].opcoes[0].itens[3].quantidade', mensagem: 'Quantidade precisa ser maior que zero.' },
];

async function abrir(page: Page, largura: number, { escuro = false, previa }: { escuro?: boolean; previa?: 'SEMPRE_ABERTA' | 'SEMPRE_MINIMIZADA' } = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const preferencias = { ...(escuro ? { tema: 'ESCURO' } : {}), ...(previa ? { previaNoEditor: previa } : {}) };
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify(preferencias)]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [ARROZ, FRANGO] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    // "Validar" salva antes quando há alteração (o teste da tabela digita a quantidade): o rascunho volta como foi enviado.
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: (pedido, route) => route.fulfill({ json: {
      ...DETALHE, rascunho: (pedido.corpo as { conteudo: ConteudoDieta }).conteudo,
      plano: { ...DETALHE.plano, versao: DETALHE.plano.versao + 1, rascunhoAlteradoDepoisDePublicar: true },
    } }),
    [`POST /planos-dieta/${PLANO_ID}/validar`]: { corpo: { erros: PROBLEMAS, avisos: [] } },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)1 refeiç/ })).toBeVisible();
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  if (await fechada.count()) await fechada.click();
  await expect(linha(page, ARROZ.nome)).toBeVisible();
  return api;
}

const opcoes = (page: Page) => page.getByTestId('opcoes-da-refeicao');
const cabecalho = (page: Page) => page.getByTestId('cabecalho-dos-alimentos');
/** A linha recolhida do alimento (botão disclosure): o nome acessível começa pelo nome dele. */
// O item sem kcal e macros (14/12) diz isso logo depois do nome.
const linha = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}, (sem kcal e macros, não entra no total, )?(quantidade|falta a quantidade)`) });
const linhas = (page: Page) => page.getByRole('button', { name: /, (quantidade|falta a quantidade)/ });
/** O editor do alimento aberto (região nomeada, embaixo da linha). */
const editor = (page: Page, nome: string) => page.getByRole('region', { name: `Editando ${nome}` });

/** Cor do contorno da faixa do item (o primeiro ancestral da linha com cantos de 12 px e contorno de 1 px). */
const contornoDaFaixa = (page: Page, nome: string) =>
  linha(page, nome).evaluate((el) => {
    let no: HTMLElement | null = el.parentElement;
    while (no && !(getComputedStyle(no).borderTopLeftRadius === '12px' && getComputedStyle(no).borderTopWidth === '1px')) no = no.parentElement;
    return no ? getComputedStyle(no).borderTopColor : null;
  });

const TRANSPARENTE = 'rgba(0, 0, 0, 0)';

/**
 * "Validar" acha os dois problemas: os itens com problema ganham o contorno na cor dele (âmbar falta, vermelho zero); a
 * pendência clicada (11/12: validar não abre linha) abre o primeiro deles (o frango, sem quantidade), com o campo à vista;
 * os outros ficam sem contorno.
 */
async function validarComProblemas(page: Page) {
  await tocarNaBarra(page, 'Validar');
  await page.getByRole('button', { name: /· ir ao primeiro$/ }).click();
  await expect(linha(page, FRANGO.nome)).toHaveAttribute('aria-expanded', 'true');
  await expect(editor(page, FRANGO.nome).getByRole('textbox', { name: 'Quantidade', exact: true })).toBeVisible();
  await expect.poll(() => contornoDaFaixa(page, FRANGO.nome)).not.toBe(TRANSPARENTE);
  await expect.poll(() => contornoDaFaixa(page, MOLHO)).not.toBe(TRANSPARENTE);
  expect(await contornoDaFaixa(page, MOLHO)).not.toBe(await contornoDaFaixa(page, FRANGO.nome));
  expect(await contornoDaFaixa(page, ARROZ.nome)).toBe(TRANSPARENTE);
  expect(await contornoDaFaixa(page, SALADA)).toBe(TRANSPARENTE);
  // O zero é erro no campo: a mensagem aparece ao abrir a linha dele.
  await linha(page, MOLHO).click();
  await expect(editor(page, MOLHO).getByText('Quantidade precisa ser maior que zero.', { exact: true })).toBeVisible();
}

/**
 * Os cinco valores do item manual (Kcal, P, C, G e Fibras) com a mesma largura (25/11; a fibra, sozinha no par, esticava):
 * numa linha de 5 ou em 3 + 2, sem passar da linha.
 */
async function mesmaLarguraNosValoresDoManual(page: Page) {
  const grade = page.getByTestId('valores-do-item-manual').first();
  const caixas = async () => grade.locator('input').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }));
  await expect.poll(async () => (await caixas()).length).toBe(5);
  await expect.poll(async () => { const c = await caixas(); return Math.max(...c.map((x) => x.w)) - Math.min(...c.map((x) => x.w)); }).toBeLessThanOrEqual(1);
  const c = await caixas();
  const nLinhas = [...new Set(c.map((x) => Math.round(x.y)))].length;
  expect(nLinhas === 1 || nLinhas === 2).toBe(true);
  // Em duas linhas, 3 + 2: as de baixo começam nas colunas das de cima.
  if (nLinhas === 2) for (const i of [3, 4]) expect(Math.abs(c[i].x - c[i - 3].x)).toBeLessThan(1);
}

/** Campo e unidade são uma peça: o segmento tem a altura do campo e fica dentro do contorno; o realce do mouse também. */
async function unidadeDentroDoCampo(page: Page, campo: Locator, segmento: Locator, realce: Locator) {
  const caixa = (await caixaParada(campo))!;
  const s = (await caixaParada(segmento))!;
  expect(Math.abs(s.height - caixa.height)).toBeLessThanOrEqual(1);
  expect(s.y).toBeGreaterThanOrEqual(caixa.y - 0.5);
  expect(s.x).toBeGreaterThan(caixa.x);
  expect(s.x + s.width).toBeLessThanOrEqual(caixa.x + caixa.width + 0.5);
  await segmento.hover();
  // Medido depois do hover, que pode rolar a página.
  const [aberta, r] = [(await caixaParada(campo))!, (await caixaParada(realce))!];
  expect(r.y).toBeGreaterThanOrEqual(aberta.y + 1);
  expect(r.y + r.height).toBeLessThanOrEqual(aberta.y + aberta.height - 1);
  expect(r.x + r.width).toBeLessThanOrEqual(aberta.x + aberta.width - 1);
  await page.mouse.move(0, 0);
}

/** Captura (só com `CAPTURAS`): a janela alta, com a refeição no topo. */
async function capturar(page: Page, nome: string) {
  const pasta = process.env.CAPTURAS;
  if (!pasta) return;
  const { width } = page.viewportSize() ?? { width: 1280 };
  await page.setViewportSize({ width, height: 1300 });
  await page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)1 refeiç/ }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
}

// Em 1920 a opção passa de 1300 px e em 1280 tem 668 (o inspetor ao lado, o menu aberto): tabela. Em 390, empilhado.
for (const escuro of [false, true]) {
  const sufixo = escuro ? 'escuro' : 'claro';
  for (const largura of [1920, 1280]) {
    test(`opção larga: cabeçalho uma vez, colunas alinhadas, uma linha aberta e contorno do problema (${largura}, ${sufixo})`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, { escuro });
      expect((await caixaParada(opcoes(page)))!.width).toBeGreaterThan(660);
      await expect(cabecalho(page)).toHaveCount(1);
      await expect(cabecalho(page).getByText('Alimento', { exact: true })).toHaveCount(1);
      // Quatro linhas expansíveis, todas recolhidas ao abrir (11/12); aberta a primeira, as outras ficam recolhidas (uma
      // aberta por vez).
      await expect(linhas(page)).toHaveCount(4);
      await expect(page.getByRole('region', { name: /^Editando / })).toHaveCount(0);
      await linha(page, ARROZ.nome).click();
      await expect(linha(page, ARROZ.nome)).toHaveAttribute('aria-expanded', 'true');
      for (const nome of [FRANGO.nome, SALADA, MOLHO]) await expect(linha(page, nome)).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByRole('region', { name: /^Editando / })).toHaveCount(1);
      // A linha recolhida: a quantidade embaixo do título da coluna, o número da kcal à direita da coluna dela, sem o "g".
      const titulo = (await caixaParada(cabecalho(page).getByText('Quantidade', { exact: true })))!;
      for (const [nome, texto] of [[ARROZ.nome, '150 g'], [SALADA, '80 g'], [MOLHO, '0 g']] as const) {
        expect(Math.abs((await caixaParada(linha(page, nome).getByText(texto, { exact: true })))!.x - titulo.x)).toBeLessThan(2);
      }
      const kcal = (await caixaParada(cabecalho(page).getByText('Kcal', { exact: true })))!;
      const numero = (await caixaParada(linha(page, ARROZ.nome).getByText('192', { exact: true })))!;
      expect(Math.abs(numero.x + numero.width - (kcal.x + kcal.width))).toBeLessThan(2);
      await expect(linha(page, ARROZ.nome).getByText('3,8', { exact: true })).toBeVisible();
      // Os valores do item manual também ficam nas colunas da linha recolhida (o campo só na aberta).
      const kcalDaSalada = (await caixaParada(linha(page, SALADA).getByText('45', { exact: true })))!;
      expect(Math.abs(kcalDaSalada.x + kcalDaSalada.width - (kcal.x + kcal.width))).toBeLessThan(2);
      // Sem valor, "—", nunca zero: o frango sem quantidade não tem kcal.
      await expect(linha(page, FRANGO.nome).getByText('Falta a quantidade', { exact: true })).toBeVisible();
      await expect(linha(page, FRANGO.nome).getByText('0', { exact: true })).toHaveCount(0);
      // "Fibras (g)" no cabeçalho numa linha só (25/11), com a mesma altura do "Kcal".
      const fibras = (await caixaParada(cabecalho(page).getByText('Fibras (g)', { exact: true })))!;
      expect(Math.abs(fibras.height - kcal.height)).toBeLessThan(1);

      // A linha aberta (o arroz): o formulário com o rótulo em cima do controle; o "Trocar alimento", o
      // campo da quantidade com a unidade dentro e o rodapé. O nome não se repete no formulário.
      const aberto = editor(page, ARROZ.nome);
      await expect(aberto.getByRole('button', { name: `Trocar alimento: ${ARROZ.nome}` })).toBeVisible();
      const campos = page.getByRole('textbox', { name: 'Quantidade', exact: true });
      await expect(campos).toHaveCount(1);
      const rotuloDaQuantidade = (await caixaParada(aberto.getByText('Quantidade', { exact: true })))!;
      // Hotfix 14/12 (pedido do Gustavo): a coluna "Quanto" tem o rótulo em cima do campo, não mais à esquerda.
      expect((await caixaParada(campos.first()))!.y).toBeGreaterThanOrEqual(rotuloDaQuantidade.y + rotuloDaQuantidade.height);
      await expect(page.getByRole('button', { name: 'Unidade: g. Escolher.' })).toHaveCount(1);
      await unidadeDentroDoCampo(page, campos.first(), aberto.getByTestId('segmento-da-unidade'), aberto.getByTestId('realce-da-unidade'));
      // O rodapé da aberta: "Excluir alimento" (perigo) e "Fechar edição"; a lixeira não aparece nas recolhidas.
      await expect(aberto.getByRole('button', { name: `Remover ${ARROZ.nome}`, exact: true })).toBeVisible();
      await expect(aberto.getByRole('button', { name: `Fechar edição de ${ARROZ.nome}`, exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: `Remover ${FRANGO.nome}` })).toHaveCount(0);
      // O ⋯ e a alça em toda linha.
      await expect(page.getByRole('button', { name: /^Mais ações de / })).toHaveCount(4);
      // Dois selos "Item manual" e o botão "Item manual" da opção.
      await expect(page.getByText('Item manual', { exact: true })).toHaveCount(3);
      // A aberta tem a borda de ação; as recolhidas sem pendência ficam sem contorno.
      expect(await contornoDaFaixa(page, ARROZ.nome)).not.toBe(TRANSPARENTE);
      expect(await contornoDaFaixa(page, SALADA)).toBe(TRANSPARENTE);
      // "1000" e "12,5" cabem no campo de 120 px sem cortar (a unidade ocupa os 44 da direita); um número longo corta,
      // o que prova que a medida enxerga o corte.
      await campos.first().fill('123456789');
      expect(await campos.first().evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(false);
      for (const texto of ['1000', '12,5']) {
        await campos.first().fill(texto);
        expect(await campos.first().evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
      // A quantidade digitada recalcula a linha recolhida (12,5 g de arroz: 16 kcal).
      await expect(linha(page, ARROZ.nome).getByText('12,5 g', { exact: true })).toBeVisible();
      await expect(linha(page, ARROZ.nome).getByText('16', { exact: true })).toBeVisible();
      await capturar(page, `tabela-${largura}-${sufixo}`);

      // A manual aberta: o nome e os cinco valores são campos, com a quantidade e a unidade numa peça.
      await linha(page, SALADA).click();
      await expect(linha(page, SALADA)).toHaveAttribute('aria-expanded', 'true');
      await expect(linha(page, ARROZ.nome)).toHaveAttribute('aria-expanded', 'false');
      const manualAberto = editor(page, SALADA);
      await expect(manualAberto.getByRole('textbox', { name: 'Item', exact: true })).toHaveValue(SALADA);
      // A sigla começa o nome acessível e o macro por extenso vem depois (`CampoDoMacro`, WCAG 2.5.3).
      for (const campo of ['Kcal', 'P (g), proteína', 'C (g), carboidrato', 'G (g), gordura', 'Fibras (g)']) await expect(manualAberto.getByRole('textbox', { name: campo, exact: true })).toBeVisible();
      await mesmaLarguraNosValoresDoManual(page);
      await unidadeDentroDoCampo(page, manualAberto.getByRole('textbox', { name: 'Quantidade', exact: true }), manualAberto.getByTestId('segmento-da-unidade'), manualAberto.getByTestId('realce-da-unidade'));
      await capturar(page, `tabela-manual-aberto-${largura}-${sufixo}`);

      await validarComProblemas(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }

  for (const largura of [390]) {
    test(`opção estreita: linha empilhada com o texto corrido, sem cabeçalho; o formulário da aberta embaixo (${largura}, ${sufixo})`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, { escuro });
      await expect(cabecalho(page)).toHaveCount(0);
      await expect(linhas(page)).toHaveCount(4);
      // Nada nasce aberto (11/12): abre o arroz.
      await linha(page, ARROZ.nome).click();
      await expect(linha(page, ARROZ.nome)).toHaveAttribute('aria-expanded', 'true');
      // Recolhida: a quantidade e os valores em texto corrido, com a unidade.
      await expect(linha(page, SALADA).getByText('80 g', { exact: true })).toBeVisible();
      await expect(linha(page, FRANGO.nome).getByText('Falta a quantidade', { exact: true })).toBeVisible();
      // Aberta: só ela tem a quantidade e a unidade.
      await expect(page.getByRole('textbox', { name: 'Quantidade', exact: true })).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Unidade: g. Escolher.' })).toHaveCount(1);
      await linha(page, SALADA).click();
      await mesmaLarguraNosValoresDoManual(page);
      await validarComProblemas(page);
      // Nada passa da janela no celular, também com o formulário e o rodapé abertos.
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
      await capturar(page, `empilhado-${largura}-${sufixo}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

// O limite é a largura da OPÇÃO, `larguraDaTabela()` = 670 px desde 25/11 (30/11: o chevron entrou na linha e o nome
// mínimo cedeu os 26 px dele; a conta é a mesma): números em 48 px sem o "g", o chevron, o ⋯ no fim e vão de 6. No layout
// de duas colunas a opção acompanha a janela 1:1 (com o menu aberto e a lista de 248 desde 25/11: 1280 → 680), então a
// tabela começa em ~1263 px de janela (22/12: a barra de rolagem passou a 8 px); 1256 (663 px) empilha e 1266 (673 px) já é tabela.
test('o limite sai das colunas: a opção abaixo de 670 px empilha e a partir dele vira tabela (janelas de 1256 e 1266)', async ({ page }) => {
  await abrir(page, 1256);
  const estreita = (await caixaParada(opcoes(page)))!.width;
  expect(estreita).toBeLessThan(670);
  expect(estreita).toBeGreaterThan(656);
  await expect(cabecalho(page)).toHaveCount(0);
  await page.setViewportSize({ width: 1266, height: 1000 });
  await expect.poll(async () => (await opcoes(page).boundingBox())!.width).toBeGreaterThanOrEqual(670);
  await expect(cabecalho(page)).toHaveCount(1);
  // No limite, nada da linha passa da faixa: o ⋯ da última coluna fica dentro da opção.
  const caixa = (await caixaParada(opcoes(page)))!;
  const menu = (await caixaParada(page.getByRole('button', { name: `Mais ações de ${FRANGO.nome}`, exact: true })))!;
  expect(menu.x + menu.width).toBeLessThanOrEqual(caixa.x + caixa.width + 1);
  await capturar(page, 'opcao-670-claro');
});

// Na tabela, cada linha tem a alça e o ⋯ ("Excluir alimento", com o mesmo Desfazer); a unidade é um botão de menu dentro
// do campo da quantidade (Menu Button da APG); o nome longo corta e fica inteiro na dica.
test('na tabela (1280): "Excluir alimento" no ⋯ com Desfazer, a unidade pelo menu do campo e o nome inteiro na dica', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  await expect(page.locator(`[title="${FRANGO.nome}"]`)).toHaveCount(1);
  await page.getByRole('button', { name: `Mais ações de ${ARROZ.nome}`, exact: true }).click();
  // O do ⋯ (a folha de ações com o nome do alimento): a linha aberta também tem o "Excluir alimento" no rodapé.
  await page.getByRole('dialog', { name: ARROZ.nome }).getByText('Excluir alimento', { exact: true }).click();
  await expect(page.getByText(`Alimento “${ARROZ.nome}” removido.`)).toBeVisible();
  await expect(linha(page, ARROZ.nome)).toHaveCount(0);
  // O aberto saiu: nenhum abre no lugar dele.
  await expect(page.getByRole('region', { name: /^Editando / })).toHaveCount(0);
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  // De volta, ele reabre (o item que volta à lista abre, como o novo).
  await expect(linha(page, ARROZ.nome)).toHaveAttribute('aria-expanded', 'true');

  const unidade = page.getByRole('button', { name: 'Unidade: g. Escolher.' }).first();
  await unidade.click();
  const gramas = page.getByRole('menuitemradio', { name: 'Gramas (g)' });
  await expect(gramas).toBeFocused();
  await expect(gramas).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu', { name: 'Unidade' })).toHaveCount(0);
  await expect(unidade).toBeFocused();
  await unidade.click();
  // O menu abre depois de medir o botão e põe o foco na marcada num `setTimeout`: a seta só vale depois disso.
  await expect(gramas).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitemradio', { name: 'Mililitros (ml)' })).toBeFocused();
  await page.keyboard.press('Enter');
  const ml = page.getByRole('button', { name: 'Unidade: ml. Escolher.' });
  await expect(ml).toHaveCount(1);
  await expect(ml).toBeFocused();
  await expect(linha(page, ARROZ.nome).getByText('150 ml', { exact: true })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Teclado na lista (APG Accordion): setas, Home e End movem o foco entre as linhas sem abrir; Enter abre e fecha; o
// "Fechar edição" devolve o foco à linha. "Novo alimento" abre a busca e o escolhido entra aberto.
test('teclado nas linhas, "Fechar edição" devolve o foco e o alimento novo entra aberto (1280)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  await linha(page, ARROZ.nome).focus();
  await page.keyboard.press('ArrowDown');
  await expect(linha(page, FRANGO.nome)).toBeFocused();
  await expect(linha(page, FRANGO.nome)).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('End');
  await expect(linha(page, MOLHO)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(linha(page, ARROZ.nome)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(linha(page, MOLHO)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(linha(page, MOLHO)).toHaveAttribute('aria-expanded', 'true');
  await expect(linha(page, ARROZ.nome)).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: `Fechar edição de ${MOLHO}`, exact: true }).click();
  await expect(linha(page, MOLHO)).toHaveAttribute('aria-expanded', 'false');
  await expect(linha(page, MOLHO)).toBeFocused();
  await expect(page.getByRole('region', { name: /^Editando / })).toHaveCount(0);

  await page.getByRole('button', { name: 'Novo alimento', exact: true }).click();
  await page.getByRole('option', { name: new RegExp(`^${FRANGO.nome},`) }).click();
  await page.getByRole('dialog', { name: 'Escolher alimento' }).getByRole('button', { name: 'Adicionar alimento', exact: true }).click();
  await expect(linhas(page)).toHaveCount(5);
  await expect(page.getByRole('region', { name: `Editando ${FRANGO.nome}` })).toHaveCount(1);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// D7 (01/12): o alimento aberto não tem mais a prévia do aluno, nem com a preferência "Sempre aberta" das séries; a
// prévia é a da dieta inteira, no "Ver como o aluno" da barra do plano.
test('alimento aberto sem prévia própria, mesmo com Sempre aberta; "Ver como o aluno" na barra (1920 e 1280)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920, { previa: 'SEMPRE_ABERTA' });
  for (const largura of [1920, 1280]) {
    await page.setViewportSize({ width: largura, height: 1000 });
    // Nada nasce aberto (11/12): abre o arroz uma vez (a troca de largura não o fecha).
    if (largura === 1920) await linha(page, ARROZ.nome).click();
    const aberto = editor(page, ARROZ.nome);
    await expect(aberto.getByRole('textbox', { name: 'Quantidade', exact: true })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Prévia para o aluno' })).toHaveCount(0);
    await expect(page.getByTestId('mostrar-previa')).toHaveCount(0);
    await expect(page.getByTestId('minimizar-previa')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ver como o aluno', exact: true })).toBeVisible();
  }
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
