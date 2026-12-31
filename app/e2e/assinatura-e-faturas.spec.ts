import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConsumoDoPlano, MinhaConta } from '../src/api/tipos';
import { CLARO } from '../src/tema/tokens';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * Assinatura e faturas em página única (14/12; `docs/planos/assinatura-e-faturas-pagina-unica-14-12.md`): sem abas, quatro
 * seções em duas colunas independentes 2/3 + 1/3 (15/12, `assinatura-e-faturas-ajustes-15-12.md`), empilhadas no estreito;
 * os `?aba=` antigos levam à seção. Só dados fictícios.
 */

const ONLINE = process.env.EXPO_PUBLIC_CONTA_CONTRATAR_E_PAGAR_NO_APP === 'true';
const CONTA: MinhaConta = {
  previa: false,
  cliente: {
    nome: 'Consultoria Fictícia LTDA',
    documento: '11.222.333/0001-81',
    endereco: { logradouro: 'Rua Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Cascavel', uf: 'PR', cep: '85801-000' },
    // A Central guarda o principal com o nome "Principal": a palavra aparece uma vez só (o selo).
    contatos: [
      { nome: 'Financeiro fictício', email: 'financeiro@exemplo.invalid', telefone: '(45) 99999-7777', principal: false },
      { nome: 'Principal', email: 'principal@exemplo.invalid', telefone: '(45) 99999-8888', principal: true },
    ],
  },
  contratacao: {
    planoNome: 'Gratuito', valor: 0, periodicidade: 'MENSAL', diaVencimento: 10, inicio: '2026-01-10', vigenteAte: null,
    situacaoComercial: 'ATIVA', nomeInstancia: 'SARAIVA TEAM', adicionais: [],
  },
  // Fora de ordem de propósito: a tela põe a mais recente em cima.
  cobrancas: [
    { id: 'f0000000-0000-4000-8000-000000000702', competenciaInicio: '2026-08-01', competenciaFim: '2026-08-31', vencimento: '2026-08-10', valor: 0, situacao: 'ISENTA', vencida: false, pagoEm: null },
    { id: 'f0000000-0000-4000-8000-000000000704', competenciaInicio: '2026-10-01', competenciaFim: '2026-10-31', vencimento: '2026-10-25', valor: 49, situacao: 'ABERTA', vencida: false, pagoEm: null },
    { id: 'f0000000-0000-4000-8000-000000000701', competenciaInicio: '2026-07-01', competenciaFim: '2026-07-31', vencimento: '2026-07-10', valor: 49, situacao: 'PAGA', vencida: false, pagoEm: '2026-07-09' },
    { id: 'f0000000-0000-4000-8000-000000000703', competenciaInicio: '2026-09-01', competenciaFim: '2026-09-30', vencimento: '2026-09-10', valor: 49, situacao: 'ABERTA', vencida: true, pagoEm: null },
  ],
};

const CONSUMO: ConsumoDoPlano = {
  planoNome: 'Gratuito', versaoDireitos: 1, direitosConfirmadosEm: '2026-10-19T12:00:00Z', consultadoEm: '2026-10-19T15:12:00Z',
  itens: [
    { codigo: 'VERDE', nome: 'Alunos ativos', usado: 120, limite: 150, disponivel: 30, unidade: 'alunos', estado: 'DISPONIVEL' },
    { codigo: 'AMBAR', nome: 'Alunos da unidade 2', usado: 160, limite: 200, disponivel: 40, unidade: 'alunos', estado: 'ATENCAO' },
    { codigo: 'VERMELHO', nome: 'Membros da equipe', usado: 5, limite: 5, disponivel: 0, unidade: 'membros', estado: 'ATINGIDO' },
    { codigo: 'SEM_LIMITE', nome: 'Membros convidados', usado: 3, limite: null, disponivel: null, unidade: 'membros', estado: 'SEM_LIMITE_CONFIGURADO' },
  ],
};

