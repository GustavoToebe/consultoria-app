import { expect, type Page } from '@playwright/test';

import { CONTEUDO_TREINO } from '../fatia-01-treino-dieta';
import { HOJE_DATA } from '../seed-base-aurora';
import { cargaDaSerie } from './aluno-treino-dados';

/** Hoje (30/11/2026) num horário de Brasília. */
export const as = (hms: string) => new Date(`${HOJE_DATA}T${hms}-03:00`);

/** O descanso some sozinho no tempo dele; fora dos quadros pulamos para a barra não cobrir o ✓ da série seguinte. */
async function pularDescanso(page: Page): Promise<void> {
  const pular = page.getByRole('button', { name: 'Pular descanso', exact: true });
  if (await pular.isVisible()) await pular.click();
}

/** Marca uma série comum (carga e reps digitadas por cima das sugestões). Já marcada: nada. */
export async function marcarSerie(page: Page, n: number, carga: number | null, reps: number): Promise<void> {
  const ok = page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
  await ok.waitFor();
  if (await ok.isChecked()) return;
  const campoCarga = page.getByRole('textbox', { name: new RegExp(`^Carga da série ${n}, em `) });
  if (carga !== null && (await campoCarga.count())) await campoCarga.fill(String(carga));
  await page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true }).fill(String(reps));
  await expect(ok).toBeEnabled();
  await ok.scrollIntoViewIfNeeded();
  await ok.click();
  await expect(ok).toBeChecked();
  await pularDescanso(page);
}

/** Rest-pause: etapa inicial e rest-pause feitos, depois "Concluir a série". */
async function marcarRestPause(page: Page, n: number, carga: number, reps: number): Promise<void> {
  const concluir = page.getByRole('button', { name: `Concluir a série ${n}`, exact: true });
  if (!(await concluir.count())) return;
  await page.getByRole('textbox', { name: `Peso, etapa inicial da série ${n}, em quilos`, exact: true }).fill(String(carga));
  await page.getByRole('textbox', { name: `Repetições feitas, etapa inicial da série ${n}`, exact: true }).fill(String(reps));
  await page.getByRole('checkbox', { name: `Etapa inicial feita, série ${n}`, exact: true }).click();
  await pularDescanso(page);
  await page.getByRole('textbox', { name: `Repetições feitas, rest-pause da série ${n}`, exact: true }).fill('3');
  await page.getByRole('checkbox', { name: `Rest-pause feito, série ${n}`, exact: true }).click();
  await concluir.scrollIntoViewIfNeeded();
  await concluir.click();
  await pularDescanso(page);
}

/**
 * Fora dos quadros: faz todas as séries da sessão que ainda faltam, exercício por exercício (cargas da semana anterior
 * mais 2 kg, reps no teto da faixa), avançando o relógio para a duração do treino ficar coerente.
 */
export async function fazerOResto(page: Page, sessaoUid: string, horarios: string[]): Promise<void> {
  const sessao = CONTEUDO_TREINO.sessoes.find((s) => s.uid === sessaoUid)!;
  for (const [i, e] of sessao.exercicios.entries()) {
    if (horarios[i]) await page.clock.setFixedTime(as(horarios[i]));
    await page.goto(`/aluno/sessao/${sessaoUid}/${e.uid}?data=${HOJE_DATA}`);
    await expect(page.getByRole('heading', { name: e.nome, level: 1 })).toBeVisible();
    for (const [j, s] of e.series.entries()) {
      const carga = cargaDaSerie(e.nome, s, -2);
      const reps = s.repsMax ?? s.repsMin ?? 10;
      if (s.tecnica?.tipo === 'REST_PAUSE') await marcarRestPause(page, j + 1, carga ?? 0, s.repsMin ?? 8);
      else await marcarSerie(page, j + 1, carga, reps);
    }
  }
}
