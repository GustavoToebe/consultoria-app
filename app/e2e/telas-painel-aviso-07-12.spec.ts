import { expect, test, type Page } from '@playwright/test';

import type { ReengajamentoConfiguracao } from '../src/api/tipos';
import { AREA_DO_AVISO_COM_PREVIA_AO_LADO, arranjoDoAviso, PREVIA_DO_AVISO, VAO_DO_AVISO } from '../src/dominio/arranjoDoAviso';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Configurações › Aviso para quem sumiu em tela larga: o arranjo olha a ÁREA do item (ao lado do menu e da lista de
 * Configurações), não a janela nem a faixa. Desde 08/12 (regra "sem faixa vazia" por dentro, `dominio/arranjoDoAviso`) a
 * prévia não é mais uma coluna larga com o cartão pequeno e o resto vazio: com 952 de área ou mais, "Quando avisar" fica na
 * largura toda e, embaixo, o texto com a prévia ao lado (360 a 440); com 1528 ou mais, os três cartões numa linha só. Os
 * cartões da mesma linha têm a mesma altura e o bloco vai de uma borda à outra da área. Abaixo de 952, uma coluna com a
 * prévia embaixo. Salvar continua mandando o corpo inteiro. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAMINHO = '/treinador/configuracoes/reengajamento';
const ALTERAR = [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'];
const DADOS: ReengajamentoConfiguracao = { ligado: false, dias: 7, texto: 'Oi, {primeiro_nome}! Sentimos sua falta na {consultoria}.', versao: 2 };
/** Recuo da `Tela`: 16, e 48 na faixa ultralarga. Nada vazio entre a lista e o bloco além dele. */
const RECUO_MAXIMO = 48;
const TOL = 1;

async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ALTERAR, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, pagamentosHabilitados: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /reengajamento/configuracao': { corpo: DADOS },
    'PUT /reengajamento/configuracao': (p, r) => json(r, { ...(p.corpo as ReengajamentoConfiguracao), versao: 3 }),
  });
  await page.goto(CAMINHO);
  await expect(page.getByRole('heading', { level: 1, name: 'Aviso para quem sumiu' })).toBeVisible();
  await expect(page.getByTestId('previa-do-aviso')).toBeVisible();
  return api;
}

const cartao = (page: Page, titulo: string) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });

/** Caixas medidas no DOM: o bloco, a área útil da `Tela` (o pai dele), os cartões e a borda direita da lista de Configurações. */
async function medidas(page: Page) {
  const caixa = async (titulo: string) => (await caixaParada(cartao(page, titulo)))!;
  const area = await page.getByTestId('bloco-do-aviso').evaluate((el) => {
    const r = el.parentElement!.getBoundingClientRect();
    return { x: r.left, largura: r.width };
  });
  const lista = await page.getByRole('navigation', { name: 'Configurações' }).evaluate((nav) => {
    let c = nav as HTMLElement;
    while (c.parentElement && c.getBoundingClientRect().width < 300) c = c.parentElement;
    return c.getBoundingClientRect().right;
  });
  return {
    area, lista, bloco: (await caixaParada(page.getByTestId('bloco-do-aviso')))!,
    quando: await caixa('Quando avisar'), texto: await caixa('Texto do aviso'), previa: await caixa('Como o aluno vê'),
  };
}

const puts = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/reengajamento/configuracao').map((p) => p.corpo as ReengajamentoConfiguracao);

/** Editar atualiza a prévia; o rodapé de salvar tem a largura do bloco; salvar manda o corpo inteiro. */
async function editarESalvar(page: Page, api: Awaited<ReturnType<typeof abrir>>) {
  await page.getByRole('switch', { name: 'Avisar quem parou de registrar' }).click();
  await page.getByRole('textbox', { name: 'Texto' }).fill('{primeiro_nome}, sentimos sua falta na {consultoria}!');
  await expect(page.getByTestId('previa-do-aviso')).toContainText('Ana, sentimos sua falta na Equipe Teste!');
  const rodape = (await caixaParada(page.getByText('Alterações não salvas').locator('xpath=../..')))!;
  const { bloco } = await medidas(page);
  expect(Math.abs(rodape.x - bloco.x)).toBeLessThanOrEqual(TOL);
  expect(Math.abs(rodape.x + rodape.width - (bloco.x + bloco.width))).toBeLessThanOrEqual(TOL);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Salvar aviso' }).click();
  await expect(page.getByText('Aviso para quem sumiu salvo.')).toBeVisible();
  expect(puts(api.pedidos)).toEqual([{ ligado: true, dias: 7, texto: '{primeiro_nome}, sentimos sua falta na {consultoria}!', versao: 2 }]);
  expect(api.errosDaPagina).toEqual([]);
}