async function abrir(page: Page, caminho: string, largura: number, altura = 900, conta = CONTA, consumo = CONSUMO) {
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  // O clique no `mailto:` fica registrado e não sai da página (o navegador sem interface não tem programa de e-mail).
  await page.addInitScript(() => {
    const w = window as unknown as { mailtos: string[] };
    w.mailtos = [];
    const clicar = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      if (this.href.startsWith('mailto:')) w.mailtos.push(this.href);
      else clicar.call(this);
    };
  });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'CONTA_LER'] })),
    'GET /inscricoes': { corpo: [] },
    'GET /minha-conta': { corpo: conta },
    'GET /minha-conta/consumo': { corpo: consumo },
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { level: 2, name: 'Faturas' })).toBeVisible();
  // A tela e a grade do Consumo desenham uma coluna antes de medir a largura: no PC, só segue com as colunas e os mini
  // cartões lado a lado (antes disso a altura do Consumo e a posição do Cadastro ainda mudam).
  if (largura >= 1280 && caminho === '/treinador/minha-conta' && consumo.itens.length) {
    await expect(async () => {
      const [a, c] = [await secao(page, 'assinatura').getByTestId('cartao').first().boundingBox(), await secao(page, 'consumo').getByTestId('cartao').first().boundingBox()];
      expect(a && c && c.x > a.x).toBeTruthy();
      const [verde, ambar] = [await caixa(page.getByTestId('consumo-VERDE')), await caixa(page.getByTestId('consumo-AMBAR'))];
      expect(ambar.x).toBeGreaterThan(verde.x);
    }).toPass();
  }
  return api;
}

const secao = (page: Page, id: string) => page.getByTestId(`secao-${id}`);
const caixa = async (l: Locator) => (await caixaParada(l))!;
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

test('1280: página única sem abas, quatro seções, Consumo uma vez só e a assinatura sem "instância"', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, '/treinador/minha-conta', 1280);
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(0);
  const h2 = (await page.getByRole('heading', { level: 2 }).allTextContents()).map((t) => t.trim());
  // Ordem de leitura das colunas independentes: a da esquerda inteira, depois a da direita.
  expect(h2).toEqual(['Sua assinatura', 'Faturas', 'Consumo do plano', 'Cadastro']);
  await expect(page.getByText('Consumo do plano')).toHaveCount(1);
  const assinatura = secao(page, 'assinatura');
  await expect(assinatura.getByText('Gratuito', { exact: true })).toBeVisible();
  await expect(assinatura.getByText('Ativa', { exact: true })).toBeVisible();
  await expect(assinatura.getByText(/^R\$\s?0,00 \/ mês$/)).toBeVisible();
  await expect(assinatura.getByText('todo dia 10')).toBeVisible();
  await expect(assinatura.getByText('Consultoria: SARAIVA TEAM')).toBeVisible();
  await expect(page.getByText(/inst[aâ]ncia/i)).toHaveCount(0);
  await expect(assinatura.getByText('Nenhum adicional contratado.')).toBeVisible();
  await expect(secao(page, 'consumo').getByText('Atualizado em 19/10/2026 12:12')).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('1280: consumo sem itens (trava "só os próprios alunos"): a página abre sem o cartão de Consumo', async ({ page }) => {
  await abrir(page, '/treinador/minha-conta', 1280, 900, CONTA, { ...CONSUMO, itens: [] });
  await expect(page.getByTestId('secao-assinatura')).toBeVisible();
  await expect(page.getByTestId('secao-cadastro')).toBeVisible();
  await expect(page.getByTestId('secao-consumo')).toHaveCount(0);
  await expect(page.getByText('Consumo do plano', { exact: true })).toHaveCount(0);
});

