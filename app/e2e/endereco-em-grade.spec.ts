import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Endereço em grade (14/12, pedido do Gustavo: "os campos ocupam só ~2/3 do cartão, com um bloco vazio à direita"):
 * no cartão "Contato e endereço" da ficha, a grade de 4 colunas usa a largura toda (CEP 1 · Rua 3 / Número 1 · Complemento 1
 * · Bairro 2 / Cidade 3 · UF 1): as bordas direitas de Rua, Bairro e UF batem com a do conteúdo do cartão; no celular, um campo
 * por linha. No cartão médio (520 a 679 px, a ficha a 1280 e 1366), CEP · Rua / Número · Complemento / Bairro / Cidade · UF
 * (22/12, para as duas colunas da edição terminarem perto). A UF tem o rótulo em cima ("UF *"), não dentro do botão. Preencher um campo torna obrigatórios CEP, rua,
 * número, cidade e UF; o endereço completo vai no PUT e volta depois de recarregar. Só dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const CAPTURAS = process.env.E2E_CAPTURAS;

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: '(45) 99999-8888', objetivo: 'Objetivo fictício', cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

type Tema = 'CLARO' | 'ESCURO' | 'AREIA';

async function abrir(page: Page, largura: number, altura: number, tema: Tema = 'CLARO') {
  await page.setViewportSize({ width: largura, height: altura });
  if (tema !== 'CLARO') await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  let gravada: AlunoDetalhe = FICHA;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'POST /enderecos/cep/consultar': erroApi(404, 'CEP não encontrado.', 'CEP_NAO_ENCONTRADO'),
    // A ficha devolve o que foi gravado: recarregar a página mostra o endereço salvo.
    [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, gravada),
    [`PUT /alunos/${ALUNO_ID}`]: (p, route) => {
      gravada = { ...gravada, ...(p.corpo as Partial<AlunoDetalhe>), versao: gravada.versao + 1 };
      return json(route, gravada);
    },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await editar(page);
  return api;
}

async function editar(page: Page) {
  await page.getByRole('button', { name: 'Editar dados', exact: true }).click();
  await expect(cep(page)).toBeVisible();
}

const cep = (page: Page) => page.getByLabel('CEP *', { exact: true });
const rua = (page: Page) => page.getByLabel('Rua, avenida… *', { exact: true });
const numero = (page: Page) => page.getByLabel('Número *', { exact: true });
const complemento = (page: Page) => page.getByLabel('Complemento (opcional)', { exact: true });
const bairro = (page: Page) => page.getByLabel('Bairro (opcional)', { exact: true });
const cidade = (page: Page) => page.getByLabel('Cidade *', { exact: true });
const uf = (page: Page) => page.getByRole('button', { name: /^UF \*: / });
const cartao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByText('Contato e endereço', { exact: true }) });

async function caixa(alvo: Locator) {
  const c = await caixaParada(alvo);
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

/**
 * Borda direita do conteúdo do cartão: o cartão tem o mesmo recuo dos dois lados, e o da esquerda é onde começa o CEP (o
 * recuo mora num filho do cartão, então medir o próprio cartão não basta).
 */
async function direitaDoConteudo(page: Page) {
  const c = await caixa(cartao(page));
  const recuo = (await caixa(cep(page))).x - c.x;
  return c.x + c.width - recuo;
}

const direita = async (alvo: Locator) => { const c = await caixa(alvo); return c.x + c.width; };

async function capturar(page: Page, nome: string) {
  await cartao(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: CAPTURAS ? `${CAPTURAS}/${nome}.png` : test.info().outputPath(`${nome}.png`), fullPage: true });
}