// 1850 e 1920 (menu aberto): ~1278 e ~1348 de largura útil: "Quando avisar" em cima e o texto com a prévia ao lado.
for (const largura of [1850, 1920]) {
  test(`${largura} px: "Quando avisar" na largura toda e, embaixo, o texto com a prévia ao lado, da mesma altura`, async ({ page }) => {
    const api = await abrir(page, largura);
    await expect(async () => {
      const m = await medidas(page);
      const esperado = arranjoDoAviso(m.area.largura);
      expect(esperado.tipo).toBe('previaAoLado');
      // Colado à lista: nada vazio entre a lista e o bloco além do recuo da `Tela`; o bloco vai de uma borda à outra da área.
      expect(m.bloco.x - m.lista).toBeLessThanOrEqual(RECUO_MAXIMO + TOL);
      expect(Math.abs(m.bloco.x - m.area.x)).toBeLessThanOrEqual(TOL);
      expect(m.area.x + m.area.largura - (m.bloco.x + m.bloco.width)).toBeLessThanOrEqual(TOL);
      // "Quando avisar" ocupa a linha inteira.
      expect(Math.abs(m.quando.x - m.bloco.x)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.quando.width - m.bloco.width)).toBeLessThanOrEqual(TOL);
      // Embaixo, o texto à esquerda e a prévia à direita, com o vão, na mesma linha e com a mesma altura.
      expect(m.texto.y).toBeGreaterThanOrEqual(m.quando.y + m.quando.height);
      expect(Math.abs(m.texto.x - m.bloco.x)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.y - m.texto.y)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.height - m.texto.height)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.x - (m.texto.x + m.texto.width) - VAO_DO_AVISO)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.x + m.previa.width - (m.bloco.x + m.bloco.width))).toBeLessThanOrEqual(TOL);
      // A prévia é do tamanho de uma notificação (360 a 440), a do domínio; o texto fica com o resto.
      expect(esperado.tipo === 'previaAoLado' ? Math.abs(m.previa.width - esperado.previa) : Infinity).toBeLessThanOrEqual(TOL);
      expect(m.previa.width).toBeGreaterThanOrEqual(PREVIA_DO_AVISO.minimo - TOL);
      expect(m.previa.width).toBeLessThanOrEqual(PREVIA_DO_AVISO.maximo + TOL);
    }).toPass();
    await expect(page.getByRole('complementary', { name: 'Como o aluno vê' })).toBeVisible();
    await editarESalvar(page, api);
  });
}

// 2560: ~1988 de largura útil (faixa larga); 3440: ~2804 (ultralarga, recuo de 48): os três cartões numa linha só.
for (const largura of [2560, 3440]) {
  test(`${largura} px: os três cartões numa linha, com a mesma altura, ocupando a área toda`, async ({ page }) => {
    const api = await abrir(page, largura);
    await expect(async () => {
      const m = await medidas(page);
      expect(arranjoDoAviso(m.area.largura).tipo).toBe('linha');
      expect(m.bloco.x - m.lista).toBeLessThanOrEqual(RECUO_MAXIMO + TOL);
      expect(Math.abs(m.bloco.x - m.area.x)).toBeLessThanOrEqual(TOL);
      expect(m.area.x + m.area.largura - (m.bloco.x + m.bloco.width)).toBeLessThanOrEqual(TOL);
      // Na ordem: Quando avisar, Texto do aviso e a prévia, com o vão entre eles, da borda esquerda à direita do bloco.
      expect(Math.abs(m.quando.x - m.bloco.x)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.texto.x - (m.quando.x + m.quando.width) - VAO_DO_AVISO)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.x - (m.texto.x + m.texto.width) - VAO_DO_AVISO)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.x + m.previa.width - (m.bloco.x + m.bloco.width))).toBeLessThanOrEqual(TOL);
      // Mesma linha e mesma altura; os dois do formulário dividem por igual o que a prévia (440) deixa.
      expect(Math.abs(m.texto.y - m.quando.y)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.y - m.quando.y)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.texto.height - m.quando.height)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.height - m.quando.height)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.texto.width - m.quando.width)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.width - PREVIA_DO_AVISO.maximo)).toBeLessThanOrEqual(TOL);
    }).toPass();
    await expect(page.getByRole('complementary', { name: 'Como o aluno vê' })).toBeVisible();
    await editarESalvar(page, api);
  });
}

test('1280 px: a área do item não comporta a prévia ao lado; uma coluna que ocupa a área toda, colada à lista, prévia embaixo, e salvar', async ({ page }) => {
  const api = await abrir(page, 1280);
  await expect(async () => {
    const m = await medidas(page);
    expect(m.area.largura).toBeLessThan(AREA_DO_AVISO_COM_PREVIA_AO_LADO);
    expect(m.bloco.x - m.lista).toBeLessThanOrEqual(RECUO_MAXIMO + TOL);
    // Sem teto (regra "sem faixa vazia", 07/12): o bloco chega à borda direita da área útil.
    expect(m.area.x + m.area.largura - (m.bloco.x + m.bloco.width)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(m.previa.x - m.texto.x)).toBeLessThanOrEqual(TOL);
    expect(m.previa.y).toBeGreaterThanOrEqual(m.texto.y + m.texto.height);
  }).toPass();
  await page.getByRole('switch', { name: 'Avisar quem parou de registrar' }).click();
  await page.getByRole('button', { name: 'Salvar aviso' }).click();
  await expect(page.getByText('Aviso para quem sumiu salvo.')).toBeVisible();
  expect(puts(api.pedidos)).toEqual([{ ...DADOS, ligado: true }]);
  expect(api.errosDaPagina).toEqual([]);
});
