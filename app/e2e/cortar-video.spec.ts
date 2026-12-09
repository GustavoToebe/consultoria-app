import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

import type { SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * Cortar o vídeo do treino (Salvar treino › Adicionar foto ou vídeo).
 *
 * 1. Web: sem o módulo nativo `cortar-video`, o vídeo acima de 30 s continua recusado, sem folha de corte, e o de até 30 s entra.
 *    Os vídeos são de verdade (VP8 em WebM, o Chromium do teste não lê H.264), gerados por `E2E_VIDEO_70S` e `E2E_VIDEO_20S`
 *    (caminhos); sem eles o caso é pulado.
 * 2. Capturas da folha de corte (só com `CAPTURAS_PASTA` e `E2E_CORTE_NA_WEB=1`): a web não corta, então quem captura troca
 *    `cortarVideoDisponivel` por `true` na cópia de trabalho, só durante a captura (nunca no commit).
 */
const V70 = process.env.E2E_VIDEO_70S;
const V20 = process.env.E2E_VIDEO_20S;
const PASTA = process.env.CAPTURAS_PASTA;
const CORTE_NA_WEB = process.env.E2E_CORTE_NA_WEB === '1';
const ROTA = '/aluno/sessoes-concluidas';
const VOLTA = 'Vídeo muito grande. Escolha um de até 30 segundos.';

type Tema = 'CLARO' | 'ESCURO';

async function abrir(page: Page, tema: Tema) {
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 1)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    [`GET ${ROTA}`]: { corpo: { totalConcluidos: 4, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'POST /aluno/execucoes/lote': (p, route) => json(route, { resultados: (p.corpo as { registros: { id: string }[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
  });
  await page.goto('/aluno/sessao/sx?data=2026-10-19');
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
}

async function escolherVideo(page: Page, arquivo: string) {
  const seletor = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^Vídeo/ }).click();
  await (await seletor).setFiles({ name: 'video-ficticio.webm', mimeType: 'video/webm', buffer: readFileSync(arquivo) });
}

test.describe('web: sem módulo de corte, o vídeo acima de 30 s segue recusado', () => {
  test.skip(!V70 || !V20, 'Só com E2E_VIDEO_70S e E2E_VIDEO_20S');
  test.skip(CORTE_NA_WEB, 'Com o corte forçado na web este caso não vale');

  test('70 s: mensagem de sempre, sem folha; 20 s: entra', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, 'CLARO');
    await escolherVideo(page, V70!);
    await expect(page.getByText(VOLTA)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('dialog', { name: 'Cortar o vídeo' })).toHaveCount(0);
    await expect(page.getByLabel('0 de 4 fotos, 0 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible();
    await escolherVideo(page, V20!);
    await expect(page.getByLabel('0 de 4 fotos, 1 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(VOLTA)).toHaveCount(0);
  });
});

test.describe('capturas da folha de corte', () => {
  test.skip(!V70 || !PASTA || !CORTE_NA_WEB, 'Só com CAPTURAS_PASTA, E2E_CORTE_NA_WEB=1 e E2E_VIDEO_70S');

  for (const [largura, altura] of [[390, 844], [1280, 800]] as const) {
    for (const tema of ['ESCURO', 'CLARO'] as const) {
      test(`folha aberta, trecho ajustado e cortando (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, tema);
        await escolherVideo(page, V70!);
        const folha = page.getByRole('dialog', { name: 'Cortar o vídeo' });
        await expect(folha).toBeVisible({ timeout: 20_000 });
        await page.waitForTimeout(1200);
        const foto = (nome: string) => page.screenshot({ path: `${PASTA}/corte-${nome}-${largura}-${tema.toLowerCase()}.png` });
        await foto('1-inicial');
        // Mexer no início não mexe no fim (0:12 – 0:30); o fim sobe 12 s para o trecho voltar aos 30 s.
        for (let i = 0; i < 12; i++) await folha.getByRole('button', { name: 'Início +1 s' }).click();
        await expect(folha.getByText('0:12 – 0:30')).toBeVisible();
        for (let i = 0; i < 12; i++) await folha.getByRole('button', { name: 'Fim +1 s' }).click();
        await expect(folha.getByText('0:12 – 0:42')).toBeVisible();
        await foto('2-ajustado');
        await folha.getByRole('button', { name: 'Usar trecho' }).click();
        await page.waitForTimeout(300);
        await foto('3-cortando-ou-erro');
      });
    }
  }
});
