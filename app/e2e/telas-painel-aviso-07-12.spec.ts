import { expect, test, type Page } from '@playwright/test';

import type { ReengajamentoConfiguracao } from '../src/api/tipos';
import {
  colunasComPrevia, LARGURA_MINIMA_COM_PREVIA, PREVIA_MAXIMA, PREVIA_MINIMA, PRINCIPAL_MAXIMA_COM_PREVIA, VAO_DA_PRINCIPAL,
} from '../src/dominio/arranjoPrincipalComApoio';
import { LARGURA_FORMULARIO } from '../src/tema/tokens';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Configurações › Aviso para quem sumiu em tela larga (07/12, Gustavo): as duas colunas olham a ÁREA do item (ao lado do menu
 * e da lista de Configurações), não a janela nem a faixa. Duas colunas sempre que a área comporta (952 de largura útil): o
 * formulário cresce até 760 e a prévia fica com 360 a 420, fixa ao rolar à direita; o bloco começa colado à lista e as
 * colunas chegam ao máximo antes de sobrar qualquer faixa. Abaixo disso, uma coluna de 640 com a prévia embaixo. Salvar
 * continua mandando o corpo inteiro. API simulada, só dados fictícios.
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
  const caixa = async (titulo: string) => (await cartao(page, titulo).boundingBox())!;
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
    area, lista, bloco: (await page.getByTestId('bloco-do-aviso').boundingBox())!,
    quando: await caixa('Quando avisar'), texto: await caixa('Texto do aviso'), previa: await caixa('Como o aluno vê'),
  };
}

const puts = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/reengajamento/configuracao').map((p) => p.corpo as ReengajamentoConfiguracao);

