import { expect, test } from '@playwright/test';

import type { ConteudoTreino } from '../src/api/tipos';
import { abrirExercicio, abrirModelo } from './editor-cardio-e-mover.dados';

/**
 * Editor de treino, 01/12 (reunião de 28/11): R1128-C13, o cardio sem cadência, isometria nem alternativas de troca (a
 * musculação continua com elas); R1128-C11, sem as setas ← → da sessão (que pareciam "voltar"): mover a sessão fica no ⋯
 * dela e o exercício ganha "Mover para outra sessão…" no ⋯ dele. Em 1366 (lista + inspetor) e 390 (empilhado). Só dados
 * fictícios; a API é simulada.
 */
for (const largura of [1366, 390]) {
  test(`cardio sem os campos da musculação (${largura}px)`, async ({ page }) => {
    const api = await abrirModelo(page, largura);
    await abrirExercicio(page, largura, 2, 2, 'Bike fictícia');
    await expect(page.getByText('Prescrição do cardio', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^Nome de exibição e instruções/ }).click();
    for (const campo of ['Nome de exibição', 'Vídeo (link do YouTube, opcional)', 'Observação para o aluno']) {
      await expect(page.getByRole('textbox', { name: campo })).toBeVisible();
    }
    await expect(page.getByRole('textbox', { name: /^Cadência/ })).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: /^Isometria/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Sobre cadência e isometria/ })).toHaveCount(0);
    await expect(page.getByText(/^Alternativas de troca/)).toHaveCount(0);
    // A cadência que ficou gravada não aparece no resumo da seção.
    await expect(page.getByText(/cadência 3-1-1-0/)).toHaveCount(0);

    // A musculação continua igual.
    await abrirExercicio(page, largura, 1, 2, 'Remada fictícia');
    await page.getByRole('button', { name: /^Nome de exibição e instruções/ }).click();
    await expect(page.getByRole('textbox', { name: /^Cadência/ })).toBeVisible();
    await expect(page.getByText(/^Alternativas de troca/).first()).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`mover o exercício para outra sessão pelo ⋯ e sem as setas da sessão (${largura}px)`, async ({ page }) => {
    const api = await abrirModelo(page, largura);
    // As setas ← → saíram do cabeçalho; a ordem das sessões mudou para o ⋯ da sessão.
    await expect(page.getByRole('button', { name: 'Mover sessão para antes', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Mover sessão para depois', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Mais ações da sessão Segunda - Costas', exact: true }).click();
    const menuDaSessao = page.getByRole('dialog', { name: 'Segunda - Costas' });
    await expect(menuDaSessao.getByRole('button', { name: /^Mover sessão para depois/ })).toBeVisible();
    await expect(menuDaSessao.getByRole('button', { name: /^Mover sessão para antes/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(menuDaSessao).toHaveCount(0);

    if (largura >= 1280) await abrirExercicio(page, largura, 1, 2, 'Remada fictícia');
    await page.getByRole('button', { name: 'Mais ações de Remada fictícia', exact: true }).click();
    await page.getByRole('button', { name: /^Mover para outra sessão…/ }).click();
    const destinos = page.getByRole('dialog', { name: 'Mover Remada fictícia para…' });
    await expect(destinos.getByRole('button', { name: /^Seg · Costas, Sessão atual/ })).toBeDisabled();
    await destinos.getByRole('button', { name: /^Qua · Peito, 1 exercício/ }).click();
    await expect(destinos).toHaveCount(0);
    await expect(page.getByRole('alert').filter({ hasText: '“Remada fictícia” movido para Qua · Peito.' })).toBeVisible();

    // Fica só a bike na segunda; a remada está no fim da quarta.
    await expect(page.getByRole('tab', { name: /^Seg · Costas, 1 exercício/ })).toBeVisible();
    await page.getByRole('tab', { name: /^Qua · Peito, 2 exercícios/ }).click();
    if (largura >= 1280) await expect(page.getByRole('button', { name: /^Exercício 2 de 2: Remada fictícia/ })).toBeVisible();
    else await expect(page.getByRole('button', { name: 'Editar Remada fictícia', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).first().click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBeGreaterThan(0);
    const salvo = (api.pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo as { conteudo: ConteudoTreino }).conteudo;
    expect(salvo.sessoes.map((s) => s.exercicios.map((e) => e.uid))).toEqual([['bike'], ['supino', 'remada']]);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}
