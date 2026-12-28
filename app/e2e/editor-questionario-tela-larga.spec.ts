import { expect, test, type Page } from '@playwright/test';

import type { ConteudoQuestionario } from '../src/api/tipos';
import { colunasDoQuestionario } from '../src/dominio/colunasDoQuestionario';
import { abrirEditor, ANAMNESE, medirArea } from './editor-questionario.dados';
import { caixaParada } from './layoutEstavel';

/**
 * Editor de questionário em tela larga (`docs/design-e-front.md` 4.10, "editor com índice e prévia ao vivo"). A medida
 * é a da área do editor (janela menos o menu de 240 px, o recuo e a barra de rolagem). Limiares de 07/12 (antes 1000 e
 * 1440): 1280 de janela fica abaixo de 1024 de área (só o editor, com o índice na lista suspensa e as abas), 1366 e 1536
 * (~1079 e ~1249 de área) caem em editor + prévia com a lista suspensa, e 1600 em diante nas três colunas. Só dados fictícios.
 */
const indice = (page: Page) => page.getByRole('navigation', { name: 'Seções do questionário' });
const previa = (page: Page) => page.getByRole('complementary', { name: 'Prévia ao vivo' });

for (const largura of [390, 768, 1280]) {
  test(`${largura} px: nada muda, só o editor com as abas Editar e Prévia`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'anamnese', largura });
    await expect(page.getByRole('heading', { name: 'Anamnese', level: 1 })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Prévia' })).toBeVisible();
    await expect(indice(page)).toHaveCount(0);
    await expect(previa(page)).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('1280 px: o editor começa à esquerda, junto do menu, e a barra tem a largura do conteúdo', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1280 });
  const nome = (await caixaParada(page.getByLabel('Nome do questionário')))!;
  const barra = (await caixaParada(page.locator('#barra-do-editor')))!;
  // Menu de 240 + recuo de 16 (+ o recuo do cartão): nada de faixa vazia à esquerda.
  expect(nome.x).toBeLessThan(240 + 16 + 40);
  expect(barra.x).toBeLessThanOrEqual(241);
  expect(barra.x + barra.width).toBeGreaterThan(1280 - 40);
});

// 07/12: abaixo de 1280 de área o índice vira a lista suspensa no topo; de 1024 a < 1280 a prévia fica ao lado e as abas somem.
test('1536 px: lista suspensa no topo, editor e prévia ao lado; sem o cartão do índice e sem as abas', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1536 });
  await expect(previa(page)).toBeVisible();
  await expect(indice(page)).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Prévia' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Nesta página: Instruções\./ }).click();
  await page.getByRole('option', { name: 'Histórico de saúde, 12 perguntas' }).click();
  await expect(page.locator('#questionario-secao-1')).toBeInViewport();
  await expect(page.getByRole('button', { name: /^Nesta página: Histórico de saúde\./ })).toBeVisible();
});

