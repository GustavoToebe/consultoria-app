import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { ConteudoTreino } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * Prancha da F3 de 01/12 (`docs/planos/descanso-01-12.md`): o treino sem descanso nenhum (como vem da importação), com a
 * lista em que só o cluster (Crucifixo) acusa "Falta o descanso", o aviso do plano sem dia de descanso no Resultado da
 * validação, e a série aberta com o descanso preenchido e limpo ("Nenhum"), em 1920 e 390, escuro e claro. Só roda com `CAPTURAS_PASTA=<pasta>`:
 * grava `descanso-<parte>-<largura>-<tema>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const AVISO = 'Nenhuma sessão da semana é de Descanso ou Descanso ativo. É só um aviso: dá para publicar assim.';

function semDescanso(): ReturnType<typeof planoDetalhe> {
  const d = planoDetalhe(false);
  const rascunho: ConteudoTreino = {
    ...d.rascunho,
    sessoes: d.rascunho.sessoes.map((s) => ({ ...s, exercicios: s.exercicios.map((e) => ({ ...e, series: e.series.map((x) => ({ ...x, descansoSegundos: null })) })) })),
  };
  return { ...d, rascunho };
}

async function abrir(page: Page) {
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, semDescanso()),
    [`PUT /planos-treino/${PLANO_ID}/rascunho`]: (p, route) => json(route, { ...semDescanso(), rascunho: (p.corpo as { conteudo: ConteudoTreino }).conteudo }),
    [`POST /planos-treino/${PLANO_ID}/validar`]: { corpo: { erros: [], avisos: [{ caminho: 'sessoes', mensagem: AVISO }] } },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
}

/** Abre a WS do supino (no celular, o exercício antes). */
async function abrirSerie(page: Page) {
  const linha = page.getByRole('group', { name: 'Blocos do exercício' }).getByRole('button', { name: /^Série 2 · WS/ });
  if (!(await linha.isVisible())) await page.getByRole('button', { name: /^(Exercício 1 de 7: |Editar )Supino reto com barra/ }).first().click();
  await linha.click();
  await expect(page.getByRole('button', { name: /^Tipo da série: WS/ })).toBeVisible();
}

for (const largura of [1920, 390] as const) for (const tema of ['escuro', 'claro'] as const) {
  test(`captura descanso-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    const destino = (parte: string) => path.join(PASTA ?? '', `descanso-${parte}-${largura}-${tema}.png`);
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
    await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
    await abrir(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: destino('lista') });

    // Plano do aluno: abre com o "Validar" (10/12, como na dieta); o botão de estado do topo só vem depois.
    await page.getByRole('button', { name: 'Validar', exact: true }).click();
    const resultado = page.getByText('Resultado da validação', { exact: true });
    await resultado.scrollIntoViewIfNeeded();
    await expect(page.getByText(AVISO)).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: destino('aviso') });
    await page.getByRole('button', { name: 'Fechar', exact: true }).first().click();

    await abrirSerie(page);
    await page.getByRole('button', { name: 'Descanso: Nenhum. Escolher.', exact: true }).click();
    await page.getByRole('option', { name: '90 s', exact: true }).click();
    const preenchido = page.getByRole('button', { name: 'Descanso: 90 s. Escolher.', exact: true });
    await preenchido.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: destino('serie-preenchida') });

    await preenchido.click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: destino('lista-do-descanso') });
    await page.getByRole('option', { name: 'Nenhum', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Descanso: Nenhum. Escolher.', exact: true })).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: destino('serie-limpa') });
  });
}
