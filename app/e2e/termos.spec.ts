import { expect, test, type Locator } from '@playwright/test';

import { ALUNO, erroApi, sessao, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { abrirAceiteDoAluno, abrirTermosDaEquipe, COLCHETE_DE_MODELO, TERMOS, TERMOS_DO_ALUNO } from './termos-falsos';

/*
 * Termos e privacidade (28/11): a página da equipe (abas, texto em largura de leitura, "Nesta página" fixo no PC, versão com a
 * data do aceite, "Baixar PDF", o selo de rascunho e as notas para o advogado só para a equipe) e o aceite do aluno (contato da
 * consultoria preenchido, nenhum aviso de rascunho, nota interna ou colchete de modelo). Os textos são os `.md` reais da API
 * (`termos-falsos.ts`); o contato é fictício.
 * Tela larga (28/11, `dominio/colunasDosTermos`): a partir de 1920 (menu aberto, lista de Configurações à esquerda) são três
 * colunas, "Nesta página" | texto (até 760) | "Versão e aceite" com o PDF e as notas (360 a 420), paradas ao rolar e
 * colados à esquerda com o título (a sobra de uma área muito larga fica à direita: largura de leitura do texto corrido, exceção do guarda "sem faixa vazia"); em 1280 e no celular, só o texto, com a versão, o PDF e as notas no topo.
 */
const VAO = 24;

/** Caixa do elemento e as margens dele dentro do pai (a área do item, não a janela: a lista de Configurações fica à esquerda). */
const margens = (el: Element) => {
  const b = el.getBoundingClientRect();
  const p = el.parentElement!.getBoundingClientRect();
  return { esquerda: b.left - p.left, direita: p.right - b.right };
};

test.use({ contextOptions: { reducedMotion: 'reduce' } });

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

// Arranjo pela largura do item de Configurações (menu aberto, lista de 300 à esquerda): 390 é a rota inteira e 1280 tem ~700,
// só o texto; 1600 tem ~1030, índice | texto (versão, PDF e notas no topo); de 1920 a 3440, as três colunas.
const ARRANJO = { 390: 'texto', 1280: 'texto', 1600: 'indice', 1920: 'tres', 2560: 'tres', 3440: 'tres' } as const;
for (const largura of [390, 1280, 1600, 1920, 2560, 3440] as const) {
  const arranjo = ARRANJO[largura];
  const larga = arranjo === 'tres';
  test.describe(`termos da equipe (${largura}px)`, () => {
    test('abas, versão com o aceite, PDF, selo da equipe e o contato montado', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirTermosDaEquipe(page, largura, 'CLARO');
      await expect(page.getByRole('heading', { level: 1, name: 'Termos e privacidade' })).toBeVisible();
      const lateral = page.getByRole('complementary', { name: 'Versão e notas dos termos' });
      if (larga) {
        // A versão, o aceite, o PDF, o selo e a nota saem do topo para a coluna à direita (uma vez cada, sem repetir no título).
        await expect(lateral).toBeVisible();
        await expect(lateral.getByRole('heading', { level: 2, name: 'Versão e aceite' })).toBeVisible();
        await expect(lateral.getByText('Versão de 26/10/2026', { exact: true })).toBeVisible();
        await expect(lateral.getByText('Aceita por você em 28/11/2026', { exact: true })).toBeVisible();
        await expect(page.getByText('Versão de 26/10/2026 · aceita por você em 28/11/2026')).toHaveCount(0);
        await expect(lateral.getByText('Rascunho em revisão')).toBeVisible();
        await expect(lateral.getByText('Notas para a revisão do advogado')).toBeVisible();
      } else {
        await expect(lateral).toHaveCount(0);
        await expect(page.getByText('Versão de 26/10/2026 · aceita por você em 28/11/2026')).toBeVisible();
        // As notas ficam no topo, acima das abas.
        const notas = (await page.getByText('Notas para a revisão do advogado').boundingBox())!;
        const abas = (await page.getByRole('tablist').boundingBox())!;
        expect(notas.y).toBeLessThan(abas.y);
      }
      await expect(page.getByRole('button', { name: 'Baixar PDF' })).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Baixar PDF' })).toBeEnabled();
      await expect(page.getByText('Rascunho em revisão')).toBeVisible();
      // A nota interna do advogado aparece só para a equipe, junto do selo, fora do texto.
      await expect(page.getByText('Notas para a revisão do advogado')).toBeVisible();
      await expect(page.getByText('base legal da transferência internacional')).toBeVisible();

      await expect(page.getByRole('tab', { name: 'Termo de uso' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeVisible();
      await expect(page.getByText('(45) 99999-8888')).toBeVisible();
      await expect(page.getByText(/PREENCHER|REVISAR COM ADVOGADO|RASCUNHO \[|\{\{/)).toHaveCount(0);

      const indice = page.getByRole('navigation', { name: 'Nesta página' });
      if (arranjo === 'texto') {
        await expect(indice).toHaveCount(0);
      } else {
        await expect(indice).toBeVisible();
        // O cartão "Nesta página" das três telas (`ui/IndiceDeSecoes`): o número no quadradinho, o nome acessível com o número.
        await expect(indice.getByTestId('cartao')).toHaveCount(1);
        await expect(indice.getByRole('button')).toHaveCount(8);
        await expect(indice.getByRole('button', { name: '1. O que é este aplicativo' })).toContainText('O que é este aplicativo');
        await cabeNaJanela(indice);
        await expect(indice.getByRole('button', { name: '1. O que é este aplicativo' })).toHaveAttribute('aria-current', 'location');

        // O índice fica à esquerda do texto, com o vão de 24.
        const caixaDoIndice = (await indice.boundingBox())!;
        const leitura = (await page.getByTestId('leitura-dos-termos').boundingBox())!;
        expect(Math.abs(leitura.x - (caixaDoIndice.x + caixaDoIndice.width + VAO))).toBeLessThanOrEqual(2);
        if (larga) {
          // Índice | texto | coluna; o título começa na borda do bloco, que fica colado à esquerda; a sobra fica à direita.
          const bloco = page.getByTestId('bloco-dos-termos');
          const caixaDoBloco = (await bloco.boundingBox())!;
          const coluna = (await lateral.boundingBox())!;
          const titulo = (await page.getByRole('heading', { level: 1, name: 'Termos e privacidade' }).boundingBox())!;
          expect(leitura.width).toBeLessThanOrEqual(761);
          expect(leitura.width).toBeGreaterThanOrEqual(599);
          expect(coluna.width).toBeGreaterThanOrEqual(359);
          expect(coluna.width).toBeLessThanOrEqual(421);
          expect(Math.abs(caixaDoIndice.x - caixaDoBloco.x)).toBeLessThanOrEqual(2);
          expect(Math.abs(coluna.x - (leitura.x + leitura.width + VAO))).toBeLessThanOrEqual(2);
          expect(Math.abs(coluna.x + coluna.width - (caixaDoBloco.x + caixaDoBloco.width))).toBeLessThanOrEqual(2);
          // O título começa na borda do bloco (no máximo depois da seta de voltar, quando há).
          expect(titulo.x).toBeGreaterThanOrEqual(caixaDoBloco.x - 1);
          expect(titulo.x).toBeLessThan(caixaDoBloco.x + 80);
          const { esquerda, direita } = await bloco.evaluate(margens);
          expect(esquerda).toBeLessThanOrEqual(1);
          if (largura >= 2560) {
            // Com sobra, o texto para em 760, a coluna em 420 e o resto fica à direita.
            expect(leitura.width).toBeGreaterThanOrEqual(759);
            expect(coluna.width).toBeGreaterThanOrEqual(419);
            expect(direita).toBeGreaterThan(100);
          }
        }

        // Regra do índice (28/11, `dominio/termos.secaoAtiva`): no topo, o 1; ao rolar, a seção cujo título passou de 30% da
        // altura da janela; o toque marca na hora e vale até a próxima rolagem à mão; no fim da página, o último.
        const botao = (nome: string) => indice.getByRole('button', { name: nome });
        // Sem tocar no índice: rola só até o título 2 ficar um pouco acima da linha de 30% (a página não chega ao fim).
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
        await expect(indice).toBeInViewport();
        if (larga) await expect(lateral).toBeInViewport();
        // O toque marca na hora, sem esperar a rolagem que ele provoca.
        await botao('4. Uso adequado').click();
        expect(await botao('4. Uso adequado').getAttribute('aria-current')).toBe('location');
        await expect(page.getByRole('heading', { level: 3, name: '4. Uso adequado' })).toBeInViewport();
        await expect(botao('4. Uso adequado')).toHaveAttribute('aria-current', 'location');
        // A rolagem à mão (roda do mouse sobre o texto) até o fim da página solta o toque e marca o último.
        const texto = (await page.getByTestId('leitura-dos-termos').boundingBox())!;
        await page.mouse.move(texto.x + texto.width / 2, 500);
        await page.mouse.wheel(0, 20000);
        await expect(botao('8. Contato')).toHaveAttribute('aria-current', 'location');
        // Parados ao rolar: o índice (e a coluna, com o "Baixar PDF") continuam à vista no fim do texto.
        await expect(indice).toBeInViewport();
        await cabeNaJanela(indice);
        if (larga) {
          await expect(lateral).toBeInViewport();
          await expect(lateral.getByRole('button', { name: 'Baixar PDF' })).toBeInViewport();
        }
      }

      await page.getByRole('tab', { name: 'Aviso de privacidade' }).click();
      await expect(page.getByRole('heading', { level: 3, name: '1. Quem cuida dos seus dados' })).toBeVisible();
      await expect(page.getByRole('heading', { level: 3, name: '8. Contato' })).toHaveCount(0);
      if (arranjo !== 'texto') await expect(indice.getByRole('button')).toHaveCount(10);
      // O contato de privacidade (seção 1) é o da consultoria, nunca o colchete do encarregado.
      await expect(page.getByText('(45) 99999-8888')).toBeVisible();
      expect(COLCHETE_DE_MODELO.test(await page.locator('body').innerText())).toBe(false);

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(naoTratadas).toEqual([]);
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

    test('texto sem seções: nada de índice vazio e nenhum colchete', async ({ page }) => {
      const vazio = { ...TERMOS, documentos: TERMOS.documentos.map((d) => ({ ...d, texto: 'Texto fictício sem seções.' })) };
      const { errosDaPagina } = await abrirTermosDaEquipe(page, largura, 'CLARO', { 'GET /termos': { corpo: vazio } });
      await expect(page.getByText('Texto fictício sem seções.')).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Nesta página' })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });
  });

  // A releitura do aluno (Conta › Termos) tem 720 de tela: em qualquer janela fica só o texto, com a versão e o PDF no topo,
  // sem o índice, sem a coluna e sem nada da equipe.
  if (largura === 390 || largura === 1920 || largura === 3440) {
    test(`releitura do aluno (${largura}px): só o texto, como antes`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1000 });
      await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'CLARO' })), ALUNO.id);
      const { errosDaPagina } = await simularApi(page, {
        ...(await sessaoDeAluno(page)),
        ...(await sessao(page, ALUNO)),
        'GET /termos': { corpo: { ...TERMOS_DO_ALUNO, aceito: true, aceitoEm: TERMOS.aceitoEm } },
      });
      await page.goto('/aluno/termos');
      await expect(page.getByRole('heading', { level: 1, name: 'Termos e privacidade' })).toBeVisible();
      await expect(page.getByText('Versão de 26/10/2026 · aceita por você em 28/11/2026')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Baixar PDF' })).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Nesta página' })).toHaveCount(0);
      await expect(page.getByRole('complementary', { name: 'Versão e notas dos termos' })).toHaveCount(0);
      await expect(page.getByText(/Rascunho em revisão|Notas para a revisão do advogado/)).toHaveCount(0);
      expect((await page.getByTestId('bloco-dos-termos').boundingBox())!.width).toBeLessThanOrEqual(720);
      expect(errosDaPagina).toEqual([]);
    });
  }

  if (larga) continue;
  test.describe(`aceite do aluno (${largura}px)`, () => {
    test('mostra o contato preenchido, nenhum aviso de rascunho e aceita a versão lida', async ({ page }) => {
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
      await page.getByRole('button', { name: 'Li e aceito' }).click();
      await expect.poll(() => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/termos/aceite').map((p) => p.corpo)).toEqual([{ versao: TERMOS.versao }]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

// Capturas (só com `E2E_CAPTURAS`, fora do git): a página da equipe nas quatro larguras e nos dois temas; com índice, ele
// cabe na janela também numa janela baixa (o aviso de privacidade, com mais seções).
const CAPTURAS = process.env.E2E_CAPTURAS;
for (const largura of [1366, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`captura dos termos ${largura}px, ${tema.toLowerCase()}`, async ({ page }) => {
      test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
      await abrirTermosDaEquipe(page, largura, tema);
      await expect(page.getByRole('heading', { level: 3, name: '1. O que é este aplicativo' })).toBeVisible();
      const indice = page.getByRole('navigation', { name: 'Nesta página' });
      if (largura >= 1920) await cabeNaJanela(indice);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${CAPTURAS}/termos-${largura}-${tema.toLowerCase()}.png` });
    });
  }
}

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
  await cabeNaJanela(indice);
});
