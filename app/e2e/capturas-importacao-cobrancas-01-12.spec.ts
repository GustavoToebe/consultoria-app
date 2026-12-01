import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { abrirAssistente, enviarPlanilha, prepararCobrancas } from './importacao-cobrancas-falsa';

/**
 * Capturas da importação de cobranças (01/12) para a integração: as etapas 1 a 5 em 390 e 1280, claro e escuro, com a API
 * simulada e a planilha fictícia. Só roda com `CAPTURAS_PASTA=<pasta fora do git>` e grava
 * `<pasta>/importacao-cobrancas-etapaN-<largura>-<tema>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;

test.describe('capturas da importação de cobranças', () => {
  test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');

  for (const largura of [390, 1280]) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`etapas em ${largura}px, ${tema.toLowerCase()}`, async ({ page }) => {
        mkdirSync(PASTA!, { recursive: true });
        const foto = (etapa: number) => page.screenshot({
          path: join(PASTA!, `importacao-cobrancas-etapa${etapa}-${largura}-${tema.toLowerCase()}.png`), fullPage: true,
        });
        await prepararCobrancas(page, largura, { tema });
        await page.goto('/treinador/importacao');
        await abrirAssistente(page);
        await enviarPlanilha(page);
        await expect(page.getByRole('radio', { name: 'Cobranças' })).toHaveAttribute('aria-checked', 'true');
        await foto(1);
        await page.getByRole('button', { name: 'Continuar' }).click();
        await expect(page.getByText('Como o aluno é reconhecido')).toBeVisible();
        await foto(2);
        await page.getByRole('button', { name: 'Continuar' }).click();
        await expect(page.getByRole('button', { name: /Campo: Valor/ })).toBeVisible();
        await foto(3);
        await page.getByRole('button', { name: 'Validar' }).click();
        await expect(page.getByLabel('Casaram com um aluno: 12')).toBeVisible();
        await foto(4);
        await page.getByRole('button', { name: 'Confirmar importação' }).click();
        await expect(page.getByText('12 cobranças criadas, 3 linhas não importadas.')).toBeVisible();
        await foto(5);
      });
    }
  }
});