// 1850 e 1920 (menu aberto): ~1278 e ~1348 de largura útil; 2560: ~1988 (faixa larga); 3440: ~2804 (ultralarga, recuo de 48).
for (const largura of [1850, 1920, 2560, 3440]) {
  test(`${largura} px: formulário até 760 e prévia de 360 a 420 lado a lado, colados à lista, prévia fixa e salvar`, async ({ page }) => {
    const api = await abrir(page, largura);
    await expect(async () => {
      const m = await medidas(page);
      const esperado = colunasComPrevia(m.area.largura);
      expect(m.area.largura).toBeGreaterThanOrEqual(LARGURA_MINIMA_COM_PREVIA);
      expect(esperado).not.toBeNull();
      // Colado à lista: nada vazio entre a lista e o bloco além do recuo da `Tela`; o bloco começa na borda da área útil.
      expect(m.bloco.x - m.lista).toBeLessThanOrEqual(RECUO_MAXIMO + TOL);
      expect(Math.abs(m.bloco.x - m.area.x)).toBeLessThanOrEqual(TOL);
      // Formulário à esquerda, um cartão embaixo do outro; prévia à direita, na mesma linha, com o vão de 32.
      expect(Math.abs(m.quando.x - m.bloco.x)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.texto.x - m.quando.x)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.y - m.quando.y)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.x - (m.quando.x + m.quando.width) - VAO_DA_PRINCIPAL)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.x + m.previa.width - (m.bloco.x + m.bloco.width))).toBeLessThanOrEqual(TOL);
      // Larguras: formulário até 760, prévia de 360 a 420, as do domínio.
      expect(m.quando.width).toBeLessThanOrEqual(PRINCIPAL_MAXIMA_COM_PREVIA + TOL);
      expect(m.previa.width).toBeGreaterThanOrEqual(PREVIA_MINIMA - TOL);
      expect(m.previa.width).toBeLessThanOrEqual(PREVIA_MAXIMA + TOL);
      expect(Math.abs(m.quando.width - esperado!.principal)).toBeLessThanOrEqual(TOL);
      expect(Math.abs(m.previa.width - esperado!.previa)).toBeLessThanOrEqual(TOL);
      // Só sobra faixa depois de as duas colunas chegarem ao máximo (o que sobra fica à direita, do lado oposto à lista).
      const sobra = m.area.x + m.area.largura - (m.bloco.x + m.bloco.width);
      if (sobra > TOL) {
        expect(Math.abs(m.quando.width - PRINCIPAL_MAXIMA_COM_PREVIA)).toBeLessThanOrEqual(TOL);
        expect(Math.abs(m.previa.width - PREVIA_MAXIMA)).toBeLessThanOrEqual(TOL);
      }
    }).toPass();
    await expect(page.getByRole('complementary', { name: 'Como o aluno vê' })).toBeVisible();

    // Editar atualiza a prévia ao lado; o rodapé de salvar tem a largura das duas colunas.
    await page.getByRole('switch', { name: 'Avisar quem parou de registrar' }).click();
    await page.getByRole('textbox', { name: 'Texto' }).fill('{primeiro_nome}, sentimos sua falta na {consultoria}!');
    await expect(page.getByTestId('previa-do-aviso')).toContainText('Ana, sentimos sua falta na Equipe Teste!');
    const rodape = (await page.getByText('Alterações não salvas').locator('xpath=../..').boundingBox())!;
    const { bloco } = await medidas(page);
    expect(Math.abs(rodape.x - bloco.x)).toBeLessThanOrEqual(TOL);
    expect(Math.abs(rodape.x + rodape.width - (bloco.x + bloco.width))).toBeLessThanOrEqual(TOL);

    // Fixa ao rolar: janela baixa, área do item rolada até o fim; o topo da prévia continua à vista e o formulário saiu por cima.
    await page.setViewportSize({ width: largura, height: 520 });
    await page.getByRole('button', { name: 'Usar o texto padrão' }).scrollIntoViewIfNeeded();
    await page.getByTestId('previa-do-aviso').evaluate((el) => {
      let r = el.parentElement;
      while (r && !/(auto|scroll)/.test(getComputedStyle(r).overflowY)) r = r.parentElement;
      // A coluna da prévia também rola por dentro quando passa da janela: sobe até a rolagem da página.
      while (r && r.scrollHeight <= r.clientHeight + 1) {
        r = r.parentElement;
        while (r && !/(auto|scroll)/.test(getComputedStyle(r).overflowY)) r = r.parentElement;
      }
      if (r) r.scrollTop = r.scrollHeight;
    });
    await expect.poll(async () => (await cartao(page, 'Como o aluno vê').boundingBox())!.y).toBeGreaterThanOrEqual(0);
    expect((await cartao(page, 'Quando avisar').boundingBox())!.y).toBeLessThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Salvar continua mandando o corpo inteiro.
    await page.getByRole('button', { name: 'Salvar aviso' }).click();
    await expect(page.getByText('Aviso para quem sumiu salvo.')).toBeVisible();
    expect(puts(api.pedidos)).toEqual([{ ligado: true, dias: 7, texto: '{primeiro_nome}, sentimos sua falta na {consultoria}!', versao: 2 }]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('1280 px: a área do item não comporta as duas colunas; uma coluna de 640 colada à lista, prévia embaixo, e salvar', async ({ page }) => {
  const api = await abrir(page, 1280);
  await expect(async () => {
    const m = await medidas(page);
    expect(m.area.largura).toBeLessThan(LARGURA_MINIMA_COM_PREVIA);
    expect(m.bloco.x - m.lista).toBeLessThanOrEqual(RECUO_MAXIMO + TOL);
    expect(m.bloco.width).toBeLessThanOrEqual(LARGURA_FORMULARIO + TOL);
    expect(Math.abs(m.previa.x - m.texto.x)).toBeLessThanOrEqual(TOL);
    expect(m.previa.y).toBeGreaterThanOrEqual(m.texto.y + m.texto.height);
  }).toPass();
  await page.getByRole('switch', { name: 'Avisar quem parou de registrar' }).click();
  await page.getByRole('button', { name: 'Salvar aviso' }).click();
  await expect(page.getByText('Aviso para quem sumiu salvo.')).toBeVisible();
  expect(puts(api.pedidos)).toEqual([{ ...DADOS, ligado: true }]);
  expect(api.errosDaPagina).toEqual([]);
});
