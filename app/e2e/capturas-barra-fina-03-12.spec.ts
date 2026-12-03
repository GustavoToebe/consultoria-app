import { expect, test } from '@playwright/test';

import type { ExercicioPlano } from '../src/api/tipos';
import { abrirModelo, conteudo, crucifixoSimples, desenvolvimentoDescansos, dia, inclinadoAvancado, supinoSimples } from './modo-simples.dados';

/**
 * Capturas da opção A (03/12): o cabeçalho do modelo de treino rola e só a barra fina (selo, Desfazer, Ver como o aluno,
 * Aplicar ao aluno e Salvar modelo) fica fixa no topo. Simples e Avançado, três larguras de PC e o celular, claro e escuro,
 * no topo da página e depois de rolar. Só roda com `CAPTURAS_PASTA`; só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;

/** Repete os quatro exercícios de exemplo com uids novos até a página passar de duas telas. */
function treinoLongo() {
  const base = [supinoSimples(), crucifixoSimples(), inclinadoAvancado(), desenvolvimentoDescansos()];
  const exercicios: ExercicioPlano[] = [];
  for (let volta = 0; volta < 4; volta += 1) {
    for (const e of base) {
      exercicios.push({ ...e, uid: `${e.uid}-v${volta}`, series: e.series.map((s) => ({ ...s, uid: `${s.uid}-v${volta}` })) });
    }
  }
  return conteudo(dia('seg', 'Peito', 1, exercicios), dia('qua', 'Costas', 3, []));
}

for (const modo of ['simples', 'avancado'] as const) {
  for (const [largura, altura] of [[1280, 800], [1920, 1000], [3440, 1300], [390, 844]] as const) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`barra fina fixa ao rolar: ${modo}, ${largura}, ${tema.toLowerCase()}`, async ({ page }) => {
        test.skip(!PASTA, 'sem CAPTURAS_PASTA');
        await abrirModelo(page, { largura, altura, modo, tema, conteudo: treinoLongo() });
        const base = `${PASTA}/${modo}-${largura}-${tema.toLowerCase()}`;
        await page.screenshot({ path: `${base}-1-topo.png` });

        const barra = page.locator('#barra-do-editor');
        await page.mouse.move(largura / 2, altura / 2);
        await page.mouse.wheel(0, 1400);
        await page.waitForTimeout(500);
        const caixa = (await barra.boundingBox())!;
        expect(caixa.y).toBeLessThan(4);
        await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeInViewport();
        await expect(page.getByRole('heading', { level: 1 })).not.toBeInViewport();
        await page.screenshot({ path: `${base}-2-rolado.png` });
      });
    }
  }
}
