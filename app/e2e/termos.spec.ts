import { expect, test, type Locator, type Page } from '@playwright/test';

import { ALUNO, erroApi, sessao, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { abrirAceiteDoAluno, abrirTermosDaEquipe, COLCHETE_DE_MODELO, TERMOS, TERMOS_DO_ALUNO } from './termos-falsos';
import { caixaParada } from './layoutEstavel';

/** O sino fica no canto de cima à direita de todo cabeçalho do treinador (N4, 21/12): a borda direita da área é a dele. */
const sino = (page: Page) => page.getByRole('button', { name: /^(Notificações|\d+ notificaç(ão não lida|ões não lidas))$/ });

/*
 * Termos e privacidade em coluna de leitura (pedido de 11/12; plano `docs/planos/termos-coluna-de-leitura-11-12.md`):
 * - cabeçalho que não gruda: h1, "Versão de … · aceita por você em …", o selo "Rascunho em revisão" (só da equipe) e
 *   "Baixar PDF" à direita;
 * - abas "Termo de uso | Aviso de privacidade", um documento por vez, a aba no link (`?aba=aviso-de-privacidade`) e a troca
 *   voltando ao começo do documento;
 * - até três áreas, no máximo 1400 (`dominio/colunasDosTermos`): índice "Nesta página" parado na lateral | texto em uma
 *   coluna de até 720 | notas do advogado (só equipe, só com notas). No estreito, "Ir para seção" no topo e as notas acima
 *   das abas. Centralizadas na rota inteira e na releitura do aluno; no item de Configurações, encostadas no menu (11/12).
 * O aluno, a página pública, o aceite e o PDF nunca mostram as notas. Os textos são os `.md` reais da API (`termos-falsos.ts`);
 * o contato é fictício. A comparação palavra por palavra com a base fica em `termos-texto.spec.ts`.
 * Substitui o spec de 28/11 e 08/12 (três colunas coladas à esquerda e os dois documentos lado a lado de 2560 em diante): o
 * pedido de 11/12 trocou esse desenho, então saíram as asserções de "Versão e aceite" na coluna, das colunas lado a lado,
 * do bloco colado à esquerda e do "índice ausente no estreito" (agora é o "Ir para seção").
 */
const VAO = 32;
const VERSAO = 'Versão de 26/10/2026 · aceita por você em 28/11/2026';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

/** Caixa do elemento e as margens dele dentro do pai (a área do item, não a janela: a lista de Configurações fica à esquerda). */
const margens = (el: Element) => {
  const b = el.getBoundingClientRect();
  const p = el.parentElement!.getBoundingClientRect();
  return { esquerda: b.left - p.left, direita: p.right - b.right, largura: b.width };
};

/**
 * Item de Configurações (menu ao lado, a partir de 1024): o bloco encosta à esquerda da área do item, a sobra fica à direita.
 * Em 390 não há menu (vai para a rota inteira) e o bloco fica centralizado como em `/treinador/termos`.
 */
function encostadoNoMenu(bloco: { esquerda: number; direita: number }, largura: number) {
  if (largura >= 1024) expect(bloco.esquerda).toBeLessThanOrEqual(2);
  else expect(Math.abs(bloco.esquerda - bloco.direita)).toBeLessThanOrEqual(2);
}

/** O índice inteiro dentro da janela (o cartão nunca passa da base: a lista rola por dentro). */
async function cabeNaJanela(indice: Locator) {
  await expect(async () => {
    const { topo, base, janela } = await indice.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { topo: b.top, base: b.bottom, janela: window.innerHeight };
    });
    expect(topo).toBeGreaterThanOrEqual(0);
    expect(base).toBeLessThanOrEqual(janela);
  }).toPass({ timeout: 5_000 });
}

/** A rolagem da página (o primeiro ancestral rolável do texto). */
const rolagemDaPagina = (page: Page) => page.getByTestId('leitura-dos-termos').evaluate((h) => {
  let el = h.parentElement;
  while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
  return el ? el.scrollTop : -1;
});

/** Quanto falta para o fim da rolagem da página. */
const faltaRolar = (page: Page) => page.getByTestId('leitura-dos-termos').evaluate((h) => {
  let el = h.parentElement;
  while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
  return el ? el.scrollHeight - el.clientHeight - el.scrollTop : Number.NaN;
});