test('1280: barra de uso verde, âmbar e vermelha com limite; "Sem limite" sem barra', async ({ page }) => {
  await abrir(page, '/treinador/minha-conta', 1280);
  const corDaBarra = (nome: string) => page.getByRole('progressbar', { name: `Uso de ${nome}` })
    .evaluate((barra) => getComputedStyle(barra.firstElementChild as Element).backgroundColor);
  expect(await corDaBarra('Alunos ativos')).toBe(rgb(CLARO.sucesso));
  expect(await corDaBarra('Alunos da unidade 2')).toBe(rgb(CLARO.atencao));
  expect(await corDaBarra('Membros da equipe')).toBe(rgb(CLARO.perigo));
  await expect(page.getByTestId('consumo-AMBAR').getByText('160 de 200')).toBeVisible();
  const semLimite = page.getByTestId('consumo-SEM_LIMITE');
  await expect(semLimite.getByText('3', { exact: true })).toBeVisible();
  await expect(semLimite.getByText('Sem limite', { exact: true })).toBeVisible();
  await expect(semLimite.getByRole('progressbar')).toHaveCount(0);
});

test('1280: faturas em tabela, da mais recente para a mais antiga, com a situação de cada uma e o resumo no cabeçalho', async ({ page }) => {
  await abrir(page, '/treinador/minha-conta', 1280);
  const faturas = secao(page, 'faturas');
  const tabela = faturas.getByRole('table', { name: 'Faturas' });
  await expect(tabela).toBeVisible();
  await expect(tabela.getByRole('columnheader')).toHaveText(['Competência', 'Vencimento', 'Valor', 'Situação', '']);
  const linhas = tabela.getByRole('row').filter({ has: page.getByRole('cell') });
  await expect(linhas).toHaveCount(4);
  await expect(linhas.nth(0)).toContainText('25/10/2026');
  await expect(linhas.nth(0)).toContainText('A vencer');
  await expect(linhas.nth(1)).toContainText('10/09/2026');
  await expect(linhas.nth(1)).toContainText('Vencida');
  await expect(linhas.nth(2)).toContainText('10/08/2026');
  await expect(linhas.nth(2)).toContainText('Isenta');
  await expect(linhas.nth(3)).toContainText('10/07/2026');
  await expect(linhas.nth(3)).toContainText('Paga');
  // As ações que já existiam continuam por fatura: "Pagar" só nas abertas.
  await expect(linhas.nth(0).getByRole('button', { name: ONLINE ? 'Pagar' : 'Pagar pelo WhatsApp' })).toBeVisible();
  await expect(linhas.nth(1).getByRole('button', { name: ONLINE ? 'Pagar' : 'Pagar pelo WhatsApp' })).toBeVisible();
  await expect(linhas.nth(2).getByRole('button')).toHaveCount(0);
  await expect(linhas.nth(3).getByRole('button')).toHaveCount(0);
  await expect(faturas.getByText('1 a vencer', { exact: true })).toBeVisible();
  await expect(faturas.getByText('1 vencida', { exact: true })).toBeVisible();
});