for (const [largura, altura] of [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const) {
  test(`${largura} px: largura toda do cartão (grade de 4 colunas, ou a média no cartão de 520 a 679 px); Rua, Bairro e UF na borda direita`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, altura);
    const borda = await direitaDoConteudo(page);
    // O recuo é o do cartão, não um bloco vazio: o endereço começa perto da borda esquerda (e termina perto da direita).
    expect((await caixa(cep(page))).x - (await caixa(cartao(page))).x).toBeLessThan(40);
    for (const campo of [rua(page), bairro(page), uf(page)]) expect(Math.abs((await direita(campo)) - borda)).toBeLessThanOrEqual(2);
    const [c, r, n, co, b, ci, u] = await Promise.all([cep, rua, numero, complemento, bairro, cidade, uf].map((f) => caixa(f(page))));
    // Cartão médio (a coluna da ficha a 1280 e 1366, de 520 a 679 px de conteúdo): quatro linhas, com o Bairro sozinho na dele.
    // A partir de 680 (`GRADE_A_PARTIR_DE`), a grade de três linhas.
    if ((await caixa(page.getByTestId('grade-do-endereco'))).width < 680) {
      expect(largura).toBeLessThanOrEqual(1366);
      for (const [x, y] of [[c, r], [n, co], [ci, u]]) expect(Math.abs(x.y - y.y)).toBeLessThan(2);
      for (const x of [n, b, ci]) expect(Math.abs(x.x - c.x)).toBeLessThan(2);
      expect(Math.abs((await direita(complemento(page))) - borda)).toBeLessThanOrEqual(2);
      expect([n.y > c.y + c.height, b.y > n.y + n.height, ci.y > b.y + b.height]).toEqual([true, true, true]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(errosDaPagina).toEqual([]);
      return;
    }
    // Linhas: CEP e Rua; Número, Complemento e Bairro; Cidade e UF, cada uma alinhada pelo topo e a coluna 1 alinhada à esquerda.
    expect(Math.abs(c.y - r.y)).toBeLessThan(2);
    expect(Math.abs(n.y - co.y)).toBeLessThan(2);
    expect(Math.abs(n.y - b.y)).toBeLessThan(2);
    expect(Math.abs(ci.y - u.y)).toBeLessThan(2);
    expect(n.y).toBeGreaterThan(c.y + c.height);
    expect(ci.y).toBeGreaterThan(n.y + n.height);
    for (const x of [n.x, ci.x]) expect(Math.abs(x - c.x)).toBeLessThan(2);
    // Proporções 1 : 3, 1 : 1 : 2 e 3 : 1 (a Rua é três colunas e dois vãos, logo mais de 2,5 vezes o CEP).
    expect(r.width / c.width).toBeGreaterThan(2.5);
    expect(Math.abs(n.width - co.width)).toBeLessThan(2);
    expect(b.width / n.width).toBeGreaterThan(1.8);
    expect(ci.width / u.width).toBeGreaterThan(2.5);
    // Cidade e UF com a mesma base (o botão da UF tem a altura do campo).
    expect(Math.abs(ci.y + ci.height - (u.y + u.height))).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

// Novo aluno (a tela da queixa): o endereço também vai até a borda do cartão. Depende de o `FormAluno` não pôr o teto de
// 560 px em volta do endereço (`estilos.endereco`), que é o que deixava o bloco vazio à direita.
for (const [largura, altura] of [[1440, 900], [1920, 1080]] as const) {
  test(`Novo aluno ${largura} px: o endereço ocupa a largura do cartão "Contato e endereço"`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    });
    await page.goto('/treinador/alunos/novo');
    await expect(cep(page)).toBeVisible();
    const borda = await direitaDoConteudo(page);
    for (const campo of [rua(page), bairro(page), uf(page)]) expect(Math.abs((await direita(campo)) - borda)).toBeLessThanOrEqual(2);
    expect(errosDaPagina).toEqual([]);
  });
}

test('390 px: um campo por linha, na ordem CEP, Rua, Número, Complemento, Bairro, Cidade, UF', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 390, 844);
  const caixas = await Promise.all([cep, rua, numero, complemento, bairro, cidade, uf].map((f) => caixa(f(page))));
  for (let i = 1; i < caixas.length; i++) {
    expect(Math.abs(caixas[i].x - caixas[0].x)).toBeLessThan(2);
    expect(Math.abs(caixas[i].width - caixas[0].width)).toBeLessThan(2);
    expect(caixas[i].y).toBeGreaterThan(caixas[i - 1].y + caixas[i - 1].height);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});