test('1920 px: três colunas, abas somem; o índice rola e abre a seção, marca a atual e a prévia acompanha o que se digita', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'anamnese', largura: 1920 });
  await expect(indice(page)).toBeVisible();
  await expect(previa(page)).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Prévia' })).toHaveCount(0);
  await expect(indice(page).getByRole('button', { name: 'Instruções' })).toHaveAttribute('aria-current', 'location');

  const treino = indice(page).getByRole('button', { name: 'Treino, 10 perguntas' });
  await treino.click();
  await expect(page.getByRole('button', { name: /^Pergunta 1: Treina há quanto tempo\?/ })).toHaveAccessibleName(/, aberto$/);
  await expect(treino).toHaveAttribute('aria-current', 'location');
  // A seção fica logo abaixo da barra fixa (a 8 px, partindo do topo da página, com a barra ainda não grudada) e o foco
  // vai para o título dela.
  const secao = (await caixaParada(page.locator('#questionario-secao-2')))!;
  const barra = (await caixaParada(page.locator('#barra-do-editor')))!;
  expect(Math.abs(secao.y - (barra.y + barra.height) - 8)).toBeLessThanOrEqual(2);
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('#questionario-secao-2') !== null)).toBe(true);
  // A anamnese é em páginas: a prévia foi para a página da seção.
  await expect(previa(page).getByText('Parte 3 de 6')).toBeVisible();

  await page.getByLabel('Texto da pergunta').first().fill('Treina há quantos anos?');
  await expect(previa(page).getByText('Treina há quantos anos?')).toBeVisible();

  // Rolar a página (roda do mouse sobre o editor) muda a seção marcada; no fim, a última.
  await page.waitForTimeout(600);
  await page.mouse.move(980, 600);
  const rotina = indice(page).getByRole('button', { name: /^Rotina e sono,/ });
  // Um passo por vez, esperando a rolagem parar: o `mouse.wheel` não espera, e uma leitura atrasada seguida de duas
  // rodadas juntas (1800 px) passava por cima da seção (Rotina e sono tem uns 1260 px), que nunca era lida como a atual.
  await expect.poll(async () => {
    await rodaDoMouse(page, 600);
    return rotina.getAttribute('aria-current');
  }, { timeout: 20_000, intervals: [0] }).toBe('location');
  await expect(treino).not.toHaveAttribute('aria-current', 'location');
  await page.evaluate(() => {
    let el: HTMLElement | null = document.getElementById('barra-do-editor');
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
    el!.scrollTop = el!.scrollHeight;
  });
  await expect(indice(page).getByRole('button', { name: /^Objetivos,/ })).toHaveAttribute('aria-current', 'location');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('1920 px, Inscrição: a prévia ao vivo mostra os campos fixos antes das perguntas, sem os escondidos', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'inscricao', largura: 1920 });
  await expect(previa(page).getByLabel('WhatsApp com DDD')).toBeVisible();
  await expect(previa(page).getByText('Como conheceu a consultoria?')).toHaveCount(0);
  await expect(previa(page).getByText('Já treina?')).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('1920 px, teclado: Enter no item do índice abre a seção e leva o foco ao título dela', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1920 });
  const item = indice(page).getByRole('button', { name: 'Rotina e sono, 9 perguntas' });
  await item.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Pergunta 1: Que horas costuma acordar\?/ })).toHaveAccessibleName(/, aberto$/);
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('#questionario-secao-3') !== null)).toBe(true);
});

