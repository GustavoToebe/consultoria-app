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
  // `boundingBox` não espera o elemento aparecer: no runner mais lento a aba ainda montava (null, "sem caixa").
  await expect(alvo).toBeVisible();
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
  const dias = (page: Page) => page.getByLabel('Atualização a cada, em dias', { exact: true });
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
    // Identificação (22/12): Nome na linha inteira e, embaixo, Data de nascimento · CPF (um por linha no cartão estreito): a
    // data começa e o CPF acaba junto com o Nome. O teto de 560 vale para os outros campos.
    const nasc = await caixa(page.getByLabel('Data de nascimento (opcional)', { exact: true }));
    expect(Math.abs(n.x - nasc.x)).toBeLessThan(2);
    expect(Math.abs(n.x + n.width - (c.x + c.width))).toBeLessThan(2);
    if (c.x > nasc.x + 2) expect(Math.abs(nasc.y - c.y)).toBeLessThan(2);
    // O campo de dias tem largura própria (160). `toPass`: a grade mede o cartão antes.
    await expect(async () => {
      for (const campo of [cpf(page), dias(page)]) expect((await caixa(campo)).width).toBeLessThanOrEqual(560);
      // A Rua enche o cartão (`endereco-em-grade`): com a barra de rolagem de 8 px são 562 em 1920.
      expect((await caixa(page.getByLabel('Rua, avenida… *', { exact: true }))).width).toBeLessThanOrEqual(565);
    }).toPass();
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
  for (const [largura, altura] of [...PC, [1366, 768], [390, 844]] as const) test(`${largura} px: cartão alinhado ao cabeçalho, na largura da área, momentos em colunas no PC, sem rolagem horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await fixarHoje(page);
    const { errosDaPagina } = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estadoFinanceiro()) });
    await page.goto('/treinador/financeiro?aba=lembretes');
    await expect(page.getByRole('tab', { name: 'Lembretes', selected: true })).toBeVisible();
    // Recebimento é outra aba: não aparece junto dos lembretes.
    await expect(page.getByText('Lembretes por e-mail', { exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Recebimento', exact: true })).toBeVisible();
    await expect(page.getByLabel('InfiniteTag')).toHaveCount(0);
    // 28/11: os dias são "digite ou escolha" (`ui/EscolhaSuspensa`) e não esticam. 11/12: o cartão de lembretes ocupa a
    // largura da área (a mesma de "Quem recebe"); no PC os três momentos (cada um com a sua prévia) ficam lado a lado,
    // alinhados pelo topo; no celular, um embaixo do outro.
    const dias = page.getByTestId('momento-ANTES').getByRole('button', { name: /^Quando mandar: / });
    const campo = await caixa(dias);
    const abas = await caixa(page.getByRole('tab', { name: 'Visão geral' }));
    expect(campo.width).toBeLessThanOrEqual(560);
    expect(campo.x).toBeGreaterThanOrEqual(abas.x);
    const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Lembretes por e-mail' }) });
    const quem = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Quem recebe e por onde' }) });
    expect(Math.abs((await caixa(cartao)).width - (await caixa(quem)).width)).toBeLessThan(2);
    const antes = page.getByTestId('momento-ANTES');
    const noDia = page.getByTestId('momento-NO_DIA');
    if (largura >= 1280) {
      await expect.poll(async () => Math.abs((await caixa(antes)).y - (await caixa(noDia)).y)).toBeLessThan(2);
      expect((await caixa(noDia)).x).toBeGreaterThan(campo.x + campo.width);
    } else {
      await expect.poll(async () => (await caixa(noDia)).y > (await caixa(antes)).y).toBe(true);
    }
    await semRolagemHorizontal(page);
    await capturar(page, `lembretes-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
});