/** `window.print` só conta (não abre o diálogo): o bloco de impressão fica na página para ser conferido. */
async function simularImpressao(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __impressoes: number }).__impressoes = 0;
    window.print = () => { (window as unknown as { __impressoes: number }).__impressoes += 1; };
  });
  return () => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes);
}

// Arranjo pela largura do item de Configurações (menu aberto, lista de 300 à esquerda): 390 é a rota inteira, 1280 (~700)
// e 1366 (~776) só o texto; de 1920 (~1330) em diante índice | texto | notas, parados em 1400. Ao lado do menu o bloco
// encosta à esquerda e a sobra fica só à direita (Gustavo, 11/12); a rota inteira (390 aqui) continua centralizada.
const ARRANJO = { 390: 'texto', 1280: 'texto', 1366: 'texto', 1920: 'notas', 2560: 'notas', 3440: 'notas' } as const;
for (const largura of [390, 1280, 1366, 1920, 2560, 3440] as const) {
  const arranjo = ARRANJO[largura];
  test.describe(`termos da equipe (${largura}px)`, () => {
    test('cabeçalho, abas no link, coluna de leitura ao lado do menu, índice e notas', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirTermosDaEquipe(page, largura, 'CLARO');
      const h1 = page.getByRole('heading', { level: 1, name: 'Termos e privacidade' });
      await expect(h1).toBeVisible();
      await expect(page.getByText(VERSAO)).toBeVisible();
      await expect(page.getByText('Rascunho em revisão')).toBeVisible();
      const pdf = page.getByRole('button', { name: 'Baixar PDF' });
      await expect(pdf).toHaveCount(1);
      await expect(pdf).toBeEnabled();
      if (largura > 390) {
        // "Baixar PDF" à direita do título, encostado no sino (8 px), que fecha o conjunto na borda direita.
        const caixaDoPdf = (await caixaParada(pdf))!;
        const bloco = (await caixaParada(page.getByTestId('bloco-dos-termos')))!;
        expect(caixaDoPdf.x).toBeGreaterThan((await caixaParada(h1))!.x + 200);
        const fim = (await caixaParada(sino(page)))!;
        expect(Math.abs(caixaDoPdf.x + caixaDoPdf.width + 8 - fim.x)).toBeLessThanOrEqual(2);
        expect(Math.abs(fim.x + fim.width - (bloco.x + bloco.width))).toBeLessThanOrEqual(2);
      }

      // Um documento por vez, numa coluna só de até 720 (nunca em várias colunas), com o contato montado e nenhum colchete.
      await expect(page.getByRole('tab', { name: 'Termo de uso' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('heading', { level: 2, name: 'Termo de uso', exact: true })).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 2, name: 'Aviso de privacidade', exact: true })).toHaveCount(0);
      await expect(page.getByTestId('leitura-dos-termos')).toHaveCount(1);
      await expect(page.getByText('(45) 99999-8888')).toBeVisible();
      await expect(page.getByText(/PREENCHER|REVISAR COM ADVOGADO|RASCUNHO \[|\{\{/)).toHaveCount(0);
      expect(COLCHETE_DE_MODELO.test(await page.locator('body').innerText())).toBe(false);
      const leitura = (await caixaParada(page.getByTestId('leitura-dos-termos')))!;
      expect(leitura.width).toBeLessThanOrEqual(721);
      if (largura >= 1920) expect(leitura.width).toBeGreaterThanOrEqual(680);
      // Tipografia de leitura: corpo de 16 com entrelinha de ~1,6.
      const corpo = await page.getByText(/^O aplicativo permite que o seu treinador/).evaluate((el) => {
        const e = getComputedStyle(el);
        return { tamanho: parseFloat(e.fontSize), entrelinha: parseFloat(e.lineHeight) };
      });
      expect(corpo.tamanho).toBe(16);
      expect(corpo.entrelinha / corpo.tamanho).toBeGreaterThanOrEqual(1.55);
      expect(corpo.entrelinha / corpo.tamanho).toBeLessThanOrEqual(1.7);

      // Sem passar de 1400; no item de Configurações, colado à esquerda (junto do menu) com a sobra só à direita.
      const bloco = await page.getByTestId('bloco-dos-termos').evaluate(margens);
      encostadoNoMenu(bloco, largura);
      expect(bloco.largura).toBeLessThanOrEqual(1400);
      if (largura >= 2560) {
        expect(bloco.largura).toBeGreaterThanOrEqual(1398);
        expect(bloco.direita).toBeGreaterThan(400);
      }

      const indice = page.getByRole('navigation', { name: 'Nesta página' });
      const notas = page.getByRole('complementary', { name: 'Notas para a revisão do advogado' });
      if (arranjo === 'notas') {
        // Índice | texto | notas, vão de 32 entre eles, o conjunto de borda a borda do bloco, todos na mesma linha.
        await expect(indice).toBeVisible();
        await expect(notas).toBeVisible();
        await expect(notas.getByText('base legal da transferência internacional')).toBeVisible();
        const [i, n, b] = [(await caixaParada(indice))!, (await caixaParada(notas))!, (await caixaParada(page.getByTestId('bloco-dos-termos')))!];
        expect(Math.abs(leitura.x - (i.x + i.width + VAO))).toBeLessThanOrEqual(2);
        expect(Math.abs(n.x - (leitura.x + leitura.width + VAO))).toBeLessThanOrEqual(2);
        expect(Math.abs(i.x - b.x)).toBeLessThanOrEqual(2);
        expect(Math.abs(n.x + n.width - (b.x + b.width))).toBeLessThanOrEqual(2);
        expect(Math.abs(i.y - leitura.y)).toBeLessThanOrEqual(2);
        expect(Math.abs(n.y - leitura.y)).toBeLessThanOrEqual(2);
        if (largura >= 2560) {
          expect(leitura.width).toBe(720);
          expect(b.width).toBe(1400);
        }
        await expect(page.getByRole('button', { name: 'Ir para seção' })).toHaveCount(0);
      } else {
        // Estreito: sem índice ao lado; "Ir para seção" recolhido no topo do documento e as notas acima das abas.
        await expect(indice).toHaveCount(0);
        await expect(notas).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Ir para seção' })).toHaveAttribute('aria-expanded', 'false');
        const caixaDasNotas = (await caixaParada(page.getByText('Notas para a revisão do advogado')))!;
        expect(caixaDasNotas.y + caixaDasNotas.height).toBeLessThan((await caixaParada(page.getByRole('tablist')))!.y);
        await expect(page.getByText('base legal da transferência internacional')).toBeVisible();
      }

      // A aba no link: trocar vai para `?aba=aviso-de-privacidade`, mostra só o aviso e volta ao começo do documento.
      await page.getByRole('tab', { name: 'Aviso de privacidade' }).click();
      await expect(page).toHaveURL(/[?&]aba=aviso-de-privacidade/);
      await expect(page.getByRole('heading', { level: 3, name: '1. Quem cuida dos seus dados' })).toBeInViewport();
      await expect(page.getByRole('heading', { level: 3, name: '8. Contato' })).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 2, name: 'Termo de uso', exact: true })).toHaveCount(0);
      await expect(page.getByText('(45) 99999-8888')).toBeVisible();
      if (arranjo === 'notas') await expect(indice.getByRole('button')).toHaveCount(10);
      await page.getByRole('tab', { name: 'Termo de uso' }).click();
      await expect(page).toHaveURL(/[?&]aba=termo-de-uso/);
      await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeInViewport();

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('índice: rola até a seção, marca a visível e acompanha a rolagem na lateral', async ({ page }) => {
      const { errosDaPagina } = await abrirTermosDaEquipe(page, largura, 'CLARO');
      await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeVisible();
      if (arranjo !== 'notas') {
        // "Ir para seção": abre a lista das seções do documento aberto; escolher fecha a lista e rola até a seção.
        const ir = page.getByRole('button', { name: 'Ir para seção' });
        await ir.click();
        await expect(ir).toHaveAttribute('aria-expanded', 'true');
        const lista = page.getByRole('navigation', { name: 'Seções: Termo de uso' });
        await expect(lista.getByRole('button')).toHaveCount(8);
        await expect(lista.getByRole('button', { name: '1. O que é este aplicativo' })).toHaveAttribute('aria-current', 'location');
        await lista.getByRole('button', { name: '4. Uso adequado' }).click();
        await expect(ir).toHaveAttribute('aria-expanded', 'false');
        await expect(lista).toHaveCount(0);
        await expect(page.getByRole('heading', { level: 3, name: '4. Uso adequado' })).toBeInViewport();
        // Fechado, a seção marcada fica ao lado do rótulo.
        await expect(page.getByText('4. Uso adequado', { exact: true }).first()).toBeVisible();
        expect(errosDaPagina).toEqual([]);
        return;
      }
      const indice = page.getByRole('navigation', { name: 'Nesta página' });
      const botao = (nome: string) => indice.getByRole('button', { name: nome });
      await expect(indice.getByTestId('cartao')).toHaveCount(1);
      await expect(indice.getByRole('button')).toHaveCount(8);
      await cabeNaJanela(indice);
      await expect(botao('1. O que é este aplicativo')).toHaveAttribute('aria-current', 'location');
      // Rolando à mão até o título 2 passar de 30% da altura (`dominio/termos.secaoAtiva`), sem chegar ao fim.
      const chegouAoFim = await page.getByRole('heading', { level: 3, name: '2. Sua conta' }).evaluate((h) => {
        let el = h.parentElement;
        while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
        if (!el) return true;
        el.scrollTop = Math.max(1, el.scrollTop + h.getBoundingClientRect().top - window.innerHeight * 0.28);
        return el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      });
      expect(chegouAoFim).toBe(false);
      await expect(botao('2. Sua conta')).toHaveAttribute('aria-current', 'location');
      await expect(botao('1. O que é este aplicativo')).not.toHaveAttribute('aria-current', 'location');
      // Do começo ao fim da página, cada seção tem a vez dela, na ordem: nenhuma é pulada na última tela (27/12).
      const acesas = await indice.evaluate(async (nav, id) => {
        let el = document.querySelector(`[data-testid="${id}"]`)?.parentElement ?? null;
        while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
        const vistas: string[] = [];
        if (!el) return vistas;
        const quadro = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r)); });
        for (let y = 0, fim = el.scrollHeight - el.clientHeight; ; y = Math.min(y + 20, fim)) {
          el.scrollTop = y;
          await quadro();
          await quadro();
          const nome = nav.querySelector('[aria-current="location"]')?.getAttribute('aria-label')?.split('.')[0] ?? '';
          if (vistas.at(-1) !== nome) vistas.push(nome);
          if (y >= fim) break;
        }
        return vistas;
      }, 'leitura-dos-termos');
      expect(acesas).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
      // O toque marca na hora e rola até a seção.
      await botao('4. Uso adequado').click();
      expect(await botao('4. Uso adequado').getAttribute('aria-current')).toBe('location');
      await expect(page.getByRole('heading', { level: 3, name: '4. Uso adequado' })).toBeInViewport();
      // Rolando à mão até o fim: marca o último; o índice e as notas continuam à vista, na lateral, sem cobrir o texto.
      const texto = (await caixaParada(page.getByTestId('leitura-dos-termos')))!;
      await page.mouse.move(texto.x + texto.width / 2, 500);
      await page.mouse.wheel(0, 20000);
      await expect(botao('8. Contato')).toHaveAttribute('aria-current', 'location');
      await cabeNaJanela(indice);
      await expect(page.getByRole('complementary', { name: 'Notas para a revisão do advogado' })).toBeInViewport();
      const [i, t] = [(await caixaParada(indice))!, (await caixaParada(page.getByTestId('leitura-dos-termos')))!];
      expect(i.x + i.width).toBeLessThanOrEqual(t.x - VAO + 2);
      // Trocar de aba lá embaixo volta ao começo do documento novo (as abas não grudam: o clique as traz para a vista).
      await page.getByRole('tab', { name: 'Aviso de privacidade' }).click();
      await expect(page.getByRole('heading', { level: 3, name: '1. Quem cuida dos seus dados' })).toBeInViewport();
      await expect.poll(() => rolagemDaPagina(page)).toBeLessThanOrEqual(1);
      await expect(indice.getByRole('button', { name: '1. Quem cuida dos seus dados' })).toHaveAttribute('aria-current', 'location');
      expect(errosDaPagina).toEqual([]);
    });

    test('erro da API mostra a mensagem e o "Tentar de novo" recupera', async ({ page }) => {
      let falhar = true;
      const { errosDaPagina } = await abrirTermosDaEquipe(page, largura, 'ESCURO', {
        'GET /termos': (_p, route) => {
          if (!falhar) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(TERMOS) });
          const { status, corpo } = erroApi(500, 'Erro interno.');
          return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
        },
      });
      await expect(page.getByRole('heading', { level: 1, name: 'Termos e privacidade' })).toBeVisible();
      const tentar = page.getByRole('button', { name: 'Tentar de novo' });
      await expect(tentar).toBeVisible();
      await expect(page.getByRole('button', { name: 'Baixar PDF' })).toHaveCount(0);
      falhar = false;
      await tentar.click();
      await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('texto sem seções e sem notas: nada de índice vazio nem de "Ir para seção", e o texto ao lado do menu', async ({ page }) => {
      const vazio = { ...TERMOS, notasInternas: [], documentos: TERMOS.documentos.map((d) => ({ ...d, texto: 'Texto fictício sem seções.' })) };
      const { errosDaPagina } = await abrirTermosDaEquipe(page, largura, 'CLARO', { 'GET /termos': { corpo: vazio } });
      await expect(page.getByText('Texto fictício sem seções.')).toHaveCount(1);
      await expect(page.getByRole('navigation', { name: 'Nesta página' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Ir para seção' })).toHaveCount(0);
      await expect(page.getByRole('complementary', { name: 'Notas para a revisão do advogado' })).toHaveCount(0);
      encostadoNoMenu(await page.getByTestId('bloco-dos-termos').evaluate(margens), largura);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('link direto do aviso de privacidade abre o aviso, com a aba marcada', async ({ page }) => {
  await abrirTermosDaEquipe(page, 1920, 'CLARO', {}, '/treinador/configuracoes/termos?aba=aviso-de-privacidade');
  await expect(page.getByRole('tab', { name: 'Aviso de privacidade' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { level: 3, name: '1. Quem cuida dos seus dados' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Nesta página' }).getByRole('button')).toHaveCount(10);
  // Valor desconhecido no link cai no termo de uso.
  await page.goto('/treinador/configuracoes/termos?aba=outra-coisa');
  await expect(page.getByRole('tab', { name: 'Termo de uso' })).toHaveAttribute('aria-selected', 'true');
});

test('rota inteira em 1280 (menu aberto): índice ao lado do texto, sem notas à direita (elas ficam acima das abas)', async ({ page }) => {
  const { errosDaPagina } = await abrirTermosDaEquipe(page, 1280, 'CLARO', {}, '/treinador/termos');
  const indice = page.getByRole('navigation', { name: 'Nesta página' });
  await expect(indice).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Notas para a revisão do advogado' })).toHaveCount(0);
  const notas = (await caixaParada(page.getByText('Notas para a revisão do advogado')))!;
  expect(notas.y + notas.height).toBeLessThan((await caixaParada(page.getByRole('tablist')))!.y);
  const [i, t] = [(await caixaParada(indice))!, (await caixaParada(page.getByTestId('leitura-dos-termos')))!];
  expect(Math.abs(t.x - (i.x + i.width + VAO))).toBeLessThanOrEqual(2);
  expect(t.width).toBeLessThanOrEqual(721);
  // As notas no topo ocupam a largura do bloco: começam com o índice e terminam com o texto.
  const caixa = (await caixaParada(page.getByTestId('notas-no-topo')))!;
  expect(Math.abs(caixa.x - i.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(caixa.x + caixa.width - (t.x + t.width))).toBeLessThanOrEqual(2);
  const bloco = await page.getByTestId('bloco-dos-termos').evaluate(margens);
  expect(Math.abs(bloco.esquerda - bloco.direita)).toBeLessThanOrEqual(2);
  expect(errosDaPagina).toEqual([]);
});

test('"Baixar PDF" monta o PDF dos dois documentos e abre a impressão, sem as notas do advogado', async ({ page }) => {
  const impressoes = await simularImpressao(page);
  const { errosDaPagina } = await abrirTermosDaEquipe(page, 1920, 'ESCURO');
  await page.getByRole('button', { name: 'Baixar PDF' }).click();
  await expect.poll(impressoes).toBe(1);
  const pdf = page.locator('#treinos-impressao');
  await expect(pdf).toContainText('1. O que é este aplicativo');
  await expect(pdf).toContainText('1. Quem cuida dos seus dados');
  await expect(pdf).toContainText('(45) 99999-8888');
  const textoDoPdf = await pdf.evaluate((el) => el.textContent ?? '');
  expect(textoDoPdf).not.toContain('base legal');
  expect(textoDoPdf).not.toContain('Notas para a revisão do advogado');
  expect(textoDoPdf).not.toContain('Rascunho em revisão');
  expect(errosDaPagina).toEqual([]);
});

test('1920px numa janela baixa (600): o índice do aviso de privacidade cabe na janela e rola por dentro', async ({ page }) => {
  await abrirTermosDaEquipe(page, 1920, 'CLARO');
  await page.setViewportSize({ width: 1920, height: 600 });
  await page.getByRole('tab', { name: 'Aviso de privacidade' }).click();
  const indice = page.getByRole('navigation', { name: 'Nesta página' });
  await expect(indice.getByRole('button')).toHaveCount(10);
  await cabeNaJanela(indice);
  const ultimo = indice.getByRole('button').last();
  await ultimo.scrollIntoViewIfNeeded();
  await ultimo.click();
  await expect(ultimo).toHaveAttribute('aria-current', 'location');
  // Só com a página já no fim: é lá que o índice alto demais é empurrado para cima; medido antes, passava sem ter rolado.
  await expect.poll(() => faltaRolar(page)).toBeLessThanOrEqual(1);
  await cabeNaJanela(indice);
});

// Releitura do aluno (Conta › Termos): o mesmo desenho, sem selo de rascunho e sem notas em nenhuma largura.
for (const largura of [390, 1920, 3440] as const) {
  test(`releitura do aluno (${largura}px): coluna de leitura, índice e nada da equipe`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1000 });
    await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'CLARO' })), ALUNO.id);
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      ...(await sessao(page, ALUNO)),
      // A API nunca manda notas ao aluno (`notasInternas` vazio); aqui manda as da equipe e o rascunho, para provar que a
      // tela do aluno não as mostra nem assim (a guarda do cliente, além da do servidor).
      'GET /termos': { corpo: { ...TERMOS, aceito: true } },
    });
    await page.goto('/aluno/termos');
    await expect(page.getByRole('heading', { level: 1, name: 'Termos e privacidade' })).toBeVisible();
    await expect(page.getByText(VERSAO)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Baixar PDF' })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Notas para a revisão do advogado' })).toHaveCount(0);
    await expect(page.getByText(/Rascunho em revisão|Notas para a revisão do advogado|base legal/)).toHaveCount(0);
    expect((await caixaParada(page.getByTestId('leitura-dos-termos')))!.width).toBeLessThanOrEqual(721);
    if (largura >= 1920) {
      // Sem notas, índice + texto centralizados.
      await expect(page.getByRole('navigation', { name: 'Nesta página' })).toBeVisible();
      const bloco = await page.getByTestId('bloco-dos-termos').evaluate(margens);
      expect(Math.abs(bloco.esquerda - bloco.direita)).toBeLessThanOrEqual(2);
    } else {
      await expect(page.getByRole('button', { name: 'Ir para seção' })).toBeVisible();
    }
    await page.getByRole('tab', { name: 'Aviso de privacidade' }).click();
    await expect(page).toHaveURL(/\/aluno\/termos\?aba=aviso-de-privacidade/);
    await expect(page.getByRole('heading', { level: 3, name: '1. Quem cuida dos seus dados' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280] as const) {
  test(`aceite do aluno (${largura}px): mesma coluna de leitura, contato preenchido, sem rascunho nem nota, e aceita a versão lida`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrirAceiteDoAluno(page, largura, 'CLARO');
    await expect(page.getByRole('heading', { level: 1, name: 'Termo de uso e privacidade' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Termo de uso' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Aviso de privacidade' })).toBeVisible();
    // O contato aparece nos dois documentos (seção 8 do termo e o contato de privacidade do aviso).
    await expect(page.getByText('(45) 99999-8888')).toHaveCount(2);
    await expect(page.getByText('contato@exemplo.test')).toHaveCount(2);
    await expect(page.getByText(/Rascunho|RASCUNHO|PREENCHER|REVISAR/)).toHaveCount(0);
    await expect(page.getByText('Notas para a revisão do advogado')).toHaveCount(0);
    await expect(page.getByText(/base legal da transferência/)).toHaveCount(0);
    expect(COLCHETE_DE_MODELO.test(await page.locator('body').innerText())).toBe(false);
    const corpo = await page.getByText(/^O aplicativo permite que o seu treinador/).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(corpo).toBe(16);
    await page.getByRole('button', { name: 'Li e aceito' }).click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/termos/aceite').map((p) => p.corpo)).toEqual([{ versao: TERMOS.versao }]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('página pública do aviso: mesma coluna de leitura (até 720), sem notas nem selo', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  const { errosDaPagina } = await simularApi(page, { 'GET /publico/termos': { corpo: { versao: TERMOS.versao, rascunho: TERMOS.rascunho, documentos: TERMOS.documentos } } });
  await page.goto('/privacidade');
  await expect(page.getByRole('heading', { level: 3, name: '1. Quem cuida dos seus dados' })).toBeVisible();
  const titulo = page.getByRole('heading', { level: 2, name: 'Aviso de privacidade' });
  const largura = await titulo.evaluate((h) => h.parentElement!.getBoundingClientRect().width);
  expect(largura).toBeGreaterThan(700);
  expect(largura).toBeLessThanOrEqual(721);
  await expect(page.getByText(/Rascunho em revisão|Notas para a revisão do advogado|base legal/)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

// Capturas (só com `E2E_CAPTURAS`, fora do git): a página da equipe nas larguras do pedido e nos três temas, e o estreito aberto.
const CAPTURAS = process.env.E2E_CAPTURAS;
for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
    test(`captura dos termos ${largura}px, ${tema.toLowerCase()}`, async ({ page }) => {
      test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
      await abrirTermosDaEquipe(page, largura, tema);
      await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeVisible();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${CAPTURAS}/termos-${largura}-${tema.toLowerCase()}.png` });
      if (largura <= 1366) {
        await page.getByRole('button', { name: 'Ir para seção' }).click();
        await page.screenshot({ path: `${CAPTURAS}/termos-${largura}-${tema.toLowerCase()}-ir-para.png` });
      }
    });
  }
}

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`captura da rota inteira em 1280 (índice ao lado, notas no topo) e do aluno em 1920, ${tema.toLowerCase()}`, async ({ page }) => {
    test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
    await abrirTermosDaEquipe(page, 1280, tema, {}, '/treinador/termos');
    await expect(page.getByRole('navigation', { name: 'Nesta página' })).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAPTURAS}/rota-inteira-1280-${tema.toLowerCase()}.png` });
  });
  test(`captura da releitura do aluno em 1920, ${tema.toLowerCase()}`, async ({ page }) => {
    test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
    await page.setViewportSize({ width: 1920, height: 1000 });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
    await simularApi(page, { ...(await sessaoDeAluno(page)), ...(await sessao(page, ALUNO)), 'GET /termos': { corpo: { ...TERMOS_DO_ALUNO, aceito: true, aceitoEm: TERMOS.aceitoEm } } });
    await page.goto('/aluno/termos');
    await expect(page.getByRole('navigation', { name: 'Nesta página' })).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${CAPTURAS}/aluno-1920-${tema.toLowerCase()}.png` });
  });
}

test('captura do aceite (390) e da página pública do aviso (1280)', async ({ page }) => {
  test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
  await abrirAceiteDoAluno(page, 390, 'CLARO');
  await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/aceite-390-claro.png` });
  await page.setViewportSize({ width: 1280, height: 900 });
  await simularApi(page, { 'GET /publico/termos': { corpo: { versao: TERMOS.versao, rascunho: TERMOS.rascunho, documentos: TERMOS.documentos } } });
  await page.goto('/privacidade');
  await expect(page.getByRole('heading', { level: 3, name: '1. Quem cuida dos seus dados' })).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/privacidade-1280-claro.png` });
});

test('captura do erro da API (1920, escuro)', async ({ page }) => {
  test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
  await abrirTermosDaEquipe(page, 1920, 'ESCURO', { 'GET /termos': (_p, route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Erro interno.').corpo) }) });
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/erro-1920-escuro.png` });
});