test('1920 px, Atualização (prévia sem páginas): o índice leva a prévia até a primeira pergunta da seção, na rolagem da coluna', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'atualizacao', largura: 1920 });
  await expect(page.getByRole('heading', { name: 'Questionário de atualização', level: 1 })).toBeVisible();
  await expect(previa(page)).toBeVisible();
  await indice(page).getByRole('button', { name: 'Objetivos, 6 perguntas' }).click();
  await expect(previa(page).getByText('Qual seu objetivo principal?')).toBeInViewport();
  // A coluna rolou por dentro: o cabeçalho da prévia saiu de vista, e a prévia continua inteira na janela.
  await expect(previa(page).getByText('Prévia · como o aluno vê o rascunho', { exact: true })).not.toBeInViewport();
  const caixa = (await caixaParada(previa(page)))!;
  expect(caixa.y).toBeGreaterThanOrEqual(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// 07/12: as abas só existem abaixo de 1024 de área (1280 de janela), e o índice ali é a lista suspensa.
test('1280 px: escolher a seção na lista suspensa com a aba Prévia aberta volta para Editar e rola até a seção', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1280 });
  await page.getByRole('tab', { name: 'Prévia' }).click();
  await page.getByRole('button', { name: /^Nesta página: / }).click();
  await page.getByRole('option', { name: 'Alimentação, 10 perguntas' }).click();
  await expect(page.getByRole('tab', { name: 'Editar' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#questionario-secao-4')).toBeInViewport();
});

// 27/12: o que impede publicar aparece também na lista suspensa, não só no cartão da tela larga.
for (const largura of [390, 1280]) {
  test(`${largura} px: a lista suspensa diz qual seção tem o que corrigir`, async ({ page }) => {
    await abrirEditor(page, { qual: 'anamnese', largura });
    await page.getByRole('button', { name: /^Nesta página: / }).click();
    await page.getByRole('option', { name: /^Treino/ }).click();
    await page.getByLabel('Texto da pergunta').first().fill('');
    await page.getByRole('button', { name: /^Nesta página: / }).click();
    await expect(page.getByRole('option', { name: /A corrigir: 1 pergunta sem texto/ })).toHaveCount(1);
  });
}

/** Posição da rolagem da página (o ancestral rolável da barra do editor). */
function rolagemDaPagina(page: Page) {
  return page.evaluate(() => {
    let el: HTMLElement | null = document.getElementById('barra-do-editor');
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
    return { topo: el!.scrollTop, noFim: el!.scrollTop + el!.clientHeight >= el!.scrollHeight - 2 };
  });
}

/** Roda do mouse e espera a rolagem começar e parar (mesma posição em leituras seguidas), com o índice já redesenhado. */
async function rodaDoMouse(page: Page, dy: number) {
  const antes = await rolagemDaPagina(page);
  await page.mouse.wheel(0, dy);
  await expect.poll(async () => { const r = await rolagemDaPagina(page); return r.topo !== antes.topo || r.noFim; }).toBe(true);
  let ultimo = -1;
  await expect.poll(async () => {
    const { topo } = await rolagemDaPagina(page);
    const parou = topo === ultimo;
    ultimo = topo;
    return parou;
  }, { intervals: [100] }).toBe(true);
}

/**
 * Regra das colunas (regra "sem faixa vazia", 07/12, `colunasDoQuestionario`, que substitui os tetos de 1000 e 720 da 2ª
 * decisão): índice de 240, vãos fixos de 24 e o resto por PROPORÇÃO (formulário 1,2 para a prévia 1, prévia de no mínimo
 * 420), sem teto e sem sobra à direita. A barra vai até a borda da prévia (= a do bloco). Em Limitada o bloco (a área)
 * para em 1800, centralizado (preferência), e as colunas ocupam o bloco todo.
 * Medidas na página: área = largura da rolagem menos o recuo computado (não fixamos menu, barra de rolagem nem recuo, que
 * vira 48 a partir de 2400 de área).
 */
const EDITORES = ['atualizacao', 'anamnese', 'inscricao'] as const;
const PUBLICAR = { atualizacao: 'Publicar questionário', anamnese: 'Publicar anamnese', inscricao: 'Publicar perguntas' } as const;
const TETO = { AUTOMATICA: Number.POSITIVE_INFINITY, LIMITADA: 1800 } as const;

/** Abre um dos três editores na largura e na preferência de largura do conteúdo dadas (gravada junto com o tema). */
async function abrirNaPreferencia(page: Page, qual: (typeof EDITORES)[number], largura: number, preferencia: keyof typeof TETO) {
  await abrirEditor(page, { qual, largura, altura: 1200, larguraConteudo: preferencia });
  await expect(page.getByRole('button', { name: PUBLICAR[qual], exact: true })).toBeVisible();
}

// 1600 (~1313 de área), 1920, 2560 e 3440 caem nas três colunas. Automática: o bloco é a área, colado ao menu; Limitada:
// 1800 centralizado (a partir de ~1800 de área, 2560 e 3440). Em nenhum caso sobra faixa à direita do conjunto.
for (const largura of [1600, 1920, 2560, 3440]) {
  for (const preferencia of ['AUTOMATICA', 'LIMITADA'] as const) {
    for (const qual of EDITORES) {
      test(`${largura} px, ${preferencia}, ${qual}: colunas + vãos + margens = área (sem faixa à direita), formulário e prévia por proporção e cabeçalho com a largura do corpo`, async ({ page }) => {
        await abrirNaPreferencia(page, qual, largura, preferencia);
        await expect(previa(page)).toBeVisible();
        await expect(indice(page)).toBeVisible();
        // Medido de novo a cada tentativa: a linha assenta depois da 1ª medida (o 1º quadro é o arranjo simples).
        await expect(async () => {
          const m = await medirArea(page);
          const i = (await indice(page).boundingBox())!;
          const linha = (await indice(page).locator('xpath=..').boundingBox())!;
          const editor = (await page.locator('#questionario-instrucoes').boundingBox())!;
          const p = (await previa(page).boundingBox())!;
          const publicar = (await page.getByRole('button', { name: PUBLICAR[qual], exact: true }).boundingBox())!;
          const vaos = editor.x - (i.x + i.width) + p.x - (editor.x + editor.width);
          const direitaDasColunas = p.x + p.width;

          // O bloco: a área inteira em Automática; em Limitada, 1800 (ou a área, se menor) e centralizado.
          expect(Math.abs(m.bloco.largura - Math.min(m.area, TETO[preferencia]))).toBeLessThanOrEqual(1);
          expect(Math.abs(m.margemEsquerda - m.margemDireita)).toBeLessThanOrEqual(1);
          if (preferencia === 'AUTOMATICA') expect(m.margemEsquerda).toBeLessThanOrEqual(1);
          // A linha é o bloco: começa e termina nas mesmas bordas (cabeçalho e corpo com a mesma largura).
          expect(Math.abs(linha.x - m.bloco.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(linha.width - m.bloco.largura)).toBeLessThanOrEqual(1);
          expect(Math.abs(i.x - m.bloco.x)).toBeLessThanOrEqual(1);
          // Colunas + vãos + margens = área (a fração do `onLayout` fica no fim da linha: menos de 1 px).
          const soma = m.margemEsquerda + i.width + vaos + p.width + editor.width + (m.bloco.x + m.bloco.largura - direitaDasColunas) + m.margemDireita;
          expect(Math.abs(soma - m.area)).toBeLessThanOrEqual(1);
          // As colunas chegam ao fim do bloco: só a fração do `onLayout` (a regra pura diz quanto) fica à direita.
          const esperado = colunasDoQuestionario(m.bloco.largura, 'tres');
          expect(Math.abs(m.bloco.x + m.bloco.largura - direitaDasColunas - esperado.sobra)).toBeLessThanOrEqual(1.5);
          expect(m.bloco.x + m.bloco.largura - direitaDasColunas).toBeLessThanOrEqual(1.5);
          // O botão Publicar (barra) termina onde termina a prévia.
          expect(Math.abs(publicar.x + publicar.width - direitaDasColunas)).toBeLessThanOrEqual(2);
          // Larguras: índice 240, vãos 24, prévia de 420 a 720 e formulário na proporção de 1,2 para 1 (ou com o resto, na prévia de 720).
          expect(Math.round(i.width)).toBe(240);
          expect(Math.round(vaos)).toBe(48);
          expect(p.width).toBeGreaterThanOrEqual(419);
          expect(editor.width / p.width).toBeGreaterThan(1.1);
          // 08/12: a prévia para em 720 (a largura do conteúdo dela); daí em diante o que sobra vai para o formulário.
          expect(p.width).toBeLessThanOrEqual(721);
          if (p.width < 719) expect(editor.width / p.width).toBeLessThan(1.3);
          expect(Math.abs(editor.width - esperado.editor)).toBeLessThanOrEqual(1.5);
          expect(Math.abs(p.width - esperado.previa)).toBeLessThanOrEqual(1.5);
        }).toPass({ timeout: 5_000 });
      });
    }
  }
}

// 07/12 (regra "sem faixa vazia"): em 3440 o conjunto ocupa a área toda, sem faixa à direita; a barra vai até a borda da
// prévia e o Publicar termina nela. 08/12: a prévia para em 720, a largura do conteúdo dela (coluna mais larga deixava uma
// faixa vazia de cada lado da prévia), o formulário leva o resto e as perguntas da seção ficam em 3 colunas.
test('3440 px, Automática: a prévia fica em 720, o formulário leva o resto com as perguntas em colunas e nada sobra à direita', async ({ page }) => {
  await abrirNaPreferencia(page, 'anamnese', 3440, 'AUTOMATICA');
  await expect(previa(page)).toBeVisible();
  await expect(async () => {
    const m = await medirArea(page);
    const i = (await indice(page).boundingBox())!;
    const p = (await previa(page).boundingBox())!;
    const editor = (await page.locator('#questionario-instrucoes').boundingBox())!;
    const barra = (await page.locator('#barra-do-editor').boundingBox())!;
    const publicar = (await page.getByRole('button', { name: PUBLICAR.anamnese, exact: true }).boundingBox())!;
    expect(Math.abs(m.bloco.largura - m.area)).toBeLessThanOrEqual(1);
    expect(m.margemEsquerda).toBeLessThanOrEqual(1);
    expect(Math.abs(i.x - m.bloco.x)).toBeLessThanOrEqual(1);
    // O formulário passa de 2000 e a prévia fica em 720; o conteúdo da prévia ocupa a coluna dela (sem faixa dos lados).
    expect(editor.width).toBeGreaterThan(2000);
    expect(Math.round(p.width)).toBe(720);
    const cartaoDaPrevia = (await previa(page).getByTestId('cartao').first().boundingBox())!;
    expect(cartaoDaPrevia.x - p.x).toBeLessThanOrEqual(1);
    expect(Math.abs(cartaoDaPrevia.width - p.width)).toBeLessThanOrEqual(1);
    // As perguntas da 1ª seção lado a lado: a 2ª começa à direita da 1ª, na mesma altura.
    const perguntas = page.locator('[id^="questionario-pergunta-"]');
    const [p1, p2] = [(await perguntas.nth(0).boundingBox())!, (await perguntas.nth(1).boundingBox())!];
    expect(p2.x).toBeGreaterThan(p1.x + p1.width);
    expect(Math.abs(p2.y - p1.y)).toBeLessThanOrEqual(1);
    // A prévia termina onde o bloco termina.
    expect(m.bloco.x + m.bloco.largura - (p.x + p.width)).toBeLessThanOrEqual(1.5);
    // A barra vai até a borda da prévia e o Publicar fica nela.
    expect(Math.abs(publicar.x + publicar.width - (p.x + p.width))).toBeLessThanOrEqual(2);
    expect(barra.x + barra.width).toBeGreaterThanOrEqual(p.x + p.width - 1);
  }).toPass({ timeout: 5_000 });
});

/** Rascunho com 24 seções curtas: a lista do índice passa da altura da janela e tem de rolar por dentro. */
const MUITAS_SECOES: ConteudoQuestionario = {
  formato: 2, instrucoes: [],
  secoes: Array.from({ length: 24 }, (_, i) => ({
    uid: `muitas${i}`, titulo: `Seção longa ${i + 1}`,
    perguntas: [{ id: `muitas${i}p0`, tipo: 'TEXTO' as const, rotulo: `Pergunta da seção ${i + 1}`, obrigatoria: false }],
  })),
};

/** Caixa do índice e do resumo dele (no fim do cartão), com a altura da janela e se a lista rola por dentro. */
function medirIndice(page: Page) {
  return indice(page).evaluate((nav) => {
    const caixa = nav.getBoundingClientRect();
    // O fim do rodapé: a situação vem logo abaixo do resumo (sem problemas para publicar, é a última linha do cartão).
    const resumo = nav.querySelector('[data-testid="situacao-do-questionario"]')!.getBoundingClientRect();
    const lista = [...nav.querySelectorAll<HTMLElement>('*')].find((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1);
    return { topo: caixa.top, base: caixa.bottom, altura: caixa.height, resumoBase: resumo.bottom, janela: window.innerHeight, listaRola: !!lista };
  });
}

// Correções do lote de 30/11: o cartão "Nesta página" não estica até a base (vão sob o último item) nem passa da janela com
// a página no topo (o Resumo saía cortado). Com pouco conteúdo, a altura do conteúdo; com muito, a lista rola por dentro.
test('1920 px: o índice tem a altura do conteúdo (mais baixo que a prévia) e cabe na janela, com o resumo à vista', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1920 });
  await expect(previa(page)).toBeVisible();
  await expect(indice(page).getByTestId('cartao')).toHaveCount(1);
  await expect(async () => {
    const m = await medirIndice(page);
    const p = (await previa(page).boundingBox())!;
    expect(Math.abs(m.topo - p.y)).toBeLessThanOrEqual(1);
    expect(m.altura).toBeLessThan(p.height - 100);
    expect(m.base).toBeLessThanOrEqual(m.janela);
    expect(m.resumoBase).toBeLessThanOrEqual(m.janela);
    expect(m.listaRola).toBe(false);
  }).toPass({ timeout: 5_000 });
  // Sem vão sob o último item: o cartão termina logo depois do rodapé (a situação e os 16 px de respiro).
  const { base, resumoBase } = await medirIndice(page);
  expect(base - resumoBase).toBeLessThanOrEqual(24);
});

