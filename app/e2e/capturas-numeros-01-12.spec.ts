import { mkdirSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import type { NumerosDaConsultoria } from '../src/api/tipos';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Capturas da tela Números (01/12): tela larga (1366, 1920 e 2560) nos temas claro e escuro, com a equipe, e o caso do
 * histórico que começou em novembro (alunos cadastrados em 11/2026, pastas com data anterior). Só roda com
 * `CAPTURAS_PASTA=<pasta fora do git>` e grava `<pasta>/numeros-<caso>-<largura>-<tema>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;

const CHEIO: NumerosDaConsultoria = {
  meses: ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((mes, i) => ({
    mes, parcial: i === 5, alunosAtivos: 30 + i, atualizacoesNoPrazo: 20 + i, atualizacoesAtrasadas: i,
  })),
  equipe: [
    { usuarioId: 'u1', nome: 'Ana Fictícia', alunosAtivos: 32, limiteDeAlunos: 30, atualizacoesAtrasadas: 2, atualizacoesParaRevisar: 5 },
    { usuarioId: 'u2', nome: 'Bia Exemplo', alunosAtivos: 4, limiteDeAlunos: null, atualizacoesAtrasadas: 0, atualizacoesParaRevisar: 1 },
  ],
  semResponsavel: { alunosAtivos: 3, atualizacoesAtrasadas: 0, atualizacoesParaRevisar: 1 },
};

/** O que a API manda quando os alunos entraram em novembro com pastas de antes (importação): o caso dos números estranhos. */
const HISTORICO_DE_NOVEMBRO: NumerosDaConsultoria = {
  meses: [
    { mes: '2026-07', parcial: false, alunosAtivos: 0, atualizacoesNoPrazo: null, atualizacoesAtrasadas: null },
    { mes: '2026-08', parcial: false, alunosAtivos: 0, atualizacoesNoPrazo: null, atualizacoesAtrasadas: null },
    { mes: '2026-09', parcial: false, alunosAtivos: 0, atualizacoesNoPrazo: null, atualizacoesAtrasadas: null },
    { mes: '2026-10', parcial: false, alunosAtivos: 0, atualizacoesNoPrazo: 0, atualizacoesAtrasadas: 1 },
    { mes: '2026-11', parcial: false, alunosAtivos: 12, atualizacoesNoPrazo: 0, atualizacoesAtrasadas: 5 },
    { mes: '2026-12', parcial: true, alunosAtivos: 12, atualizacoesNoPrazo: null, atualizacoesAtrasadas: null },
  ],
  equipe: CHEIO.equipe,
  semResponsavel: CHEIO.semResponsavel,
};

async function abrir(page: Page, largura: number, tema: 'CLARO' | 'ESCURO', numeros: NumerosDaConsultoria) {
  await page.setViewportSize({ width: largura, height: largura >= 1920 ? 1080 : 768 });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify({ tema })]);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'EQUIPE_LER', 'ATUALIZACAO_LER'] })),
    'GET /numeros': { corpo: numeros },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  });
  await page.goto('/treinador/numeros');
  await expect(page.getByRole('heading', { name: 'Números', level: 1 })).toBeVisible();
  await expect(page.getByText('Mês a mês', { exact: true })).toBeVisible();
}

test.describe('capturas de Números (01/12)', () => {
  test.skip(!PASTA, 'Só com CAPTURAS_PASTA');
  for (const [caso, numeros] of [['cheio', CHEIO], ['historico-novembro', HISTORICO_DE_NOVEMBRO]] as const) {
    for (const largura of [1366, 1920, 2560]) {
      for (const tema of ['CLARO', 'ESCURO'] as const) {
        test(`${caso} ${largura} ${tema}`, async ({ page }) => {
          await abrir(page, largura, tema, numeros);
          // Onde o conteúdo termina (borda direita da tabela mensal e da equipe) contra a largura da janela.
          const direita = async (rotulo: string) => { const c = await caixaParada(page.getByLabel(rotulo)); return c ? Math.round(c.x + c.width) : null; };
          console.log(`${caso} ${largura} ${tema}: meses até ${await direita('Alunos ativos e atualizações de cada mês')}, equipe até ${await direita('Alunos e atualizações de cada membro da equipe')}`);
          mkdirSync(PASTA!, { recursive: true });
          await page.screenshot({ path: `${PASTA}/numeros-${caso}-${largura}-${tema.toLowerCase()}.png`, fullPage: true });
        });
      }
    }
  }
});