test('UF: rótulo "UF *" em cima do botão (fora dele), o botão só com o valor; abre a lista e escolhe pelo teclado', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, 800);
  const botao = uf(page);
  await expect(botao).toHaveText('—');
  await expect(botao).not.toContainText('UF');
  const rotulo = await caixa(cartao(page).getByText('UF *', { exact: true }));
  const b = await caixa(botao);
  expect(rotulo.y + rotulo.height).toBeLessThanOrEqual(b.y + 1);
  expect(Math.abs(rotulo.x - b.x)).toBeLessThan(2);
  // Teclado: Tab da Cidade chega na UF; Esc fecha sem escolher; Enter abre, digita na busca, Tab vai à opção, Espaço escolhe.
  await cidade(page).focus();
  await page.keyboard.press('Tab');
  await expect(botao).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(botao).toHaveText('—');
  await expect(botao).toBeFocused();
  await page.keyboard.press('Enter');
  const busca = page.getByRole('dialog').getByRole('textbox', { name: 'Buscar' });
  await busca.focus();
  await page.keyboard.type('PR');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('dialog').getByRole('radio', { name: 'PR', exact: true })).toBeFocused();
  await page.keyboard.press(' ');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(botao).toHaveText('PR');
  await expect(botao).toBeFocused();
  expect(errosDaPagina).toEqual([]);
});

test('preencher um campo pede CEP, rua, número, cidade e UF; completo, salva e volta igual depois de recarregar', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, 1280, 800);
  const salvar = page.getByRole('button', { name: 'Salvar', exact: true });
  await bairro(page).fill('Bairro Exemplo');
  for (const falta of ['Informe o CEP.', 'Informe a rua ou avenida.', 'Informe o número (ou s/n).', 'Informe a cidade.', 'Escolha a UF.']) {
    await expect(cartao(page).getByText(falta, { exact: true })).toBeVisible();
  }
  await expect(salvar).toBeDisabled();

  await cep(page).fill('01310100');
  await rua(page).fill('Rua Exemplo');
  await numero(page).fill('100');
  await complemento(page).fill('Sala 2');
  await cidade(page).fill('Cidade Exemplo');
  await uf(page).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'PR', exact: true }).click();
  await expect(cartao(page).getByText('Escolha a UF.', { exact: true })).toHaveCount(0);
  await expect(salvar).toBeEnabled();
  await salvar.click();
  await expect(page.getByText('Dados salvos.')).toBeVisible();
  const envio = pedidos.find((p) => p.metodo === 'PUT')?.corpo as { endereco: unknown };
  const endereco = { cep: '01310-100', logradouro: 'Rua Exemplo', numero: '100', complemento: 'Sala 2', bairro: 'Bairro Exemplo', cidade: 'Cidade Exemplo', uf: 'PR' };
  expect(envio.endereco).toEqual(endereco);

  await page.reload();
  await editar(page);
  await expect(cep(page)).toHaveValue('01310-100');
  await expect(rua(page)).toHaveValue('Rua Exemplo');
  await expect(numero(page)).toHaveValue('100');
  await expect(complemento(page)).toHaveValue('Sala 2');
  await expect(bairro(page)).toHaveValue('Bairro Exemplo');
  await expect(cidade(page)).toHaveValue('Cidade Exemplo');
  await expect(uf(page)).toHaveText('PR');
  expect(errosDaPagina).toEqual([]);
});

// Capturas para conferir o desenho (não comparam pixels): 390, 1280 (cartão estreito) e 1920 (grade) nos três temas, com
// os erros abertos.
for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
  for (const [largura, altura] of [[390, 844], [1280, 800], [1920, 1080]] as const) {
    test(`captura ${largura} px, tema ${tema.toLowerCase()}`, async ({ page }) => {
      const { errosDaPagina } = await abrir(page, largura, altura, tema);
      await cidade(page).fill('Cidade Exemplo');
      await expect(cartao(page).getByText('Escolha a UF.', { exact: true })).toBeVisible();
      await capturar(page, `endereco-em-grade-${largura}-${tema.toLowerCase()}`);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
