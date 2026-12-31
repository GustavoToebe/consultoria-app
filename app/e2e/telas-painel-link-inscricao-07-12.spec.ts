import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConfiguracaoInscricao } from '../src/api/inscricoesTipos';
import { erroApi, json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { CODIGO, rotasDaTela } from './inscricoes-falsas';
import { caixaParada } from './layoutEstavel';

/**
 * Folha "Configurar o link de inscrição" de Interessados, reorganizada em 07/12: seções com título (Recebimento, Texto de
 * apresentação e privacidade, Planos, Link), a caixa do texto que cresce com contador, "Mostrar o preço" recuado e só
 * habilitado com "Perguntar o plano", "Gerar novo link" como ação de perigo fora do rodapé e com confirmação, rodapé com
 * Cancelar e "Salvar configuração" (só com mudança) e o "Nada mudou" como estado discreto. Teclado: Esc fecha e o foco
 * volta ao "Configurar"; Tab não sai da folha. Monitores de 1280, 1920 e 2560 px. Só dados fictícios.
 */

const LINK = `https://consultoria.exemplo.test/inscricao/${CODIGO}`;
const BASE: ConfiguracaoInscricao = {
  aberta: true, codigo: CODIGO, link: LINK, responsavelId: TREINADOR.id, texto: null, camposOcultos: [], versao: 2,
  mostrarPrecoDosPlanos: false, perguntarPlano: true,
};
const SECOES = ['Recebimento', 'Texto de apresentação e privacidade', 'Planos', 'Perguntas em destaque', 'Link'];

async function abrir(page: Page, largura: number, config: ConfiguracaoInscricao = BASE, extra: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.resolve() } });
  });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...rotasDaTela({ 'GET /inscricoes/configuracao': { corpo: config } }),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'PUT /inscricoes/configuracao': (p, route) => json(route, { ...config, ...(p.corpo as object), versao: config.versao + 1 }),
    'POST /inscricoes/configuracao/novo-link': (_p, route) => json(route, { ...config, link: `${LINK}-novo`, versao: config.versao + 1 }),
    ...extra,
  });
  await page.goto('/treinador/interessados');
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  const configurar = page.getByRole('button', { name: 'Configurar', exact: true });
  await configurar.click();
  const folha = page.getByRole('dialog', { name: 'Configurar o link de inscrição' });
  await expect(folha).toBeVisible();
  return { ...api, folha, configurar };
}

const rodapeDe = (folha: Locator) => folha.locator('[data-rodape-da-folha]');
const altura = async (l: Locator) => (await caixaParada(l))?.height ?? 0;

