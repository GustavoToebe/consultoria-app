import { expect, test, type Page } from '@playwright/test';

import type { ConteudoQuestionario } from '../src/api/tipos';
import { abrirEditor, ANAMNESE, medirArea } from './editor-questionario.dados';

/**
 * Editor de questionário em tela larga (`docs/design-e-front.md` 4.10, "editor com índice e prévia ao vivo"). A medida
 * é a da área do editor (janela menos o menu de 240 px, o recuo e a barra de rolagem): 1280 de janela fica abaixo de
 * 1000 de área (só o editor), 1536 (notebook a 125%) cai no índice + editor e 1920 e 3440 nas três colunas. Só dados fictícios.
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
  const nome = (await page.getByLabel('Nome do questionário').boundingBox())!;
  const barra = (await page.locator('#barra-do-editor').boundingBox())!;
  // Menu de 240 + recuo de 16 (+ o recuo do cartão): nada de faixa vazia à esquerda.
  expect(nome.x).toBeLessThan(240 + 16 + 40);
  expect(barra.x).toBeLessThanOrEqual(241);
  expect(barra.x + barra.width).toBeGreaterThan(1280 - 40);
});

test('1536 px: índice à esquerda e as abas continuam; sem prévia ao lado', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1536 });
  await expect(indice(page)).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Prévia' })).toBeVisible();
  await expect(previa(page)).toHaveCount(0);
  await expect(indice(page).getByRole('button', { name: 'Histórico de saúde, 12 perguntas' })).toBeVisible();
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
  const secao = (await page.locator('#questionario-secao-2').boundingBox())!;
  const barra = (await page.locator('#barra-do-editor').boundingBox())!;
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
  const caixa = (await previa(page).boundingBox())!;
  expect(caixa.y).toBeGreaterThanOrEqual(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('1536 px: tocar no índice com a aba Prévia aberta volta para Editar e rola até a seção', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1536 });
  await page.getByRole('tab', { name: 'Prévia' }).click();
  await indice(page).getByRole('button', { name: 'Alimentação, 10 perguntas' }).click();
  await expect(page.getByRole('tab', { name: 'Editar' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#questionario-secao-4')).toBeInViewport();
});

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
 * Regra das colunas (Gustavo, 28/11; correções do lote de 30/11, `colunasDoQuestionario`): índice de 260, vãos fixos de 24,
 * o editor cresce primeiro até 1100 (antes ia a 1400 e, em 3440, ficava com tudo: campos de ~2000 px), depois a prévia de
 * 440 a 720. Em Automática o bloco (cabeçalho, barra e linha) para na soma dos máximos (2128) e a sobra vira margem IGUAL
 * dos dois lados; em Limitada para em 1800, também com margem igual.
 * Medidas na página: área = largura da rolagem menos o recuo computado (não fixamos menu, barra de rolagem nem recuo, que
 * vira 48 a partir de 2400 de área).
 */
const EDITORES = ['atualizacao', 'anamnese', 'inscricao'] as const;
const PUBLICAR = { atualizacao: 'Publicar questionário', anamnese: 'Publicar anamnese', inscricao: 'Publicar perguntas' } as const;
const TETO = { AUTOMATICA: 2128, LIMITADA: 1800 } as const;

/** Abre um dos três editores na largura e na preferência de largura do conteúdo dadas (gravada junto com o tema). */
async function abrirNaPreferencia(page: Page, qual: (typeof EDITORES)[number], largura: number, preferencia: keyof typeof TETO) {
  await abrirEditor(page, { qual, largura, altura: 1200, larguraConteudo: preferencia });
  await expect(page.getByRole('button', { name: PUBLICAR[qual], exact: true })).toBeVisible();
}

