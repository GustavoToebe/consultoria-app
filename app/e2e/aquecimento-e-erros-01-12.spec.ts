import { expect, type Page, test } from '@playwright/test';
import path from 'node:path';

import type { ConteudoTreino } from '../src/api/tipos';
import { carga, exercicio, rir, serie, sessao as sessaoDoPlano } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { abrirExercicio, abrirModelo, type Tema } from './editor-cardio-e-mover.dados';
import { linhaDaSerie } from './linhaDaSerie';

/**
 * Editor de treino, 01/12 (reunião de 28/11, onda 2 de `docs/planos/editor-e-cardio-01-12.md`): R1128-C01, o aquecimento
 * sem técnica, descanso e RIR (fica tipo, séries, repetições, "% da WS · Carga fixa" e observação; a WS continua com tudo);
 * R1128-C16, o problema do exercício aparece no campo: nome apagado = campo em vermelho na hora e o selo diz qual é. As
 * capturas (1920 e 390, claro e escuro) só rodam com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios; a API é simulada.
 */
const PASTA = process.env.CAPTURAS_PASTA;
const AGACHAMENTO = 'Agachamento fictício';

function conteudo(): ConteudoTreino {
  return { objetivo: null, orientacoes: null, sessoes: [
    sessaoDoPlano('seg', [exercicio('agacha', { nome: AGACHAMENTO, modalidade: 'LIVRE', series: [
      serie('aq', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: carga('PERCENTUAL_WS', 40, null) }),
      serie('ws', { repsMin: 6, repsMax: 8, esforco: rir(1), descansoSegundos: 120 }),
    ] })], [], { nome: 'Segunda - Pernas', diaSemana: 1 }),
  ] };
}

async function abrir(page: Page, largura: number, tema: Tema = 'CLARO') {
  const api = await abrirModelo(page, largura, tema, conteudo());
  await abrirExercicio(page, largura, 1, 1, AGACHAMENTO);
  return api;
}

async function abrirBloco(page: Page, n: number) {
  const linha = linhaDaSerie(page, new RegExp(`^Série ${n}( ·|,)`));
  if ((await linha.getAttribute('aria-expanded')) !== 'true') await linha.click();
  const bloco = page.getByRole('region', { name: new RegExp(`^Editando série ${n}(,|$)`) });
  await expect(bloco).toBeVisible();
  return bloco;
}

async function apagarNome(page: Page) {
  await page.getByRole('button', { name: /^Nome de exibição e instruções/ }).click();
  const nome = page.getByRole('textbox', { name: 'Nome de exibição' });
  await nome.fill('');
  return nome;
}

for (const largura of [1366, 390]) {
  test(`aquecimento sem técnica, descanso e RIR; a WS com tudo (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura);
    const aquecimento = await abrirBloco(page, 1);
    await expect(aquecimento.getByRole('group', { name: 'Tipo', exact: true })).toBeVisible();
    await expect(aquecimento.getByRole('group', { name: 'Carga', exact: true })).toBeVisible();
    await expect(aquecimento.getByRole('group', { name: 'Tipo e técnica', exact: true })).toHaveCount(0);
    await expect(aquecimento.getByRole('group', { name: /^Carga e / })).toHaveCount(0);
    await expect(aquecimento.getByRole('button', { name: /^Técnica da série/ })).toHaveCount(0);
    await expect(aquecimento.getByRole('button', { name: /^Descanso/ })).toHaveCount(0);
    await expect(aquecimento.getByRole('button', { name: /RIR/ })).toHaveCount(0);
    await expect(aquecimento.getByRole('textbox', { name: 'Série 1 · Mínimo (%)', exact: true })).toHaveValue('40');

    const ws = await abrirBloco(page, 2);
    await expect(ws.getByRole('group', { name: 'Tipo e técnica', exact: true })).toBeVisible();
    await expect(ws.getByRole('group', { name: /^Carga e (RIR|esforço)$/ })).toBeVisible();
    await expect(ws.getByRole('button', { name: /^Descanso/ })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`nome apagado: campo em vermelho na hora e o selo diz o problema (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, largura);
    const nome = await apagarNome(page);
    // Sem tocar em "Validar": o erro do campo e o selo dizem a mesma coisa.
    await expect(page.getByText('Exercício sem nome.', { exact: true })).toBeVisible();
    await expect(page.getByText('Exercício sem nome', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('1 problema a corrigir', { exact: true })).toHaveCount(0);
    await nome.fill('Agachamento livre fictício');
    await expect(page.getByText('Exercício sem nome.', { exact: true })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test.describe('capturas', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  for (const largura of [1920, 390]) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`captura aquecimento-e-erros-01-12-${largura}-${tema.toLowerCase()}`, async ({ page }) => {
        test.skip(!PASTA, 'sem CAPTURAS_PASTA');
        const destino = (nome: string) => path.join(PASTA!, `aquecimento-e-erros-01-12-${nome}-${largura}-${tema.toLowerCase()}.png`);
        await abrir(page, largura, tema);
        const aquecimento = await abrirBloco(page, 1);
        await aquecimento.evaluate((n) => n.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: destino('aquecimento') });

        const nome = await apagarNome(page);
        await nome.evaluate((n) => n.scrollIntoView({ block: 'center' }));
        await expect(page.getByText('Exercício sem nome.', { exact: true })).toBeVisible();
        await page.screenshot({ path: destino('nome-em-vermelho') });
      });
    }
  }
});
