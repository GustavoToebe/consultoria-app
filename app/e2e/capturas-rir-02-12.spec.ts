import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import {
  abrirExercicio, abrirModelo, conteudo, crucifixoRirDiferente, crucifixoRirIgual, dia, linhaSimples, supinoSimples, topoDo, type Tema,
} from './modo-simples.dados';

/**
 * Capturas do RIR no modo Simples (D19 revista, 02/12; `docs/planos/modo-simples-do-editor.md`), nos temas escuro, claro e
 * Areia, em 1366 e 390: `rir-linha-*` (RIR igual em todas as séries, editável, "0 (Falha)" na linha), `rir-menu-*` (o ⋯ de
 * um exercício sem RIR com "RIR (opcional)") e `rir-diferente-*` (RIR diferente entre as séries, com o selo "Avançado").
 * Só roda com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TEMA = { escuro: 'ESCURO', claro: 'CLARO', areia: 'AREIA' } as const satisfies Record<string, Tema>;
const peito = () => conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoRirIgual(), crucifixoRirDiferente()]));

async function capturar(page: Page, nome: string) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(PASTA ?? '', `${nome}.png`) });
}

for (const largura of [1366, 390]) {
  for (const tema of ['escuro', 'claro', 'areia'] as const) {
    const abrir = (page: Page) => abrirModelo(page, { largura, altura: largura < 768 ? 844 : 900, modo: 'simples', tema: TEMA[tema], conteudo: peito() });

    test(`captura rir-linha-${largura}-${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrir(page);
      await abrirExercicio(page, 'Crucifixo');
      const linha = linhaSimples(page, 'Crucifixo');
      await expect(linha.getByText(largura < 768 ? 'RIR: 0 (Falha)' : '0 (Falha)', { exact: true })).toBeVisible();
      await linha.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await capturar(page, `rir-linha-${largura}-${tema}`);
    });

    test(`captura rir-menu-${largura}-${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrir(page);
      await abrirExercicio(page, 'Supino reto');
      await page.getByRole('button', { name: 'Mais ações de Supino reto', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Supino reto' }).getByRole('button', { name: /^RIR \(opcional\)/ })).toBeVisible();
      await capturar(page, `rir-menu-${largura}-${tema}`);
    });

    test(`captura rir-diferente-${largura}-${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrir(page);
      await abrirExercicio(page, 'Crucifixo na polia');
      await expect(topoDo(page, 'crucifixo-polia').getByText('Avançado', { exact: true })).toBeVisible();
      await expect(page.getByText(/^Este exercício usa: RIR diferente por série\./)).toBeVisible();
      // O selo no topo e, embaixo, o porquê e a tabela só para ver.
      await page.getByRole('button', { name: 'Editar no Avançado: Crucifixo na polia', exact: true }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await capturar(page, `rir-diferente-${largura}-${tema}`);
    });
  }
}
