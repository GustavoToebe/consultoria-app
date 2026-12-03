import { expect, test, type Locator, type Page } from '@playwright/test';
import path from 'node:path';

import { linhaDaSerie } from './linhaDaSerie';
import {
  abrirExercicio, abrirModelo, abrirPasta, linhaSimples, novoNaPasta, painelDeVoltar, radioDoModo, semanaDasCapturas, type Tema,
} from './modo-simples.dados';

/**
 * Capturas do modo simples do editor de treino (`docs/planos/modo-simples-do-editor.md`, passo 6): o mesmo exercício
 * (Supino reto 4 × 10 a 12, 90 s) no Avançado e no Simples, o "Novo treino" com a escolha do modo, o painel de voltar ao
 * Simples, o dia vazio, o exercício avançado no Simples, a linha simples em "Cor das séries: Cor de ação" e o descanso
 * "1 min 30 s, 2 min" no Avançado. Nomes `<tela>-<largura>-<tema>.png`. Só roda com `CAPTURAS_PASTA=<pasta>`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

type NomeDoTema = 'claro' | 'escuro';
const TEMA: Record<NomeDoTema, Tema> = { claro: 'CLARO', escuro: 'ESCURO' };

async function capturar(page: Page, nome: string, alvo?: Locator) {
  // No meio da janela: a barra grudada do topo não cobre o alvo.
  if (alvo) await alvo.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PASTA ?? '', `${nome}.png`) });
}

const variantes = (larguras: number[], temas: NomeDoTema[]) => larguras.flatMap((l) => temas.map((t) => [l, t] as const));

for (const [largura, tema] of variantes([1920, 390], ['claro', 'escuro'])) {
  for (const modo of ['avancado', 'simples'] as const) {
    test(`captura exercicio-${modo}-${largura}-${tema}`, async ({ page }) => {
      test.skip(!PASTA, 'sem CAPTURAS_PASTA');
      await abrirModelo(page, { largura, altura: largura < 768 ? 844 : 1080, modo, tema: TEMA[tema], conteudo: semanaDasCapturas() });
      await abrirExercicio(page, 'Supino reto');
      const alvo = modo === 'simples' ? linhaSimples(page, 'Supino reto') : linhaDaSerie(page, /^Série 1 · WS/).first();
      await expect(alvo).toBeVisible();
      await capturar(page, `exercicio-${modo}-${largura}-${tema}`, largura < 768 ? alvo : undefined);
    });
  }
}

for (const [largura, tema] of variantes([1280, 390], ['claro', 'escuro'])) {
  test(`captura novo-treino-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    const { pasta } = await abrirPasta(page, largura, TEMA[tema]);
    const folha = await novoNaPasta(page, pasta);
    await expect(folha.getByRole('radiogroup', { name: 'Como você quer montar' })).toBeVisible();
    await capturar(page, `novo-treino-${largura}-${tema}`);
  });
}

for (const [largura, tema] of [...variantes([1280], ['claro', 'escuro']), [390, 'claro'] as const]) {
  test(`captura aviso-voltar-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    await abrirModelo(page, { largura, tema: TEMA[tema], conteudo: semanaDasCapturas() });
    await radioDoModo(page, 'Simples').click();
    await expect(painelDeVoltar(page)).toBeVisible();
    await capturar(page, `aviso-voltar-${largura}-${tema}`);
  });

  test(`captura dia-vazio-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    await abrirModelo(page, { largura, modo: 'simples', tema: TEMA[tema], conteudo: semanaDasCapturas() });
    await page.getByRole('tab', { name: /^Qua · Costas/ }).click();
    const bloco = page.getByText('Monte esta sessão', { exact: true });
    await expect(bloco).toBeVisible();
    await capturar(page, `dia-vazio-${largura}-${tema}`, largura < 768 ? bloco : undefined);
  });

  test(`captura avancado-no-simples-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    // Alta o bastante para o selo, o texto e a tabela só para ver caberem juntos (no celular, centrada na tabela).
    await abrirModelo(page, { largura, altura: largura < 768 ? 844 : 1400, modo: 'simples', tema: TEMA[tema], conteudo: semanaDasCapturas() });
    // Lista única (03/12): o exercício avançado é uma linha "Avançado" com o resumo e o "Editar no Avançado".
    const editar = page.getByRole('button', { name: /^Editar no Avançado: Supino inclinado/ });
    await expect(editar).toBeVisible();
    await capturar(page, `avancado-no-simples-${largura}-${tema}`, largura < 768 ? editar : undefined);
  });
}

for (const [largura, tema] of [...variantes([1280], ['claro', 'escuro']), [390, 'claro'] as const]) {
  test(`captura cor-de-acao-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    await abrirModelo(page, { largura, modo: 'simples', tema: TEMA[tema], preferencias: { corDasSeries: 'ACAO' }, conteudo: semanaDasCapturas() });
    await abrirExercicio(page, 'Supino reto');
    const linha = linhaSimples(page, 'Supino reto');
    await expect(linha).toBeVisible();
    await capturar(page, `cor-de-acao-${largura}-${tema}`, largura < 768 ? linha : undefined);
  });
}

for (const tema of ['claro', 'escuro'] as const) {
  test(`captura descanso-avancado-1280-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    await abrirModelo(page, { largura: 1280, tema: TEMA[tema], conteudo: semanaDasCapturas() });
    await abrirExercicio(page, 'Desenvolvimento');
    await expect(page.getByTestId('cabecalho-descanso')).toBeVisible();
    await capturar(page, `descanso-avancado-1280-${tema}`);
  });
}
