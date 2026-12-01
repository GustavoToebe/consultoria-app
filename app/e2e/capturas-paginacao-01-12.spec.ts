import { expect, test, type Page } from '@playwright/test';

import { simularApi, TREINADOR } from './api-falsa';
import { abrirColecoes, rotasDaPaginacao } from './planejamento-paginacao.dados';

/**
 * Prancha da paginação do Planejamento (T-006 de 01/12, `docs/planos/editores-planejamento-01-12.md`): Treino › Semanas de
 * treino com 47 modelos (páginas 1, 2 e 3, coleções abertas), Atualização com 24 questionários (páginas 1 e 2) e Dias de
 * treino com 6 (sem paginação), em 1920 e 390, nos temas escuro e claro. Só roda com `CAPTURAS_PASTA=<pasta>` e grava
 * `paginacao-<tela>-<pagina>-<largura>-<escuro|claro>.png` da página inteira. `CAPTURAS_FASE=antes` (build sem a peça)
 * só tira a primeira página de cada lista, que então mostra a lista toda. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
const ANTES = process.env.CAPTURAS_FASE === 'antes';
test.use({ contextOptions: { reducedMotion: 'reduce' } });

interface Estado { tela: string; pagina: string; caminho: string; modelos: boolean; pronto: string }
const ESTADOS: Estado[] = [
  { tela: 'semanas', pagina: 'p1', caminho: '?aba=treino', modelos: true, pronto: 'Semana de força 01' },
  { tela: 'semanas', pagina: 'p2', caminho: '?aba=treino&pagina=2', modelos: true, pronto: 'Semana avulsa 01' },
  { tela: 'semanas', pagina: 'p3', caminho: '?aba=treino&pagina=3', modelos: true, pronto: 'Semana avulsa 15' },
  { tela: 'atualizacao', pagina: 'p1', caminho: '?aba=atualizacao', modelos: false, pronto: 'Check-in fictício 01' },
  { tela: 'atualizacao', pagina: 'p2', caminho: '?aba=atualizacao&pagina=2', modelos: false, pronto: 'Check-in fictício 24' },
  { tela: 'dias', pagina: 'unica', caminho: '?aba=treino&tipo=sessao_treino', modelos: true, pronto: 'Dia fictício 06' },
];
const LARGURAS = [1920, 390] as const;
const TEMAS = ['escuro', 'claro'] as const;

/** A janela cresce até não sobrar rolagem (teto de 9000 px), para a captura mostrar a lista e a paginação no fim. */
async function crescerJanela(page: Page, largura: number, alturaInicial: number) {
  for (let i = 0; i < 4; i++) {
    const altura = await page.evaluate(() => {
      const rolaveis = [document.documentElement, ...document.querySelectorAll('*')].filter((e) => e === document.documentElement || /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      return window.innerHeight + Math.max(0, ...rolaveis.map((e) => e.scrollHeight - e.clientHeight));
    });
    const nova = Math.min(Math.max(altura, alturaInicial), 9000);
    if (nova <= page.viewportSize()!.height + 1) break;
    await page.setViewportSize({ width: largura, height: nova });
    await page.waitForTimeout(300);
  }
}

for (const estado of ESTADOS) for (const largura of LARGURAS) for (const tema of TEMAS) {
  const nome = `paginacao-${estado.tela}-${estado.pagina}-${largura}-${tema}`;
  test(`captura ${nome}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    test.skip(ANTES && estado.pagina !== 'p1' && estado.pagina !== 'unica', 'no antes não há página 2');
    const alturaInicial = largura < 768 ? 844 : 1080;
    await page.setViewportSize({ width: largura, height: alturaInicial });
    await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
    await simularApi(page, await rotasDaPaginacao(page));
    await page.goto(`/treinador/planejamento${estado.caminho}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    if (estado.modelos) {
      await expect(page.getByRole('button', { name: /^(Força|Hipertrofia|Sem coleção), (aberto|recolhido)$/ }).first()).toBeVisible();
      await abrirColecoes(page);
    }
    await expect(page.getByText(estado.pronto, { exact: true })).toBeVisible();
    await page.waitForTimeout(400);
    await crescerJanela(page, largura, alturaInicial);
    await page.screenshot({ path: `${PASTA}/${nome}.png`, animations: 'disabled' });
  });
}
