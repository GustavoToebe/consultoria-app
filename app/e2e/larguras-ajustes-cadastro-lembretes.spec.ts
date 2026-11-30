import { expect, test, type Locator, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { estadoFinanceiro, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';

/**
 * Larguras no PC (12/11): Novo aluno saiu da faixa estreita centralizada (1040 e 640) para a largura útil,
 * com as colunas por assunto lado a lado quando o contêiner cabe; no celular, uma coluna na ordem de antes. Os campos não
 * esticam além de 560 px. Lembretes do Financeiro: aba própria (o Recebimento online é outra aba); empilhado, o cartão ocupa
 * a largura da área (30/11), alinhado ao cabeçalho; em duas colunas (faixa larga), a coluna 1 tem 480 (28/11). Menu aberto (o padrão). Só dados fictícios.
 */
const CAPTURAS = process.env.E2E_CAPTURAS;

async function capturar(page: Page, nome: string) {
  await page.screenshot({ path: CAPTURAS ? `${CAPTURAS}/${nome}.png` : test.info().outputPath(`${nome}.png`), fullPage: true });
}

async function caixa(alvo: Locator) {
  const c = await alvo.boundingBox();
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function comTema(page: Page, tema: 'CLARO' | 'ESCURO') {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
}

const PC = [[1920, 1080], [1440, 900]] as const;
/** 1280 com o menu aberto: as colunas ainda cabem (o conteúdo é mais estreito que 1040, e antes também era). */
const PC_COM_1280 = [...PC, [1280, 800]] as const;

// Ajustes (Aparência e preferências): as larguras saíram daqui para `e2e/aparencia-e-preferencias.spec.ts` (25/11).

test.describe('Novo aluno', () => {
  async function abrir(page: Page, largura: number, altura: number, permissoes = PERMISSOES_TREINADOR) {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    });
    await page.goto('/treinador/alunos/novo');
    await expect(page.getByRole('heading', { name: 'Novo aluno', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Treinador responsável').first()).toBeVisible();
    return errosDaPagina;
  }
  const nome = (page: Page) => page.getByLabel('Nome', { exact: true });
  const cpf = (page: Page) => page.getByLabel('CPF (opcional)', { exact: true });
  const dias = (page: Page) => page.getByLabel('Dias para nova atualização (opcional)', { exact: true });
  const titulo = (page: Page, texto: string) => page.getByText(texto, { exact: true }).last();

  for (const [largura, altura] of PC_COM_1280) test(`${largura} px: as quatro seções em duas colunas, campos até 560 px`, async ({ page }) => {
    const errosDaPagina = await abrir(page, largura, altura);
    await capturar(page, `novo-aluno-${largura}`);
    const n = await caixa(nome(page));
    const c = await caixa(cpf(page));
    const d = await caixa(dias(page));
    // Identificação e Contato à esquerda, Acompanhamento e Objetivo à direita: o mesmo arranjo da ficha.
    const [identificacao, contato, acompanhamento, objetivo] = await Promise.all(
      ['Identificação', 'Contato e endereço', 'Configuração do acompanhamento', 'Objetivo e observações'].map((t) => caixa(titulo(page, t))));
    expect(Math.abs(identificacao.y - acompanhamento.y)).toBeLessThan(4);
    expect(contato.y).toBeGreaterThan(identificacao.y);
    expect(objetivo.y).toBeGreaterThan(acompanhamento.y);
    expect(acompanhamento.x).toBeGreaterThan(identificacao.x + identificacao.width - 1);
    expect(c.y).toBeGreaterThan(n.y);
    expect(d.x).toBeGreaterThan(n.x + n.width);
    for (const campo of [n, c, d, await caixa(page.getByLabel('Rua, avenida… *', { exact: true }))]) expect(campo.width).toBeLessThanOrEqual(560);
    // Ordem de foco: o Tab sai do CEP para a rua (dentro da coluna), sem pular para outra seção.
    await page.getByLabel('CEP *', { exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Rua, avenida… *', { exact: true })).toBeFocused();
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });

  test('390 px: uma coluna, Nome, CPF e Dias na ordem de antes', async ({ page }) => {
    const errosDaPagina = await abrir(page, 390, 844);
    const n = await caixa(nome(page));
    const c = await caixa(cpf(page));
    const d = await caixa(dias(page));
    expect(c.y).toBeGreaterThan(n.y + n.height);
    expect(d.y).toBeGreaterThan(c.y + c.height);
    expect(Math.abs(n.x - c.x)).toBeLessThan(2);
    expect(Math.abs(n.x - d.x)).toBeLessThan(2);
    await umaColunaNaOrdem(page);
    await semRolagemHorizontal(page);
    await capturar(page, 'novo-aluno-390');
    expect(errosDaPagina).toEqual([]);
  });

  // A mesma regra dos Dados do aluno (decisão de 15/11): duas colunas de 420 px que descem para uma quando não cabem, também
  // no PC com o menu ao lado, nunca presas em duas.
  for (const tema of ['CLARO', 'ESCURO'] as const) test(`768 px (${tema.toLowerCase()}): com o menu ao lado as colunas não cabem e descem para uma, na mesma ordem`, async ({ page }) => {
    await comTema(page, tema);
    const errosDaPagina = await abrir(page, 768, 1024);
    await umaColunaNaOrdem(page);
    await semRolagemHorizontal(page);
    await capturar(page, `novo-aluno-768-${tema.toLowerCase()}`);
    expect(errosDaPagina).toEqual([]);
  });

  /** As quatro seções uma embaixo da outra, alinhadas à esquerda, na ordem 1, 2, 3, 4. */
  async function umaColunaNaOrdem(page: Page) {
    const secoes = await Promise.all(
      ['Identificação', 'Contato e endereço', 'Configuração do acompanhamento', 'Objetivo e observações'].map((t) => caixa(titulo(page, t))));
    for (let i = 1; i < secoes.length; i++) {
      expect(Math.abs(secoes[i].x - secoes[0].x)).toBeLessThan(2);
      expect(secoes[i].y).toBeGreaterThan(secoes[i - 1].y + secoes[i - 1].height);
    }
  }

  test('1440 px sem dados sensíveis: Identificação e Acompanhamento lado a lado, sem a seção do objetivo', async ({ page }) => {
    await comTema(page, 'ESCURO');
    const errosDaPagina = await abrir(page, 1440, 900, PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_SENSIVEL_ALTERAR'));
    await expect(cpf(page)).toHaveCount(0);
    const n = await caixa(nome(page));
    const d = await caixa(dias(page));
    expect(d.x).toBeGreaterThan(n.x + n.width);
    expect(Math.abs((await caixa(titulo(page, 'Identificação'))).y - (await caixa(titulo(page, 'Configuração do acompanhamento'))).y)).toBeLessThan(4);
    await expect(page.getByText('Objetivo e observações', { exact: true })).toHaveCount(0);
    await semRolagemHorizontal(page);
    await capturar(page, 'novo-aluno-1440-sem-sensiveis-escuro');
    expect(errosDaPagina).toEqual([]);
  });
});

test.describe('Financeiro › Lembretes', () => {
  for (const [largura, altura] of [...PC, [1366, 768], [390, 844]] as const) test(`${largura} px: cartão alinhado ao cabeçalho, na largura da área empilhado ou 480 em duas colunas, sem rolagem horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await fixarHoje(page);
    const { errosDaPagina } = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estadoFinanceiro()) });
    await page.goto('/treinador/financeiro?aba=lembretes');
    await expect(page.getByRole('tab', { name: 'Lembretes', selected: true })).toBeVisible();
    // Recebimento é outra aba: não aparece junto dos lembretes.
    await expect(page.getByText('Lembretes de cobrança', { exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Recebimento', exact: true })).toBeVisible();
    await expect(page.getByLabel('InfiniteTag')).toHaveCount(0);
    // 28/11: os dias são "digite ou escolha" (`ui/EscolhaSuspensa`) e não esticam. As duas colunas (configuração em 480 e, ao
    // lado, a prévia do e-mail) só existem da faixa larga (área ≥ 1600: 1920 com o menu aberto), alinhadas pelo topo; em 1440
    // e no celular a prévia desce e o cartão ocupa a largura da área (30/11: o teto de 640 deixava ~440 px vazios em 1366).
    // A área mede a própria largura antes.
    const dias = page.getByRole('button', { name: /^Dias antes: / });
    const campo = await caixa(dias);
    const abas = await caixa(page.getByRole('tab', { name: 'Visão geral' }));
    expect(campo.width).toBeLessThanOrEqual(560);
    expect(campo.x).toBeGreaterThanOrEqual(abas.x);
    const ajustes = page.getByRole('heading', { name: 'Lembretes de cobrança' });
    const apoio = page.getByRole('heading', { name: 'Prévia do e-mail' });
    const cartao = page.getByTestId('cartao').filter({ has: ajustes });
    if (largura >= 1920) {
      await expect.poll(async () => Math.abs((await caixa(ajustes)).y - (await caixa(apoio)).y)).toBeLessThan(2);
      expect((await caixa(apoio)).x).toBeGreaterThan(campo.x + campo.width);
      expect(Math.abs((await caixa(cartao)).width - 480)).toBeLessThan(2);
    } else {
      await expect.poll(async () => (await caixa(apoio)).y > (await caixa(ajustes)).y).toBe(true);
      expect(Math.abs((await caixa(cartao)).width - (await caixa(page.getByTestId('colunas-dos-lembretes'))).width)).toBeLessThan(2);
    }
    await semRolagemHorizontal(page);
    await capturar(page, `lembretes-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
});