for (const largura of [1280, 1920, 2560]) {
  test.describe(`${largura}px`, () => {
    test('seções com título, responsável com cara de campo, rodapé visível e alvos de 44 px', async ({ page }) => {
      const { folha, naoTratadas, errosDaPagina } = await abrir(page, largura);
      expect(await folha.getByRole('heading', { level: 3 }).allTextContents()).toEqual(SECOES);

      // O responsável é um campo habilitado: o valor na cor do texto (a mesma do rótulo de um interruptor), não a do desabilitado.
      const responsavel = folha.getByRole('button', { name: 'Responsável pelas novas: Treinadora Teste. Escolher.' });
      await expect(responsavel).toBeEnabled();
      const corDoValor = await responsavel.getByText('Treinadora Teste', { exact: true }).evaluate((e) => getComputedStyle(e).color);
      const corDoTexto = await folha.getByText('Receber inscrições pelo link', { exact: true }).evaluate((e) => getComputedStyle(e).color);
      expect(corDoValor).toBe(corDoTexto);

      // Rodapé: só Cancelar e Salvar (o "Gerar novo link" mora na seção Link), à vista sem rolar.
      const rodape = rodapeDe(folha);
      await expect(rodape.getByRole('button')).toHaveCount(2);
      await expect(rodape.getByRole('button', { name: 'Cancelar' })).toBeVisible();
      await expect(rodape.getByRole('button', { name: 'Gerar novo link' })).toHaveCount(0);
      const caixaDoRodape = await caixaParada(rodape);
      expect((caixaDoRodape?.y ?? 0) + (caixaDoRodape?.height ?? 0)).toBeLessThanOrEqual(1000);

      // Folha centralizada no monitor, sem rolagem lateral da página.
      const caixa = await caixaParada(folha);
      expect(Math.abs((caixa?.x ?? 0) + (caixa?.width ?? 0) / 2 - largura / 2)).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

      // Alvos de toque.
      for (const alvo of [
        folha.getByRole('switch', { name: 'Receber inscrições pelo link' }), responsavel, folha.getByRole('switch', { name: 'Perguntar o plano' }),
        folha.getByRole('switch', { name: 'Mostrar o preço dos planos' }), folha.getByRole('button', { name: 'Copiar link' }),
        folha.getByRole('button', { name: 'Editar perguntas e campos' }), folha.getByRole('button', { name: 'Gerar novo link' }),
        rodape.getByRole('button', { name: 'Cancelar' }), rodape.getByRole('button', { name: 'Salvar configuração' }),
      ]) expect(await altura(alvo)).toBeGreaterThanOrEqual(44);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('a caixa do texto cresce com o texto e o contador acompanha', async ({ page }) => {
      const { folha } = await abrir(page, largura);
      const campo = folha.getByLabel('Texto de apresentação e privacidade (opcional)');
      await expect(folha.getByText('0/2.000')).toBeVisible();
      const antes = await altura(campo);
      const texto = Array.from({ length: 10 }, (_, i) => `Linha ${i + 1} do texto fictício de apresentação.`).join('\n');
      await campo.fill(texto);
      await expect(folha.getByText(`${texto.length}/2.000`)).toBeVisible();
      await expect.poll(() => altura(campo)).toBeGreaterThan(antes + 60);
      // Cresceu em vez de rolar por dentro.
      expect(await campo.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
    });

    test('"Mostrar o preço" recuado, só habilitado com "Perguntar o plano" ligado', async ({ page }) => {
      const { folha } = await abrir(page, largura);
      const perguntar = folha.getByRole('switch', { name: 'Perguntar o plano' });
      const preco = folha.getByRole('switch', { name: 'Mostrar o preço dos planos' });
      const xPergunta = (await caixaParada(folha.getByText('Perguntar o plano', { exact: true })))?.x ?? 0;
      const xPreco = (await caixaParada(folha.getByText('Mostrar o preço dos planos', { exact: true })))?.x ?? 0;
      expect(xPreco - xPergunta).toBeGreaterThanOrEqual(16);
      await expect(preco).toBeEnabled();
      await perguntar.click();
      await expect(preco).toBeDisabled();
      await expect(preco).not.toBeChecked();
      await expect(folha.getByText('Ligue "Perguntar o plano" para mostrar o preço dos planos.')).toBeVisible();
    });

    test('Salvar só com mudança; "Nada mudou" discreto no rodapé; Cancelar desfaz sem gravar', async ({ page }) => {
      const { folha, configurar, pedidos } = await abrir(page, largura);
      const rodape = rodapeDe(folha);
      const salvar = rodape.getByRole('button', { name: 'Salvar configuração' });
      const nadaMudou = rodape.getByText('Nada mudou desde o último salvar.');
      await expect(salvar).toBeDisabled();
      await expect(nadaMudou).toBeVisible();
      // Discreto: texto pequeno e na cor suave (não a do texto principal).
      const corDoAviso = await nadaMudou.evaluate((e) => getComputedStyle(e).color);
      const corDoTexto = await folha.getByText('Receber inscrições pelo link', { exact: true }).evaluate((e) => getComputedStyle(e).color);
      expect(corDoAviso).not.toBe(corDoTexto);

      const receber = folha.getByRole('switch', { name: 'Receber inscrições pelo link' });
      await receber.click();
      await expect(salvar).toBeEnabled();
      await expect(nadaMudou).toHaveCount(0);

      // Cancelar fecha sem gravar e, ao reabrir, volta ao gravado.
      await rodape.getByRole('button', { name: 'Cancelar' }).click();
      await expect(folha).toHaveCount(0);
      expect(pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
      await configurar.click();
      await expect(folha.getByRole('switch', { name: 'Receber inscrições pelo link' })).toBeChecked();

      // Salvar manda a mudança e fecha.
      await folha.getByRole('switch', { name: 'Receber inscrições pelo link' }).click();
      await rodapeDe(folha).getByRole('button', { name: 'Salvar configuração' }).click();
      await expect(page.getByText('Link de inscrição salvo (desligado).')).toBeVisible();
      await expect(folha).toHaveCount(0);
      expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/inscricoes/configuracao')?.corpo).toMatchObject({ aberta: false, versao: 2 });
    });

    test('"Gerar novo link" é perigo, travado com mudança e pede confirmação dizendo que o link atual para', async ({ page }) => {
      const { folha, pedidos } = await abrir(page, largura);
      const gerar = folha.getByRole('button', { name: 'Gerar novo link' });
      await expect(gerar).toBeEnabled();
      // Com alteração não salva, trava com o motivo.
      await folha.getByRole('switch', { name: 'Perguntar o plano' }).click();
      await expect(gerar).toBeDisabled();
      await expect(folha.getByText('Salve ou desfaça as alterações antes.')).toBeVisible();
      await folha.getByRole('switch', { name: 'Perguntar o plano' }).click();
      await expect(gerar).toBeEnabled();

      await gerar.click();
      const painel = page.getByRole('alertdialog', { name: 'Gerar novo link?' });
      await expect(painel).toBeVisible();
      await expect(painel.getByText(/O link atual para de funcionar/)).toBeVisible();
      // Cancelar a confirmação não gera nada.
      await painel.getByRole('button', { name: 'Cancelar' }).click();
      await expect(painel).toHaveCount(0);
      expect(pedidos.some((p) => p.caminho === '/inscricoes/configuracao/novo-link')).toBe(false);

      await gerar.click();
      await page.getByRole('alertdialog', { name: 'Gerar novo link?' }).getByRole('button', { name: 'Gerar novo link' }).click();
      await expect(page.getByText('Novo link gerado. O anterior parou de funcionar.')).toBeVisible();
      expect(pedidos.find((p) => p.caminho === '/inscricoes/configuracao/novo-link')?.corpo).toEqual({ versao: 2 });
    });

    test('Esc fecha e devolve o foco ao "Configurar"; Tab não sai da folha', async ({ page }) => {
      const { folha, configurar } = await abrir(page, largura);
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]')?.getAttribute('aria-label') ?? null))
          .toBe('Configurar o link de inscrição');
      }
      await page.keyboard.press('Escape');
      await expect(folha).toHaveCount(0);
      await expect(configurar).toBeFocused();
    });

    test('erro da API ao salvar aparece no rodapé e a folha continua aberta', async ({ page }) => {
      const { folha } = await abrir(page, largura, BASE, {
        'PUT /inscricoes/configuracao': erroApi(422, 'Configuração fictícia recusada.', 'INSCRICAO_INVALIDA'),
      });
      await folha.getByRole('switch', { name: 'Receber inscrições pelo link' }).click();
      await rodapeDe(folha).getByRole('button', { name: 'Salvar configuração' }).click();
      await expect(rodapeDe(folha).getByText('Configuração fictícia recusada.')).toBeVisible();
      await expect(folha).toBeVisible();
    });

    test('sem link gerado: a seção Link explica e não oferece "Gerar novo link"', async ({ page }) => {
      const { folha } = await abrir(page, largura, { ...BASE, aberta: false, codigo: null, link: null, responsavelId: null });
      await expect(folha.getByText('Ligue "Receber inscrições pelo link" e salve para gerar o link.')).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Gerar novo link' })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: 'Copiar link' })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: 'Responsável pelas novas: Sem responsável. Escolher.' })).toBeEnabled();
    });
  });
}