// 1600 cai no índice + editor (área < 1440); 1920, 2560 e 3440 nas três colunas. 2560 com o menu aberto: ~2273 de área
// (bloco de 2128: editor 1100 e prévia 720, com margem igual em Automática; 1800 centralizado em Limitada).
for (const largura of [1600, 1920, 2560, 3440]) {
  for (const preferencia of ['AUTOMATICA', 'LIMITADA'] as const) {
    for (const qual of EDITORES) {
      test(`${largura} px, ${preferencia}, ${qual}: colunas + vãos + margens = área, margens iguais e cabeçalho com a largura do corpo`, async ({ page }) => {
        await abrirNaPreferencia(page, qual, largura, preferencia);
        const tres = largura >= 1920;
        if (tres) await expect(previa(page)).toBeVisible();
        else await expect(indice(page)).toBeVisible();
        // Medido de novo a cada tentativa: a linha assenta depois da 1ª medida (o 1º quadro é o arranjo simples).
        await expect(async () => {
          const m = await medirArea(page);
          const i = (await indice(page).boundingBox())!;
          const linha = (await indice(page).locator('xpath=..').boundingBox())!;
          const editor = (await page.locator('#questionario-instrucoes').boundingBox())!;
          const p = tres ? (await previa(page).boundingBox())! : null;
          const publicar = (await page.getByRole('button', { name: PUBLICAR[qual], exact: true }).boundingBox())!;
          const vaos = editor.x - (i.x + i.width) + (p ? p.x - (editor.x + editor.width) : 0);
          const direitaDasColunas = p ? p.x + p.width : editor.x + editor.width;

          // O bloco: no teto da preferência (ou a área toda, se menor) e centralizado.
          expect(Math.abs(m.bloco.largura - Math.min(m.area, TETO[preferencia]))).toBeLessThanOrEqual(1);
          expect(Math.abs(m.margemEsquerda - m.margemDireita)).toBeLessThanOrEqual(1);
          // A linha é o bloco: começa e termina nas mesmas bordas (cabeçalho e corpo com a mesma largura).
          expect(Math.abs(linha.x - m.bloco.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(linha.width - m.bloco.largura)).toBeLessThanOrEqual(1);
          expect(Math.abs(i.x - m.bloco.x)).toBeLessThanOrEqual(1);
          // Colunas + vãos + margens = área (a fração do `onLayout` fica no fim da linha: menos de 1 px).
          const soma = m.margemEsquerda + i.width + vaos + (p ? p.width : 0) + editor.width + (m.bloco.x + m.bloco.largura - direitaDasColunas) + m.margemDireita;
          expect(Math.abs(soma - m.area)).toBeLessThanOrEqual(1);
          expect(m.bloco.x + m.bloco.largura - direitaDasColunas).toBeLessThan(1.5);
          // O botão Publicar (barra) termina onde terminam as colunas.
          expect(Math.abs(publicar.x + publicar.width - direitaDasColunas)).toBeLessThanOrEqual(2);
          // Larguras: índice 260, vãos 24 e prévia de 440 a 720, que só cresce com o editor no teto de 1100; o editor nunca passa dele.
          expect(Math.round(i.width)).toBe(260);
          expect(Math.round(vaos)).toBe(tres ? 48 : 24);
          if (p) {
            expect(p.width).toBeGreaterThanOrEqual(439);
            expect(p.width).toBeLessThanOrEqual(721);
            expect(editor.width).toBeLessThanOrEqual(1101);
            if (p.width > 441) expect(Math.round(editor.width)).toBe(1100);
          }
          // Automática só tem margem quando a área passa do bloco de 2128; Limitada, só com o teto de 1800.
          if (preferencia === 'AUTOMATICA' && m.area <= TETO.AUTOMATICA) expect(m.margemEsquerda).toBeLessThanOrEqual(1);
          if (preferencia === 'AUTOMATICA' && m.area > TETO.AUTOMATICA + 1) expect(m.margemEsquerda).toBeGreaterThan(1);
          if (preferencia === 'LIMITADA' && p && m.area >= 1800) expect([Math.round(editor.width), Math.round(p.width)]).toEqual([1052, 440]);
        }).toPass({ timeout: 5_000 });
      });
    }
  }
}

test('3440 px, Automática: o editor para em 1100 e a prévia em 720; a sobra vira margem igual, os campos não esticam', async ({ page }) => {
  await abrirNaPreferencia(page, 'anamnese', 3440, 'AUTOMATICA');
  await expect(previa(page)).toBeVisible();
  await expect(async () => {
    const m = await medirArea(page);
    const p = (await previa(page).boundingBox())!;
    const editor = (await page.locator('#questionario-instrucoes').boundingBox())!;
    expect(Math.abs(m.bloco.largura - 2128)).toBeLessThanOrEqual(1);
    expect(Math.round(p.width)).toBe(720);
    expect(Math.round(editor.width)).toBe(1100);
    expect(m.margemEsquerda).toBeGreaterThan(400);
    expect(Math.abs(m.margemEsquerda - m.margemDireita)).toBeLessThanOrEqual(1);
    expect(Math.abs(m.bloco.x + m.bloco.largura - (p.x + p.width))).toBeLessThan(1.5);
    // Os campos ficam na largura do editor (antes ~2000 px) e as setas e a lixeira da seção, perto do título dela.
    expect((await page.getByLabel('Nome do questionário').boundingBox())!.width).toBeLessThanOrEqual(1100);
    expect((await page.getByRole('textbox', { name: 'Instrução 1' }).boundingBox())!.width).toBeLessThanOrEqual(1100);
    const secao = page.locator('#questionario-secao-0');
    const titulo = (await secao.getByText('Dados pessoais', { exact: true }).first().boundingBox())!;
    const lixeira = (await secao.getByRole('button', { name: /^Remover a seção/ }).first().boundingBox())!;
    expect(lixeira.x + lixeira.width - titulo.x).toBeLessThanOrEqual(1100);
    const pergunta = (await secao.getByText('Como prefere ser chamado?', { exact: true }).first().boundingBox())!;
    const lixeiraDaPergunta = (await secao.getByRole('button', { name: 'Remover a pergunta 1', exact: true }).boundingBox())!;
    expect(lixeiraDaPergunta.x + lixeiraDaPergunta.width - pergunta.x).toBeLessThanOrEqual(1100);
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

for (const largura of [1366, 1920, 2560, 3440]) {
  test(`${largura} px, muitas seções: o índice cabe na janela no topo da página e depois de rolar; a lista rola por dentro`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'anamnese', largura, altura: largura === 1366 ? 768 : 1080, rascunho: MUITAS_SECOES });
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
  await expect(indice(page).getByTestId('resumo-do-questionario')).toHaveText(/^\d+ perguntas · \d+ seções · (\d+ obrigatórias?|nenhuma obrigatória)$/);
  await expect(indice(page).getByTestId('situacao-do-questionario')).toHaveText(/^(Publicado v\d+ · (rascunho com alterações|sem alterações)|Ainda não publicado)$/);
  await expect(indice(page).getByRole('link', { name: /pergunta sem texto/ })).toHaveCount(0);
  // Apagar o texto de uma pergunta vira problema ao vivo, com o link.
  await indice(page).getByRole('button', { name: 'Treino, 10 perguntas' }).click();
  await page.getByLabel('Texto da pergunta').first().fill('');
  const link = indice(page).getByRole('link', { name: '1 pergunta sem texto. Ir até o problema' });
  await expect(link).toBeVisible();
  // A seção ganha a bolinha da pendência, dita também no nome do item.
  await expect(indice(page).getByRole('button', { name: /^Treino, 10 perguntas.*, pendente para publicar: 1 pergunta sem texto$/ })).toBeVisible();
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
  await indice(page).getByRole('button', { name: /, (\d+ perguntas?|Sem pergunta)( · \d+ obrigatórias?)?$/ }).last().click();
  await expect(previa(page).getByLabel('WhatsApp com DDD')).not.toBeInViewport();
  await contato.click();
  await expect(previa(page).getByLabel('WhatsApp com DDD')).toBeInViewport();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Capturas (só com `E2E_CAPTURAS`, fora do git): o editor nas quatro larguras e nos dois temas.
const CAPTURAS = process.env.E2E_CAPTURAS;
for (const largura of [1366, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`captura ${largura} px, ${tema.toLowerCase()}`, async ({ page }) => {
      test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
      await abrirEditor(page, { qual: 'anamnese', largura, altura: largura === 1366 ? 768 : 1080, tema });
      await expect(indice(page)).toBeVisible();
      if (largura >= 1920) await expect(previa(page)).toBeVisible();
      await expect(indice(page).getByTestId('resumo-do-questionario')).toBeInViewport();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${CAPTURAS}/editor-questionario-${largura}-${tema.toLowerCase()}.png` });
    });
  }
}
