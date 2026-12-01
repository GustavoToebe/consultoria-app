import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { abrirTreinoConcluido, novaPublicacao, publicarNaComunidade } from './publicar-cartao-falso';

/**
 * Capturas da "Nova publicação" aberta pelo "Publicar na comunidade" do treino concluído (rodada 2 do APK, item 7,
 * 01/12): o topo da folha e as fotos (o cartão anexado e as fotos do treino desmarcadas, com o aviso), em 360 e 390 px,
 * claro e escuro; mais o limite de 4 (390, claro) e a folha no PC (1280, claro). Só roda com `CAPTURAS_PASTA=<pasta>`;
 * grava `publicar-cartao-<cena>-<largura>-<tema>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só gera capturas com CAPTURAS_PASTA');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function capturar(page: Page, nome: string) {
  mkdirSync(PASTA!, { recursive: true });
  await page.screenshot({ path: path.join(PASTA!, `publicar-cartao-${nome}.png`) });
}

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const t = tema.toLowerCase();
    test(`folha com o cartão anexado e as fotos do treino desmarcadas (${largura} px, ${t})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 800 });
      await abrirTreinoConcluido(page, { tema });
      await publicarNaComunidade(page);
      const folha = novaPublicacao(page);
      await expect(folha.getByRole('checkbox', { name: 'Foto 2 do treino' })).toBeVisible();
      await capturar(page, `topo-${largura}-${t}`);
      await folha.getByRole('checkbox', { name: 'Foto 2 do treino' }).scrollIntoViewIfNeeded();
      await capturar(page, `fotos-${largura}-${t}`);
    });
  }
}

test('limite de 4: cartão e três fotos do treino marcadas (390 px, claro)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await abrirTreinoConcluido(page, { fotos: 4 });
  await publicarNaComunidade(page);
  const folha = novaPublicacao(page);
  for (const n of [1, 2, 3]) {
    await folha.getByRole('checkbox', { name: `Foto ${n} do treino` }).click();
    await expect(folha.getByRole('checkbox', { name: `Foto ${n} do treino` })).toBeChecked();
  }
  await folha.getByRole('checkbox', { name: 'Foto 4 do treino' }).scrollIntoViewIfNeeded();
  await capturar(page, 'limite-390-claro');
  await folha.getByRole('button', { name: 'Tirar o cartão' }).click();
  await expect(folha.getByRole('button', { name: 'Anexar o cartão' })).toBeVisible();
  await folha.getByRole('checkbox', { name: 'Foto 4 do treino' }).scrollIntoViewIfNeeded();
  await capturar(page, 'sem-cartao-390-claro');
});

test('folha no PC (1280 px, claro)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrirTreinoConcluido(page);
  await publicarNaComunidade(page);
  await expect(novaPublicacao(page).getByRole('checkbox', { name: 'Foto 2 do treino' })).toBeVisible();
  await capturar(page, 'pc-1280-claro');
});
