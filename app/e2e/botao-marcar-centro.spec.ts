import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, RegistroEnvio, RegistroMobilidadeEnvio, VersaoDetalhe } from '../src/api/tipos';
import { fixarHoje, sessaoComTecnicas, sessaoDeAluno, sessaoDeAlunoComTreino } from './aluno';
import { json, simularApi } from './api-falsa';

/**
 * O ✓ do `BotaoMarcar` fica no centro da caixa depois de marcar e desmarcar em sequência, na mobilidade e na série com
 * etapas. O desvio é medido em todos os quadros desde o primeiro toque, não só em repouso. Dados fictícios.
 */
const UIDS = Array.from({ length: 8 }, (_, i) => `item${i + 1}`);
const MOBILIDADE: VersaoDetalhe<ConteudoMobilidadeApi> = {
  id: 'm0000000-0000-4000-8000-000000000001',
  planoId: 'm0000000-0000-4000-8000-000000000002',
  numero: 1,
  titulo: 'Mobilidade de outubro',
  inicio: '2026-10-05',
  fim: '2026-11-01',
  publicadoEm: '2026-10-05T12:00:00Z',
  conteudo: {
    orientacoes: null,
    secoes: [0, 4].map((de) => ({
      uid: `sec${de}`,
      titulo: `Bloco ${de / 4 + 1}`,
      // O quinto item fica sem marcar: bloco completo se recolhe e tiraria as caixas da tela no meio da sequência.
      itens: [...UIDS.slice(de, de + 4), `sobra${de}`].map((uid) => ({ uid, nome: `Exercício ${uid}`, prescricao: '10 repetições', videoUrl: null })),
    })),
  },
};

/** Acompanha, quadro a quadro, a distância entre o centro de cada ✓ e o da caixa dele. */
async function vigiarOsVistos(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { pior: number; quadros: number };
    w.pior = 0;
    w.quadros = 0;
    const medir = () => {
      for (const svg of document.querySelectorAll('[role="checkbox"] svg')) {
        const v = svg.getBoundingClientRect();
        const c = svg.closest('[role="checkbox"]')!.getBoundingClientRect();
        w.pior = Math.max(w.pior, Math.abs(v.x + v.width / 2 - (c.x + c.width / 2)), Math.abs(v.y + v.height / 2 - (c.y + c.height / 2)));
        w.quadros += 1;
      }
      requestAnimationFrame(medir);
    };
    requestAnimationFrame(medir);
  });
}

async function conferirOsVistos(page: Page) {
  // Passa da animação mais longa antes de ler o pior desvio.
  await page.waitForTimeout(600);
  const { pior, quadros } = await page.evaluate(() => {
    const w = window as unknown as { pior: number; quadros: number };
    return { pior: w.pior, quadros: w.quadros };
  });
  expect(quadros).toBeGreaterThan(0);
  expect(pior).toBeLessThanOrEqual(1);
}

test('✓ no centro da caixa: marcar e desmarcar vários itens da mobilidade em sequência', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await fixarHoje(page);
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/mobilidade': { corpo: { mobilidade: MOBILIDADE } },
    'GET /aluno/mobilidade/registros': { corpo: [] },
    'POST /aluno/mobilidade/registros': async (pedido, route) => {
      const lote = (pedido.corpo as { registros: RegistroMobilidadeEnvio[] }).registros;
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  await page.goto('/aluno/mobilidade');
  const caixas = UIDS.map((uid) => page.getByTestId(`mobilidade-item-${uid}`).getByRole('checkbox'));
  await expect(caixas[0]!).toBeVisible();
  await vigiarOsVistos(page);

  for (const caixa of caixas) await caixa.click();
  // O mesmo item desmarcado e marcado de novo, sem esperar a animação.
  for (const caixa of caixas) { await caixa.click(); await caixa.click(); }
  for (const caixa of caixas) await expect(caixa).toBeChecked();
  await expect(page.locator('[role="checkbox"] svg')).toHaveCount(8);
  await conferirOsVistos(page);

  for (const caixa of [caixas[1]!, caixas[4]!, caixas[7]!]) await caixa.click();
  await expect(page.locator('[role="checkbox"] svg')).toHaveCount(5);
  await conferirOsVistos(page);
  expect(errosDaPagina).toEqual([]);
});

test('✓ no centro da caixa: etapas da série com técnica, marcando e desmarcando em sequência', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await fixarHoje(page);
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessaoComTecnicas())),
    'GET /aluno/execucoes': { corpo: [] },
    'POST /aluno/execucoes/lote': (pedido, route) => {
      const lote = (pedido.corpo as { registros: RegistroEnvio[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  await page.goto('/aluno/sessao/tecnicas/exemplo?data=2026-10-19');
  // A série com etapas vem recolhida (a primeira aberta é a simples).
  await page.getByRole('button', { name: /^Série 2, .*abrir para registrar$/ }).click();
  const primeira = page.getByRole('checkbox', { name: /^Etapa inicial feita, série 2/ });
  await expect(primeira).toBeVisible();
  await vigiarOsVistos(page);

  await primeira.click();
  await expect(primeira).toBeChecked();
  await primeira.click();
  await expect(primeira).not.toBeChecked();
  await primeira.click();
  await expect(primeira).toBeChecked();
  await conferirOsVistos(page);
  expect(errosDaPagina).toEqual([]);
});
