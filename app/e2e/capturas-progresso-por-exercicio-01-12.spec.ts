import { mkdirSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import type { DiaDeTreino, ProgressoPonto } from '../src/api/tipos';
import { ALUNO, json, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';

/**
 * Capturas do cartão "Progresso por exercício" no Histórico do aluno (lote aluno-telas-01-12, item 11): fechado, aberto
 * com um exercício, com vários e com nenhum, em 360 e 390 px, claro e escuro. Só roda com `CAPTURAS_PASTA` apontando uma
 * pasta fora do git (antes/depois). O botão do filtro é achado pelo rótulo antigo ou pelo novo. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;

const serie = (id: string, carga: number) => ({ id, serieUid: 's', tipo: 'WS', trabalho: true, carga, unidade: 'kg' as const, repeticoes: 8, concluida: true, observacao: null });
const NOMES: [string, string, string][] = [
  ['e1', 'Supino reto fictício', 'Peito'],
  ['e2', 'Remada baixa fictícia', 'Costas'],
  ['e3', 'Agachamento livre fictício com pausa embaixo', 'Pernas'],
];
const DIAS: DiaDeTreino[] = ['2026-10-05', '2026-10-12', '2026-10-19'].map((data, i) => ({
  data,
  sessoes: [{ sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: 't0000000-0000-4000-8000-000000000002',
    exercicios: NOMES.map(([id, nome, grupo]) => ({ exercicioUid: id, exercicioId: id, nome, grupoMuscular: grupo, series: [serie(`${id}-${i}`, 40 + i * 2)] })) }],
}));
const PROGRESSO: ProgressoPonto[] = ['2026-10-05', '2026-10-12', '2026-10-19'].map((data, i) => ({ data, maiorCargaTrabalho: 40 + i * 2, repeticoes: 8 }));

async function abrir(page: Page, largura: number, tema: 'CLARO' | 'ESCURO') {
  await page.setViewportSize({ width: largura, height: 1400 });
  await page.clock.setFixedTime(new Date('2026-10-20T12:00:00-03:00'));
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/pastas': { corpo: [] },
    'GET /aluno/execucoes': (_p, route) => json(route, DIAS),
    'GET /aluno/progresso': { corpo: PROGRESSO },
    'GET /aluno/pesos': { corpo: [] },
  });
  await page.goto('/aluno/historico');
}

const filtroDeExercicios = (page: Page) => page.getByRole('button', { name: /^(Escolher exercícios \(\d+\)|Exercícios: )/ });

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`capturas do progresso por exercício (${largura}, ${tema})`, async ({ page }) => {
      test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');
      mkdirSync(PASTA!, { recursive: true });
      await abrir(page, largura, tema);
      const titulo = page.getByRole('button', { name: /^Progresso por exercício, / });
      await expect(titulo).toBeVisible();
      const cartao = page.getByTestId('cartao').filter({ has: titulo });
      const nome = (estado: string) => `${PASTA}/progresso-${estado}-${largura}-${tema === 'ESCURO' ? 'escuro' : 'claro'}.png`;
      await cartao.scrollIntoViewIfNeeded();
      await cartao.screenshot({ path: nome('fechado') });
      // A tela inteira com o cartão fechado: o cabeçalho do Progresso ao lado do cabeçalho do Peso (a referência).
      await page.screenshot({ path: nome('tela'), fullPage: true });

      await titulo.click();
      await expect(page.getByRole('button', { name: /^Progresso por exercício, expandido/ })).toBeVisible();
      await expect(page.getByText('Supino reto fictício').first()).toBeVisible();
      await cartao.screenshot({ path: nome('aberto-um') });

      await filtroDeExercicios(page).click();
      const folha = page.getByRole('dialog', { name: 'Escolher exercícios' });
      await folha.getByRole('checkbox', { name: 'Remada baixa fictícia' }).click();
      await folha.getByRole('checkbox', { name: 'Agachamento livre fictício com pausa embaixo' }).click();
      await folha.getByRole('button', { name: 'Concluir' }).click();
      await expect(folha).toHaveCount(0);
      await cartao.screenshot({ path: nome('aberto-varios') });

      await filtroDeExercicios(page).click();
      for (const [, n] of NOMES) await folha.getByRole('checkbox', { name: n }).click();
      await folha.getByRole('button', { name: 'Concluir' }).click();
      await expect(folha).toHaveCount(0);
      await cartao.screenshot({ path: nome('aberto-nenhum') });
    });
  }
}