// 1600 × 768 é a janela baixa (07/12: em 1366, ~1079 de área, o índice é a lista suspensa e não há cartão).
for (const largura of [1600, 1920, 2560, 3440]) {
  test(`${largura} px, muitas seções: o índice cabe na janela no topo da página e depois de rolar; a lista rola por dentro`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'anamnese', largura, altura: largura === 1600 ? 768 : 1080, rascunho: MUITAS_SECOES });
    await expect(indice(page)).toBeVisible();
    await expect(indice(page).getByTestId('resumo-do-questionario')).toBeInViewport();
    await expect(async () => {
      const m = await medirIndice(page);
      expect(m.base).toBeLessThanOrEqual(m.janela);
      expect(m.resumoBase).toBeLessThanOrEqual(m.janela);
      expect(m.listaRola).toBe(true);
    }).toPass({ timeout: 5_000 });
    // Depois de rolar a página, grudado abaixo da barra: continua inteiro na janela, com 16 px de respiro embaixo.
    await page.evaluate(() => {
      let el: HTMLElement | null = document.getElementById('barra-do-editor');
      while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
      el!.scrollTop = 1500;
    });
    await expect(async () => {
      const m = await medirIndice(page);
      const barra = (await page.locator('#barra-do-editor').boundingBox())!;
      expect(m.topo).toBeGreaterThanOrEqual(barra.y + barra.height);
      expect(Math.abs(m.base - (m.janela - 16))).toBeLessThanOrEqual(2);
    }).toPass({ timeout: 5_000 });
    await expect(indice(page).getByTestId('resumo-do-questionario')).toBeInViewport();
    // O último item, rolado dentro da lista, leva até a seção.
    const ultimo = indice(page).getByRole('button', { name: /^Seção longa 24,/ });
    await ultimo.scrollIntoViewIfNeeded();
    await ultimo.click();
    await expect(ultimo).toHaveAttribute('aria-current', 'location');
    await expect(page.locator('#questionario-secao-23')).toBeInViewport();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('1920 px: o índice traz o resumo, a situação e os problemas, e o link do problema leva até a pergunta', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'anamnese', largura: 1920 });
  // 14/12: o resumo virou cartões (Seções, Perguntas, Obrigatórias) e a situação, o selo da publicação (os três estados em
  // `editor-questionario-resumo.spec.ts`).
  for (const n of ['Seções: 6', 'Perguntas: 57', 'Obrigatórias: 21']) await expect(indice(page).getByTestId('resumo-do-questionario').getByLabel(n, { exact: true })).toBeVisible();
  await expect(indice(page).getByTestId('situacao-do-questionario').getByText('Publicado · v1', { exact: true })).toBeVisible();
  await expect(indice(page).getByRole('link', { name: /pergunta sem texto/ })).toHaveCount(0);
  // Apagar o texto de uma pergunta vira problema ao vivo, com o link.
  await indice(page).getByRole('button', { name: 'Treino, 10 perguntas' }).click();
  await page.getByLabel('Texto da pergunta').first().fill('');
  const link = indice(page).getByRole('link', { name: '1 pergunta sem texto. Ir até o problema' });
  await expect(link).toBeVisible();
  // A seção diz em texto o que corrigir (não só uma cor), também no nome do item, com a posição dela entre as seções.
  const treino = indice(page).getByRole('button', { name: /^Treino, 10 perguntas.*, a corrigir: 1 pergunta sem texto, seção 3 de 6$/ });
  await expect(treino.getByText('1 pergunta sem texto', { exact: true })).toBeVisible();
  await expect(indice(page).getByText('Seção 3 de 6', { exact: true })).toBeVisible();
  await indice(page).getByRole('button', { name: 'Instruções' }).click();
  await link.click();
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[id^="questionario-pergunta-"]') !== null)).toBe(true);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('1920 px, Inscrição: "Seu contato" com os campos fixos antes das seções leva a prévia até eles', async ({ page }) => {
  // Rascunho longo (o da anamnese), para a última seção levar a prévia para longe dos campos fixos.
  const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'inscricao', largura: 1920, rascunho: ANAMNESE });
  // O fixture esconde só a Origem: o cartão "Seu contato" tem Nome, WhatsApp, E-mail e Instagram.
  const contato = indice(page).getByRole('button', { name: 'Seu contato, 4 campos fixos' });
  await expect(contato).toBeVisible();
  // Antes, a última seção: a prévia rola para longe dos campos fixos, e "Seu contato" precisa trazê-los de volta.
  await indice(page).getByRole('button', { name: /, seção \d+ de \d+$/ }).last().click();
  await expect(previa(page).getByLabel('WhatsApp com DDD')).not.toBeInViewport();
  await contato.click();
  await expect(previa(page).getByLabel('WhatsApp com DDD')).toBeInViewport();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Capturas (só com `E2E_CAPTURAS`, fora do git): o editor nas quatro larguras e nos dois temas.
const CAPTURAS = process.env.E2E_CAPTURAS;
for (const largura of [1600, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`captura ${largura} px, ${tema.toLowerCase()}`, async ({ page }) => {
      test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
      await abrirEditor(page, { qual: 'anamnese', largura, altura: largura === 1600 ? 768 : 1080, tema });
      await expect(indice(page)).toBeVisible();
      await expect(previa(page)).toBeVisible();
      await expect(indice(page).getByTestId('resumo-do-questionario')).toBeInViewport();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${CAPTURAS}/editor-questionario-${largura}-${tema.toLowerCase()}.png` });
    });
  }
}
