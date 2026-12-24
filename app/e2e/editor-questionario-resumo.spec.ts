import { expect, test, type Page } from '@playwright/test';

import type { QuestionarioDetalhe } from '../src/api/tipos';
import { json } from './api-falsa';
import { abrirEditor, ANAMNESE, ANAMNESE_ID } from './editor-questionario.dados';
import { caixaParada } from './layoutEstavel';

/**
 * Resumo no fim do índice "Nesta página" do editor de questionário (pedido do Gustavo, 14/12; plano
 * `docs/planos/resumo-do-questionario.md`): Seções, Perguntas e Obrigatórias em cartões pequenos (os mesmos números da frase
 * de antes), a barra fina "N de M obrigatórias" e o selo da publicação, o mesmo no cabeçalho do editor. Só dados fictícios.
 */
const indice = (page: Page) => page.getByRole('navigation', { name: 'Seções do questionário' });
const barra = (page: Page) => page.locator('#barra-do-editor');

function detalhe(publicacao: Pick<QuestionarioDetalhe, 'versaoPublicada' | 'publicadoEm' | 'alteradoDesdePublicacao' | 'versoes'>): QuestionarioDetalhe {
  return {
    id: ANAMNESE_ID, nome: 'Anamnese completa', descricao: null, finalidade: 'ANAMNESE', padrao: true, arquivado: false,
    rascunhoAlteradoEm: '2026-11-10T12:00:00Z', uso: { alunos: 0, pastas: 0, envios: 0 }, versao: 1, rascunho: ANAMNESE, ...publicacao,
  };
}

const ESTADOS = [
  {
    nome: 'publicado sem mudanças', selo: 'Publicado · v1', detalhe: /^sem alterações$/,
    q: detalhe({ versaoPublicada: 1, publicadoEm: '2026-11-10T12:00:00Z', alteradoDesdePublicacao: false, versoes: [{ numero: 1, publicadoEm: '2026-11-10T12:00:00Z' }] }),
  },
  {
    nome: 'com mudanças', selo: 'Alterações não publicadas', detalhe: /^v1 publicada em 10\/11(\/2026)?$/,
    q: detalhe({ versaoPublicada: 1, publicadoEm: '2026-11-10T12:00:00Z', alteradoDesdePublicacao: true, versoes: [{ numero: 1, publicadoEm: '2026-11-10T12:00:00Z' }] }),
  },
  { nome: 'nunca publicado', selo: 'Rascunho', detalhe: null, q: detalhe({ versaoPublicada: 0, publicadoEm: null, alteradoDesdePublicacao: false, versoes: [] }) },
] as const;

for (const e of ESTADOS) {
  test(`1920 px, ${e.nome}: o selo "${e.selo}" igual no índice e no cabeçalho`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'anamnese', largura: 1920, extra: { [`GET /questionarios/${ANAMNESE_ID}`]: (_p, route) => json(route, e.q) } });
    const situacao = indice(page).getByTestId('situacao-do-questionario');
    await expect(situacao.getByText(e.selo, { exact: true })).toBeVisible();
    await expect(barra(page).getByText(e.selo, { exact: true })).toBeVisible();
    // O detalhe fica só no índice, em tom suave; nunca publicado não tem detalhe.
    if (e.detalhe) await expect(situacao.getByText(e.detalhe)).toBeVisible();
    else await expect(situacao).toHaveText(e.selo);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const tema of ['ESCURO', 'CLARO'] as const) {
  test(`1920 px, ${tema}: os números nos cartões são os da frase de antes, e a barra mostra a proporção de obrigatórias`, async ({ page }) => {
    await abrirEditor(page, { qual: 'anamnese', largura: 1920, tema });
    // A frase de antes com a ANAMNESE fictícia era "57 perguntas · 6 seções · 21 obrigatórias" (seções de 10, 12, 10, 9, 10 e
    // 6 perguntas; obrigatória a cada 3); as mesmas contagens, conferidas aqui pelo próprio fixture.
    expect(ANAMNESE.secoes.length).toBe(6);
    expect(ANAMNESE.secoes.flatMap((x) => x.perguntas).length).toBe(57);
    expect(ANAMNESE.secoes.flatMap((x) => x.perguntas).filter((x) => x.obrigatoria).length).toBe(21);
    const resumo = indice(page).getByTestId('resumo-do-questionario');
    const cartoes = ['Seções: 6', 'Perguntas: 57', 'Obrigatórias: 21'].map((n) => resumo.getByLabel(n, { exact: true }));
    for (const c of cartoes) await expect(c).toBeVisible();
    const proporcao = indice(page).getByRole('progressbar', { name: 'Perguntas obrigatórias' });
    await expect(proporcao).toHaveAttribute('aria-valuenow', '21');
    await expect(proporcao).toHaveAttribute('aria-valuemax', '57');
    await expect(proporcao).toHaveAttribute('aria-valuetext', '21 de 57 obrigatórias');
    await expect(indice(page).getByText('21 de 57 obrigatórias', { exact: true })).toBeVisible();
    // O preenchido tem 21/57 da largura do trilho.
    const { trilho, cheio } = await proporcao.evaluate((el) => ({ trilho: el.getBoundingClientRect().width, cheio: (el.firstElementChild as HTMLElement).getBoundingClientRect().width }));
    expect(Math.abs(cheio / trilho - 21 / 57)).toBeLessThan(0.02);
    // Sem buraco: três numa linha, ou dois em cima e o terceiro na linha toda.
    const caixas = await Promise.all(cartoes.map(async (c) => (await caixaParada(c))!));
    const linha = (await caixaParada(resumo))!;
    if (Math.abs(caixas[2].y - caixas[0].y) > 1) {
      expect(Math.abs(caixas[1].y - caixas[0].y)).toBeLessThanOrEqual(1);
      expect(Math.abs(caixas[2].width - linha.width)).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(caixas[0].x - linha.x)).toBeLessThanOrEqual(1);
  });
}

test('1920 px: editar sem salvar põe o índice em "Alterações não publicadas" e o cabeçalho em "Alterações não salvas"', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1920 });
  await page.getByLabel('Nome do questionário').fill('Anamnese completa 2');
  await expect(indice(page).getByTestId('situacao-do-questionario').getByText('Alterações não publicadas', { exact: true })).toBeVisible();
  await expect(barra(page).getByText('Alterações não salvas', { exact: true })).toBeVisible();
});
