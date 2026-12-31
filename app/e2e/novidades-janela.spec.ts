import { expect, test, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR } from './api-falsa';
import { historicoAssentado } from './historico';
import { abrir, janela, RASCUNHO, recarregarSemJanela, servidorDasNovidades, titulo } from './novidades-apoio';

/**
 * Janela de entrada das Novidades ("O que há de novo"): um destaque por vez com setas e bolinhas (e ← → no teclado), o
 * cartão "+N" que abre a página em "Só não vistas", "Lembrar amanhã" (também Esc e ✕) e "Entendi". Novidades FICTÍCIAS e
 * estado "já vi" em memória (`novidades-apoio.ts`).
 */
const AGENDA = 'Agenda fictícia com lembretes';
const PIX = 'Cobrança fictícia por Pix';

const botao = (page: Page, nome: string) => janela(page).getByRole('button', { name: nome, exact: true });
const bolinha = (page: Page, n: number, total = 2) => botao(page, `Novidade ${n} de ${total}`);

for (const largura of [390, 1280]) {
  test.describe(`${largura} px`, () => {
    test('janela de entrada: um destaque por vez, setas, bolinhas, teclado, "+N" e "Lembrar amanhã" não reabre', async ({ page }) => {
      const servidor = servidorDasNovidades();
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, '/treinador/ajuda', servidor.api);
      await expect(janela(page)).toBeVisible();
      await expect(janela(page).getByText('2 destaques', { exact: true })).toBeVisible();
      // A mais recente primeiro; a outra não aparece junto.
      await expect(janela(page).getByText(AGENDA, { exact: true })).toBeVisible();
      await expect(janela(page).getByText(PIX, { exact: true })).toHaveCount(0);
      await expect(janela(page).getByText('+2 melhorias e correções', { exact: true })).toBeVisible();
      await expect(page.getByText(RASCUNHO)).toHaveCount(0);
      // Sem contador "1 de N", sem seletor de ordem e sem "Anterior/Próxima" de texto.
      await expect(janela(page).getByText(/^\d+ de \d+$/)).toHaveCount(0);
      await expect(janela(page).getByRole('radio')).toHaveCount(0);
      await expect(botao(page, 'Próxima')).toHaveCount(0);
      await expect(bolinha(page, 1)).toHaveAttribute('aria-current', 'step');
      await expect(bolinha(page, 2)).not.toHaveAttribute('aria-current', /.+/);
      await expect(botao(page, 'Novidade anterior')).toBeDisabled();
      await expect(botao(page, 'Próxima novidade')).toBeEnabled();
      await expect(janela(page).getByText(/Esta é a primeira|Já está na/)).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`janela-${largura}.png`), fullPage: false });

      // Seta › até a última: ela apaga, sem texto de motivo, e o foco não cai no fundo (vai para a bolinha da aberta).
      await botao(page, 'Próxima novidade').click();
      await expect(janela(page).getByText(PIX, { exact: true })).toBeVisible();
      await expect(janela(page).getByText(AGENDA, { exact: true })).toHaveCount(0);
      await expect(bolinha(page, 2)).toHaveAttribute('aria-current', 'step');
      await expect(botao(page, 'Próxima novidade')).toBeDisabled();
      await expect(botao(page, 'Novidade anterior')).toBeEnabled();
      await expect(janela(page).getByText(/Esta é a última|Já está na/)).toHaveCount(0);
      await expect(bolinha(page, 2)).toBeFocused();

      // Bolinha leva à novidade dela.
      await bolinha(page, 1).click();
      await expect(janela(page).getByText(AGENDA, { exact: true })).toBeVisible();
      await expect(bolinha(page, 1)).toHaveAttribute('aria-current', 'step');
      await expect(botao(page, 'Novidade anterior')).toBeDisabled();

      // Teclado: → e ← trocam; ← na primeira não sai do lugar.
      await page.keyboard.press('ArrowRight');
      await expect(janela(page).getByText(PIX, { exact: true })).toBeVisible();
      await expect(bolinha(page, 2)).toHaveAttribute('aria-current', 'step');
      await page.keyboard.press('ArrowLeft');
      await expect(janela(page).getByText(AGENDA, { exact: true })).toBeVisible();
      await page.keyboard.press('ArrowLeft');
      await expect(janela(page).getByText(AGENDA, { exact: true })).toBeVisible();
      await expect(bolinha(page, 1)).toHaveAttribute('aria-current', 'step');
      await expect(janela(page)).toBeVisible();

      await botao(page, 'Lembrar amanhã').click();
      await expect(janela(page)).toHaveCount(0);
      await expect.poll(servidor.adiamentos).toBe(1);
      expect(servidor.enviadas).toEqual([]);
      await recarregarSemJanela(page, servidor.leituras);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('janela: Esc e ✕ valem "Lembrar amanhã" e "Entendi" marca os destaques', async ({ page }) => {
      const servidor = servidorDasNovidades();
      await abrir(page, largura, '/treinador/ajuda', servidor.api);
      await expect(janela(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(janela(page)).toHaveCount(0);
      await expect.poll(servidor.adiamentos).toBe(1);

      // Outro dia: o ✕ também adia, sem marcar nada.
      servidor.estado.adiadoHoje = false;
      await historicoAssentado(page);
      await page.reload();
      await expect(janela(page)).toBeVisible();
      await botao(page, 'Fechar').click();
      await expect(janela(page)).toHaveCount(0);
      await expect.poll(servidor.adiamentos).toBe(2);
      expect(servidor.enviadas).toEqual([]);

      // Outro dia (sem o adiamento): "Entendi" marca as duas e a janela não volta.
      servidor.estado.adiadoHoje = false;
      await historicoAssentado(page);
      await page.reload();
      await expect(janela(page)).toBeVisible();
      await botao(page, 'Entendi, já vi as 2 novidades').click();
      await expect(janela(page)).toHaveCount(0);
      await expect.poll(() => servidor.enviadas.flat().sort()).toEqual(['nov-teste-agenda-nova', 'nov-teste-financeiro-pix']);
      expect(servidor.adiamentos()).toBe(2);
      servidor.estado.adiadoHoje = false;
      await recarregarSemJanela(page, servidor.leituras);
    });

    test('sem a permissão do `para`, a novidade do financeiro não aparece (1 destaque: sem setas nem bolinhas)', async ({ page }) => {
      const servidor = servidorDasNovidades();
      await abrir(page, largura, '/treinador/ajuda', servidor.api, PERMISSOES_TREINADOR);
      await expect(janela(page).getByText(AGENDA, { exact: true })).toBeVisible();
      await expect(janela(page).getByText('1 destaque', { exact: true })).toBeVisible();
      await expect(botao(page, 'Próxima novidade')).toHaveCount(0);
      await expect(botao(page, 'Novidade anterior')).toHaveCount(0);
      await expect(janela(page).getByRole('button', { name: /^Novidade \d+ de/ })).toHaveCount(0);
      await expect(janela(page).getByText(PIX, { exact: true })).toHaveCount(0);
      await botao(page, 'Ver todas as novidades').click();
      await expect(titulo(page)).toBeVisible();
      await expect(page.getByText('Editor de treino fictício mais rápido')).toBeVisible();
      await expect(page.getByText(PIX)).toHaveCount(0);
      await expect(page.getByText(RASCUNHO)).toHaveCount(0);
    });

    test('o cartão "+N" abre a página das Novidades já em "Só não vistas"', async ({ page }) => {
      const servidor = servidorDasNovidades();
      await abrir(page, largura, '/treinador/ajuda', servidor.api);
      await expect(janela(page)).toBeVisible();
      await botao(page, '+2 melhorias e correções · Ver todas').click();
      await expect(janela(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/treinador\/novidades\?filtro=nao-vistas$/);
      await expect(titulo(page)).toBeVisible();
      // Sair pelo cartão não é "Lembrar amanhã" (a página marca como vistas as que aparecem, então `enviadas` não serve aqui).
      expect(servidor.adiamentos()).toBe(0);
    });
  });
}
