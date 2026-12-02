import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import { CONSULTORIA, erroApi, rotasDaConsultoria } from './api-falsa';
import { abrirAjustes, abrirConfiguracoes, abrirPasta, novoNaPasta, type Tema } from './modo-simples.dados';

/**
 * Capturas do padrão do editor da consultoria e da preferência na conta (`docs/planos/modo-simples-padrao-e-conta.md`): o
 * cartão "Editor de treino" em Configurações, o "Novo treino" com o padrão Simples (selo "Recomendado") e a linha "Usar o
 * padrão da consultoria" com a confirmação do "Restaurar padrão". Nomes `padrao-<tela>-<largura>-<tema>.png`, 1366 e 390 px,
 * escuro, claro e Areia; e, no claro, dois estados que não são o de sucesso: o "Novo treino" esperando o padrão (esqueleto) e
 * o cartão com erro ao ler a consultoria. Só roda com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TEMAS = { escuro: 'ESCURO', claro: 'CLARO', areia: 'AREIA' } as const satisfies Record<string, Tema>;
async function capturar(page: Page, nome: string) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(PASTA ?? '', `padrao-${nome}.png`) });
}

for (const largura of [1366, 390]) {
  for (const [tema, codigo] of Object.entries(TEMAS)) {
    test(`padrão: cartão ${largura} ${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrirConfiguracoes(page, largura, {
        marcaAlterar: true, administrador: true, tema: codigo,
        rotas: rotasDaConsultoria({ consultoria: { ...CONSULTORIA, modoDoEditor: 'SIMPLES' } }),
      }, '/treinador/configuracoes/editor-de-treino');
      await expect(page.getByRole('radiogroup', { name: 'Modo padrão do editor de treino' })).toBeVisible();
      await capturar(page, `card-${largura}-${tema}`);
    });

    test(`padrão: novo treino ${largura} ${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      const { pasta } = await abrirPasta(page, largura, codigo, {}, 'SIMPLES');
      const folha = await novoNaPasta(page, pasta);
      await expect(folha.getByText('Recomendado', { exact: true })).toBeVisible();
      await capturar(page, `novo-treino-${largura}-${tema}`);
    });

    test(`padrão: aparência ${largura} ${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrirAjustes(page, largura, null, 'SIMPLES', codigo);
      const grupo = page.getByRole('radiogroup', { name: 'Modo do editor de treino' });
      await expect(grupo.getByRole('radio', { name: 'Usar o padrão da consultoria (Simples)', exact: true })).toBeChecked();
      await grupo.scrollIntoViewIfNeeded();
      await capturar(page, `aparencia-${largura}-${tema}`);
      await page.getByRole('button', { name: 'Restaurar padrão' }).click();
      await expect(page.getByRole('alertdialog', { name: 'Restaurar as preferências?' }).getByText(/padrão da consultoria \(Simples\)/)).toBeVisible();
      await capturar(page, `restaurar-${largura}-${tema}`);
    });
  }
}

for (const largura of [1366, 390]) {
  test(`padrão: novo treino carregando o padrão ${largura} claro`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    const { pasta } = await abrirPasta(page, largura, 'CLARO', {}, 'SIMPLES');
    // O padrão da consultoria não responde: a folha fica no esqueleto do modo.
    await page.route('**/api/consultoria', () => undefined);
    const folha = await novoNaPasta(page, pasta);
    await expect(folha.getByRole('progressbar', { name: 'Carregando o modo do editor' })).toBeVisible();
    await capturar(page, `novo-treino-carregando-${largura}-claro`);
  });

  test(`padrão: cartão com erro ao ler ${largura} claro`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    await abrirConfiguracoes(page, largura, {
      marcaAlterar: true, administrador: true, rotas: { 'GET /consultoria': erroApi(503, 'Serviço indisponível. Tente de novo.') },
    }, '/treinador/configuracoes/editor-de-treino');
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await capturar(page, `card-erro-${largura}-claro`);
  });
}
