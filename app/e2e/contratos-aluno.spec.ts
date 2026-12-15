import { expect, test, type Page } from '@playwright/test';

import type { ContratoResumo } from '../src/api/contratos';
import { ALUNO, erroApi, json, sessao, simularApi, type RespostasApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import {
  arquivoPdf, capturar, COM_CAPTURAS, contrato, dentroDaColuna, detalheDoAluno, paginaPng, resumoDoAluno, TEMAS, usarTema,
} from './layouts-e-contratos-falsos';

/**
 * Contratos 2.0 do lado do aluno, em 390 e 1280 px: o cartão do contrato pendente no Início e a tela do contrato com o
 * leitor do PDF (`VisualizadorPdf`: páginas em PNG, zoom, "Baixar PDF" sempre à vista, sem internet). Capturas com
 * `E2E_CAPTURAS` (fora do git). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LARGURAS = [390, 1280] as const;
const ID_ALUNO = 'a0000000-0000-4000-8000-000000000002';
const PENDENTE_PDF: ContratoResumo = contrato(1, ID_ALUNO, { titulo: 'Contrato em PDF', origem: 'PDF', prazoAte: '2026-12-15T02:59:59Z' });

async function abrirAluno(page: Page, largura: number, caminho: string, rotas: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO, { contratosHabilitados: true })),
    'GET /aluno/dieta': { corpo: { dieta: null } },
    'GET /aluno/contratos': { corpo: [resumoDoAluno(PENDENTE_PDF)] },
    'GET /aluno/contratos/{id}': { corpo: detalheDoAluno(PENDENTE_PDF, 2) },
    'GET /aluno/contratos/{id}/paginas/{n}': paginaPng,
    'GET /aluno/contratos/{id}/arquivo': arquivoPdf,
    ...rotas,
  });
  await page.goto(caminho);
  return api;
}

const paginaCarregada = (page: Page, n: number) => page.getByRole('img', { name: `Página ${n} de 2 do documento` });

for (const largura of LARGURAS) {
  test.describe(`aluno, contrato em PDF, em ${largura} px`, () => {
    test('Início: cartão do contrato pendente com título e prazo; "Ler e assinar" abre o contrato', async ({ page }) => {
      const api = await abrirAluno(page, largura, '/aluno');
      const cartao = page.getByRole('region', { name: 'Contrato para assinar' });
      await expect(cartao).toBeVisible();
      await expect(cartao.getByText('Contrato em PDF', { exact: true })).toBeVisible();
      await expect(cartao.getByText('Assine até 14/12')).toBeVisible();
      // O contrato para assinar não se dispensa.
      await expect(cartao.getByRole('button', { name: /fechar/i })).toHaveCount(0);
      await cartao.getByRole('button', { name: 'Ler e assinar' }).click();
      await expect(page).toHaveURL(new RegExp(`/aluno/contrato/${PENDENTE_PDF.id}$`));
      await expect(page.getByRole('heading', { level: 1, name: 'Contrato em PDF' })).toBeVisible();
      // O Início pergunta por foto e atualização, fora deste teste (o 404 delas é o "não há").
      expect(api.naoTratadas.filter((r) => r.includes('contrat'))).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('leitor: páginas em PNG, zoom 75/100/150 e "Baixar PDF" sempre à vista; sem internet fica desabilitado com o motivo', async ({ page }) => {
      const api = await abrirAluno(page, largura, `/aluno/contrato/${PENDENTE_PDF.id}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Contrato em PDF' })).toBeVisible();
      await expect(paginaCarregada(page, 1)).toBeVisible();
      await expect(page.getByText('2 páginas')).toBeVisible();
      const baixar = page.getByRole('button', { name: 'Baixar PDF' });
      await expect(baixar).toBeInViewport({ ratio: 1 });
      await dentroDaColuna(page, largura);

      await page.getByRole('button', { name: 'Diminuir zoom' }).click();
      await expect(page.getByText('75%')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Diminuir zoom' })).toBeDisabled();
      await page.getByRole('button', { name: 'Aumentar zoom' }).click();
      await expect(page.getByText('100%')).toBeVisible();
      await page.getByRole('button', { name: 'Aumentar zoom' }).click();
      await page.getByRole('button', { name: 'Aumentar zoom' }).click();
      await expect(page.getByText('150%')).toBeVisible();
      await expect(baixar).toBeInViewport({ ratio: 1 });
      await dentroDaColuna(page, largura);

      // "Baixar PDF" entrega o arquivo da API.
      const [download] = await Promise.all([page.waitForEvent('download'), baixar.click()]);
      expect(download.suggestedFilename()).toMatch(/\.pdf$/);

      await page.context().setOffline(true);
      await expect(baixar).toBeDisabled();
      await expect(page.getByText('Sem internet: conecte-se para baixar o PDF.')).toBeVisible();
      await page.context().setOffline(false);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('leitor: todas as páginas falham → um erro só, com "Tentar de novo" que recupera', async ({ page }) => {
      let falhar = true;
      await abrirAluno(page, largura, `/aluno/contrato/${PENDENTE_PDF.id}`, {
        'GET /aluno/contratos/{id}/paginas/{n}': (p, r) => (falhar ? json(r, erroApi(500, 'Erro interno no servidor.').corpo, 500) : paginaPng(p, r)),
      });
      await expect(page.getByText('Não foi possível mostrar o documento.', { exact: false })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Baixar PDF' })).toBeVisible();
      falhar = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(paginaCarregada(page, 1)).toBeVisible();
    });
  });
}

// ================================================================ capturas (só com E2E_CAPTURAS)

for (const largura of LARGURAS) for (const tema of TEMAS) {
  test.describe(`capturas do aluno ${largura} px ${tema}`, () => {
    test.skip(!COM_CAPTURAS, 'só com E2E_CAPTURAS');
    test.beforeEach(async ({ page }) => usarTema(page, ALUNO.id, tema));

    test('Início com o contrato pendente e a tela do contrato', async ({ page }) => {
      await abrirAluno(page, largura, '/aluno');
      await expect(page.getByRole('region', { name: 'Contrato para assinar' })).toBeVisible();
      await capturar(page, `aluno-inicio-${largura}-${tema}`);
      await page.goto(`/aluno/contrato/${PENDENTE_PDF.id}`);
      await expect(paginaCarregada(page, 1)).toBeVisible();
      await expect(page.getByText(/Carregando página \d de \d/)).toHaveCount(0);
      await capturar(page, `aluno-contrato-pdf-${largura}-${tema}`);
    });
  });
}
