import { expect, test, type Page } from '@playwright/test';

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
 * Regra das colunas (Gustavo, 28/11; sem teto desde o lote de 30/11; `colunasComPrevia`): índice de 260, vãos fixos de 24,
 * o editor cresce primeiro até 1400, depois a prévia de 440 a 720, e o que passar disso volta ao editor. Em Automática o
 * bloco (cabeçalho, barra e linha) é a área inteira, sem margem; em Limitada para em 1800, com margem IGUAL dos dois lados.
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

// 1600 cai no índice + editor (área < 1440); 1920, 2560 e 3440 nas três colunas. 2560 com o menu aberto: ~2273 de área
// (editor 1400, prévia ~565 em Automática; 1800 centralizado em Limitada); 3440 passa dos máximos e o editor fica com o resto.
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
          // Larguras: índice 260, vãos 24 e prévia de 440 a 720, que só cresce com o editor em 1400 ou mais.
          expect(Math.round(i.width)).toBe(260);
          expect(Math.round(vaos)).toBe(tres ? 48 : 24);
          if (p) {
            expect(p.width).toBeGreaterThanOrEqual(439);
            expect(p.width).toBeLessThanOrEqual(721);
            if (p.width > 441) expect(Math.round(editor.width)).toBeGreaterThanOrEqual(1400);
            if (editor.width > 1401) expect(Math.round(p.width)).toBe(720);
          }
          // Automática não tem margem nenhuma; Limitada, só com o teto de 1800.
          if (preferencia === 'AUTOMATICA') expect(m.margemEsquerda).toBeLessThanOrEqual(1);
          if (preferencia === 'LIMITADA' && p && m.area >= 1800) expect([Math.round(editor.width), Math.round(p.width)]).toEqual([1052, 440]);
        }).toPass({ timeout: 5_000 });
      });
    }
  }
}

test('3440 px, Automática: sem teto, o editor fica com o que passa dos máximos e a prévia em 720, sem margem', async ({ page }) => {
  await abrirNaPreferencia(page, 'anamnese', 3440, 'AUTOMATICA');
  await expect(previa(page)).toBeVisible();
  await expect(async () => {
    const m = await medirArea(page);
    const p = (await previa(page).boundingBox())!;
    const editor = (await page.locator('#questionario-instrucoes').boundingBox())!;
    expect(Math.abs(m.bloco.largura - m.area)).toBeLessThanOrEqual(1);
    expect(Math.round(p.width)).toBe(720);
    expect(Math.abs(editor.width - (Math.floor(m.bloco.largura) - 260 - 48 - 720))).toBeLessThanOrEqual(1);
    expect(m.margemEsquerda).toBeLessThanOrEqual(1);
    expect(Math.abs(m.bloco.x + m.bloco.largura - (p.x + p.width))).toBeLessThan(1.5);
  }).toPass({ timeout: 5_000 });
});

test('1920 px: o índice é um cartão com a altura da área visível e termina junto com a prévia', async ({ page }) => {
  await abrirEditor(page, { qual: 'anamnese', largura: 1920 });
  await expect(previa(page)).toBeVisible();
  await expect(indice(page).getByTestId('cartao')).toHaveCount(1);
  await indice(page).getByRole('button', { name: /^Alimentação, 10 perguntas/ }).click();
  await expect(async () => {
    const i = (await indice(page).boundingBox())!;
    const p = (await previa(page).boundingBox())!;
    expect(Math.abs(i.y - p.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(i.height - p.height)).toBeLessThanOrEqual(1);
    // A base fica a 16 px da base da janela (o respiro do `useFixoAbaixoDaBarra`).
    expect(Math.abs(i.y + i.height - (page.viewportSize()!.height - 16))).toBeLessThanOrEqual(2);
  }).toPass({ timeout: 5_000 });
});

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