test('1280: Cadastro com subtítulos de bloco, contatos com copiar, "Principal" uma vez e "Falar com o suporte" à direita', async ({ page }) => {
  await abrir(page, '/treinador/minha-conta', 1280);
  const cadastro = secao(page, 'cadastro');
  await expect(page.getByText('Principal', { exact: true })).toHaveCount(1);
  await expect(cadastro.getByText('principal@exemplo.invalid')).toBeVisible();
  await expect(cadastro.getByText('11.222.333/0001-81')).toBeVisible();
  // Linhas compactas na coluna de 1/3: rótulo à esquerda, valor à direita, na mesma linha.
  const rotulo = await caixa(cadastro.getByText('Documento', { exact: true }));
  const valor = await caixa(cadastro.getByText('11.222.333/0001-81'));
  expect(valor.x).toBeGreaterThan(rotulo.x + rotulo.width);
  expect(Math.abs(valor.y - rotulo.y)).toBeLessThanOrEqual(4);
  await expect(cadastro.getByText(/fale com o suporte/i)).toHaveCount(0);
  // Subtítulos no estilo de título de bloco (não em maiúsculas).
  for (const titulo of ['Consultoria', 'Contatos']) {
    const h3 = cadastro.getByRole('heading', { level: 3, name: titulo, exact: true });
    await expect(h3).toBeVisible();
    expect(await h3.evaluate((el) => getComputedStyle(el).textTransform)).not.toBe('uppercase');
  }
  // Cada contato na linha de contato, com o "Copiar" do e-mail e do telefone.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await cadastro.getByRole('button', { name: 'Copiar e-mail de contato principal' }).click();
  await expect(page.getByText('E-mail copiado.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('principal@exemplo.invalid');
  await cadastro.getByRole('button', { name: 'Copiar telefone de Financeiro fictício' }).click();
  await expect(page.getByText('Telefone copiado.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('(45) 99999-7777');
  // "Falar com o suporte" alinhado à direita no rodapé do cartão.
  const botao = await caixa(cadastro.getByRole('button', { name: /^Falar com o suporte/ }));
  const doCartao = await caixa(cadastro.getByTestId('cartao').first());
  expect(doCartao.x + doCartao.width - (botao.x + botao.width)).toBeLessThanOrEqual(32);
  await cadastro.getByRole('button', { name: /^Falar com o suporte/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { mailtos: string[] }).mailtos.length)).toBe(1);
  expect(await page.evaluate(() => (window as unknown as { mailtos: string[] }).mailtos[0])).toMatch(/^mailto:suporte@overtraining\.app/);
});

test('1280: duas colunas independentes 2/3 + 1/3, vão fixo, cada cartão na altura do conteúdo', async ({ page }) => {
  await abrir(page, '/treinador/minha-conta', 1280);
  const c = Object.fromEntries(await Promise.all(['assinatura', 'consumo', 'faturas', 'cadastro']
    .map(async (id) => [id, await caixa(secao(page, id).getByTestId('cartao').first())] as const)));
  // Assinatura e Faturas à esquerda, Consumo e Cadastro à direita, as duas colunas começando juntas.
  expect(Math.abs(c.assinatura.y - c.consumo.y)).toBeLessThanOrEqual(1);
  expect(c.consumo.x).toBeGreaterThan(c.assinatura.x + c.assinatura.width);
  expect(c.assinatura.width / c.consumo.width).toBeGreaterThan(1.8);
  expect(c.assinatura.width / c.consumo.width).toBeLessThan(2.2);
  expect(Math.abs(c.faturas.x - c.assinatura.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(c.cadastro.x - c.consumo.x)).toBeLessThanOrEqual(1);
  // O mesmo vão (24) entre os cartões de cada coluna: o Cadastro sobe junto do Consumo, não espera a linha da Assinatura.
  expect(c.faturas.y - (c.assinatura.y + c.assinatura.height)).toBeCloseTo(24, 0);
  expect(c.cadastro.y - (c.consumo.y + c.consumo.height)).toBeCloseTo(24, 0);
});

test('1280: Consumo em mini cartões lado a lado, "Sem limite" como selo sob o número e "Atualizado em" logo abaixo, sem vazio', async ({ page }) => {
  await abrir(page, '/treinador/minha-conta', 1280);
  const consumo = secao(page, 'consumo').getByTestId('cartao').first();
  const verde = await caixa(page.getByTestId('consumo-VERDE'));
  const ambar = await caixa(page.getByTestId('consumo-AMBAR'));
  const vermelho = await caixa(page.getByTestId('consumo-VERMELHO'));
  // Dois por linha: lado a lado, na mesma altura.
  expect(Math.abs(verde.y - ambar.y)).toBeLessThanOrEqual(1);
  expect(ambar.x).toBeGreaterThan(verde.x + verde.width);
  expect(vermelho.y).toBeGreaterThan(verde.y + verde.height - 1);
  const semLimite = page.getByTestId('consumo-SEM_LIMITE');
  const numero = await caixa(semLimite.getByText('3', { exact: true }));
  const selo = await caixa(semLimite.getByText('Sem limite', { exact: true }));
  expect(selo.y).toBeGreaterThanOrEqual(numero.y + numero.height - 1);
  // "Atualizado em" logo abaixo dos cartões e o cartão termina logo depois dele.
  const atualizado = await caixa(consumo.getByText(/^Atualizado em /));
  const ultimo = Math.max(...(await Promise.all(['VERDE', 'AMBAR', 'VERMELHO', 'SEM_LIMITE'].map((c) => caixa(page.getByTestId(`consumo-${c}`))))).map((c) => c.y + c.height));
  expect(atualizado.y - ultimo).toBeGreaterThanOrEqual(0);
  expect(atualizado.y - ultimo).toBeLessThanOrEqual(16);
  const cartao = await caixa(consumo);
  expect(cartao.y + cartao.height - (atualizado.y + atualizado.height)).toBeLessThanOrEqual(32);
  // Números na fonte do app (não a mono), com algarismos tabulares.
  const fonte = await semLimite.getByText('3', { exact: true }).evaluate((el) => [getComputedStyle(el).fontFamily, getComputedStyle(el).fontVariantNumeric]);
  expect(fonte[0]).not.toMatch(/mono/i);
  expect(fonte[1]).toContain('tabular-nums');
});

test('390: tudo empilha na ordem assinatura, consumo, faturas e cadastro', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, '/treinador/minha-conta', 390, 844);
  // Espera o layout assentar (a grade do Consumo mede a largura antes de montar as linhas).
  await expect(async () => {
    const caixas = await Promise.all(['assinatura', 'consumo', 'faturas', 'cadastro'].map((id) => caixa(secao(page, id))));
    for (let i = 1; i < caixas.length; i++) {
      expect(Math.abs(caixas[i].x - caixas[0].x)).toBeLessThanOrEqual(1);
      expect(caixas[i].y).toBeGreaterThanOrEqual(caixas[i - 1].y + caixas[i - 1].height);
    }
  }).toPass({ timeout: 10_000 });
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
  expect(errosDaPagina).toEqual([]);
});

for (const [caminho, rota] of [['/treinador/minha-conta', 'rota inteira'], ['/treinador/configuracoes/minha-conta', 'dentro de Configurações']] as const) {
  test(`1280, ${rota}: ?aba= antigo sai do endereço e a página rola até a seção`, async ({ page }) => {
    // Sem o `?aba=`, o Cadastro (segunda linha) fica fora da janela baixa: é a rolagem que o traz.
    await abrir(page, caminho, 1280, 420);
    await expect(page.getByRole('heading', { level: 2, name: 'Cadastro' })).not.toBeInViewport();
    for (const [aba, titulo] of [['cadastro', 'Cadastro'], ['faturas', 'Faturas']] as const) {
      await page.goto(`${caminho}?aba=${aba}`);
      await expect(page).toHaveURL(new RegExp(`${caminho.replace(/\//g, '\\/')}$`));
      await expect(page.getByRole('heading', { level: 2, name: titulo })).toBeInViewport();
      await expect(page.getByRole('tab')).toHaveCount(0);
    }
  });
}


test('Starter em teste aparece como Free e preserva somente a fatura quitada', async ({ page }) => {
  test.skip(ONLINE);
  await abrir(page, '/treinador/minha-conta', 1280, 900, {
    ...CONTA,
    contratacao: { ...CONTA.contratacao, planoNome: 'Starter', valor: 59.90, situacaoComercial: 'TRIAL', vigenteAte: '2026-10-25' },
  });
  const assinatura = secao(page, 'assinatura');
  const faturas = secao(page, 'faturas');
  await expect(assinatura.getByText('Free', { exact: true })).toBeVisible();
  await expect(assinatura.getByText('R$ 0,00', { exact: true })).toBeVisible();
  await expect(assinatura.getByText('Teste até 25/10.', { exact: true })).toBeVisible();
  await expect(assinatura.getByText('Vencimento', { exact: true })).toHaveCount(0);
  await expect(faturas.getByText('Paga', { exact: true })).toBeVisible();
  await expect(faturas.getByText(/a vencer|vencida/i)).toHaveCount(0);
  await expect(faturas.getByRole('button', { name: /Pagar/ })).toHaveCount(0);
});
