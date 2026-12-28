import { mkdirSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, FotoDaLinha } from '../src/api/tipos';
import { ALUNO, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { pngDeTeste } from './fotoDeTeste';

/**
 * Capturas do enquadramento na folha "Criar imagem" (F6, R1130-C74): claro e escuro; 390, 1280 e 1920; 2 e 4 fotos; antes e
 * depois de enquadrar e girar (o "depois" com o foco do teclado no quadro, que mostra as guias). Só roda com
 * `CAPTURAS_PASTA=<pasta>`: grava `<tema>-<largura>-<n>fotos-<fase>.png`. API falsa, foto fictícia (PNG com grade).
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const FOTOS: FotoDaLinha[] = ['2026-01-01', '2026-01-10', '2026-01-20', '2026-02-10'].map((data, i) => ({
  fotoId: `f${i + 1}`, origem: 'ATUALIZACAO', origemId: `u${i + 1}`, data, perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 80 - i,
}));
const PNG = pngDeTeste(300, 400);
const TEMAS = { claro: { tema: 'CLARO' }, escuro: { tema: 'ESCURO' } } as const;
const LARGURAS = [[390, 844], [1280, 900], [1920, 1080]] as const;

async function abrir(page: Page, largura: number, altura: number, tema: keyof typeof TEMAS, quantas: 2 | 4) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.addInitScript(([id, pref]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(pref)), [TREINADOR.id, TEMAS[tema]] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'], marca: MARCA })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: '2026-10-01T12:00:00Z' } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: FOTOS },
    'GET /atualizacoes/{id}/fotos/{fotoId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'GET /publico/marcas/{id}/logo': (_p, route) => json(route, {}),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await page.getByRole('tab', { name: 'Comparar' }).click();
  await page.getByRole('button', { name: 'Primeira × última' }).click();
  if (quantas === 4) {
    await page.getByRole('button', { name: '10/01', exact: true }).click();
    await page.getByRole('button', { name: '20/01', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Criar imagem' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Criar imagem' });
  await expect(dialogo.getByRole('application')).toHaveCount(quantas);
  await dialogo.getByRole('tab', { name: 'Enquadrar' }).click();
  await expect(dialogo.getByRole('button', { name: 'Afastar' })).toBeEnabled();
  return { dialogo, ...api };
}

for (const tema of ['claro', 'escuro'] as const) {
  for (const [largura, altura] of LARGURAS) {
    for (const quantas of [2, 4] as const) {
      test(`capturas do enquadramento: ${tema}, ${largura}px, ${quantas} fotos`, async ({ page }) => {
        test.skip(!PASTA, 'Só com CAPTURAS_PASTA');
        mkdirSync(PASTA!, { recursive: true });
        const { dialogo, errosDaPagina } = await abrir(page, largura, altura, tema, quantas);
        const nome = `${tema}-${largura}-${quantas}fotos`;
        await page.screenshot({ path: `${PASTA}/${nome}-antes.png` });
        const quadros = dialogo.getByRole('application');
        // Primeira: aproxima e anda para a direita; segunda: gira e afasta (faixas pretas). Tecla antes do foco: o foco
        // por programa passa a contar como do teclado e mostra as guias.
        await page.keyboard.press('Shift');
        await quadros.nth(0).focus();
        for (const tecla of ['+', '+', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', ']']) await page.keyboard.press(tecla);
        await quadros.nth(1).focus();
        for (const tecla of ['[', '-', '-']) await page.keyboard.press(tecla);
        await expect(quadros.nth(0)).toHaveAccessibleName(/zoom 150%/);
        await page.screenshot({ path: `${PASTA}/${nome}-depois.png` });
        expect(errosDaPagina).toEqual([]);
      });
    }
  }
}
