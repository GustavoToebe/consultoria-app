import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { SessoesConcluidasResponse } from '../src/api/tipos';
import { fazerSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * Cortar o vídeo do treino (Salvar treino › Adicionar foto ou vídeo) na web. O vídeo é gerado (VP8 em WebM, 35 s).
 *
 * O navegador que codifica H.264 abre a folha de corte; o que não codifica (o Chromium da CI, no Linux) segue recusando o vídeo
 * acima de 30 s, e esse caminho tem o próprio teste, com o codificador tirado da página.
 */
const DE_35S = readFileSync(join(__dirname, 'videos/ficticio-35s.webm'));
const PASTA = process.env.CAPTURAS_PASTA;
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
  // Concluir pede pelo menos uma série marcada.
  await page.goto('/aluno/sessao/sx/sxe1?data=2026-10-19');
  await fazerSerie(page, 1);
  await expect(page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ })).toBeChecked();
  await page.goto('/aluno/sessao/sx?data=2026-10-19');
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
}

const codificaH264 = (page: Page) => page.evaluate(async () => typeof VideoEncoder !== 'undefined'
  && (await VideoEncoder.isConfigSupported({ codec: 'avc1.64001f', width: 1280, height: 720, bitrate: 1_500_000, framerate: 30 })).supported === true);

/** O navegador que não codifica H.264 (o da CI e alguns celulares), em qualquer máquina. */
const semCodificador = (page: Page) => page.addInitScript(() => { Reflect.deleteProperty(window, 'VideoEncoder'); });

async function escolherVideo(page: Page) {
  const seletor = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^Vídeo/ }).click();
  await (await seletor).setFiles({ name: 'video-ficticio.webm', mimeType: 'video/webm', buffer: DE_35S });
}

test('web sem codificador: vídeo acima de 30 s segue recusado, sem folha de corte', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await semCodificador(page);
  await abrir(page, 'CLARO');
  await escolherVideo(page);
  await expect(page.getByText(VOLTA)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('dialog', { name: 'Cortar o vídeo' })).toHaveCount(0);
  await expect(page.getByLabel('0 de 4 fotos, 0 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible();
});

test('web: vídeo acima de 30 s abre o corte e só o trecho entra', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page, 'CLARO');
  test.skip(!(await codificaH264(page)), 'Este navegador não codifica H.264');
  await escolherVideo(page);
  const folha = page.getByRole('dialog', { name: 'Cortar o vídeo' });
  await expect(folha.getByText('0:00 – 0:30')).toBeVisible({ timeout: 20_000 });
  await folha.getByRole('button', { name: 'Usar trecho' }).click();
  await expect(folha).toHaveCount(0, { timeout: 40_000 });
  await expect(page.getByLabel('0 de 4 fotos, 1 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible();
  await expect(page.getByText(VOLTA)).toHaveCount(0);
});

test.describe('capturas da folha de corte', () => {
  test.skip(!PASTA, 'Só com CAPTURAS_PASTA e um navegador que codifique H.264');

  for (const [largura, altura] of [[390, 844], [1280, 800]] as const) {
    for (const tema of ['ESCURO', 'CLARO'] as const) {
      test(`folha aberta, trecho ajustado e cortando (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, tema);
        await escolherVideo(page);
        const folha = page.getByRole('dialog', { name: 'Cortar o vídeo' });
        await expect(folha).toBeVisible({ timeout: 20_000 });
        await page.waitForTimeout(1200);
        const foto = (nome: string) => page.screenshot({ path: `${PASTA}/corte-${nome}-${largura}-${tema.toLowerCase()}.png` });
        await foto('1-inicial');
        // Mexer no início não mexe no fim (0:05 – 0:30); o fim sobe 5 s para o trecho voltar aos 30 s.
        for (let i = 0; i < 5; i++) await folha.getByRole('button', { name: 'Início +1 s' }).click();
        await expect(folha.getByText('0:05 – 0:30')).toBeVisible();
        for (let i = 0; i < 5; i++) await folha.getByRole('button', { name: 'Fim +1 s' }).click();
        await expect(folha.getByText('0:05 – 0:35')).toBeVisible();
        await foto('2-ajustado');
        await folha.getByRole('button', { name: 'Usar trecho' }).click();
        await page.waitForTimeout(300);
        await foto('3-cortando-ou-erro');
      });
    }
  }
});
