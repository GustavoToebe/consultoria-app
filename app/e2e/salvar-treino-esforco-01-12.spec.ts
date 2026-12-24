import { expect, test, type Page } from '@playwright/test';

import type { RegistroSessaoConcluidaEnvio, SessoesConcluidasResponse } from '../src/api/tipos';
import { fazerSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Esforço da sessão no deslizante e "Resultado" inconfundível (rodada 2 do APK, 01/12, item 4). O esforço enviado na
 * conclusão é o mesmo inteiro de 0 a 10 (ou `null`) dos antigos botões: o contrato da API não muda. Treino fictício,
 * segunda 19/10/2026, 12:00 (Brasília). Item 6: "Adicionar foto ou vídeo" em blocos iguais numa linha, com o contador e o
 * × de tirar a miniatura.
 */
type Tema = 'CLARO' | 'ESCURO';
const CONCLUIDO = /\/aluno\/sessao\/sx\/concluido\?data=2026-10-19$/;
/** Metade do botão do deslizante (`ui/EscalaDeNota`): o centro do botão anda entre essa margem e a largura menos ela. */
const MARGEM = 14;

async function abrir(page: Page, largura: number, tema: Tema, fotos = false) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  const conclusoes: RegistroSessaoConcluidaEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 1)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'POST /aluno/sessoes-concluidas': (p, route) => {
      const lote = (p.corpo as { registros: RegistroSessaoConcluidaEnvio[] }).registros;
      conclusoes.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: fotos, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
  });
  // D1 (21/12): concluir pede pelo menos uma série marcada.
  await page.goto('/aluno/sessao/sx/sxe1?data=2026-10-19');
  await fazerSerie(page, 1);
  await expect(page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ })).toBeChecked();
  await page.goto('/aluno/sessao/sx?data=2026-10-19');
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Salvar treino' })).toBeVisible();
  return { ...api, conclusoes };
}

const deslizante = (page: Page) => page.getByRole('slider', { name: /^Esforço da sessão/ });
const limpar = (page: Page) => page.getByRole('button', { name: 'Limpar esforço da sessão' });
const nota = (page: Page, n: number) => expect(deslizante(page)).toHaveAttribute('aria-valuenow', String(n));

/** Ponto da faixa (coordenadas da página) que corresponde à nota `n` de 0 a 10. */
async function pontoDa(page: Page, n: number) {
  await deslizante(page).scrollIntoViewIfNeeded();
  // As marcas só são desenhadas depois de a faixa medir a largura; antes disso o toque não vale nota nenhuma.
  await expect(deslizante(page).locator(':scope > div').first()).toBeAttached();
  const caixa = (await caixaParada(deslizante(page)))!;
  return { x: caixa.x + MARGEM + ((caixa.width - 2 * MARGEM) * n) / 10, y: caixa.y + caixa.height / 2 };
}

/** Com uma série só não dá para estimar a duração: preenche o início e a duração para poder salvar. */
async function salvar(page: Page) {
  await page.getByRole('textbox', { name: 'Hora do início', exact: true }).fill('11:15');
  await page.getByRole('textbox', { name: 'Duração', exact: true }).fill('40');
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();
  await expect(page).toHaveURL(CONCLUIDO);
}

for (const [largura, tema] of [[390, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`esforço: toque, arraste, teclado e Limpar; o número enviado é o inteiro escolhido (${largura}px, ${tema})`, async ({ page }) => {
    const api = await abrir(page, largura, tema);
    // Sem tocar: sem nota, sem "Limpar", as pontas escritas.
    await expect(deslizante(page)).toHaveAttribute('aria-valuetext', 'sem nota');
    await expect(deslizante(page)).toHaveAttribute('aria-valuemin', '0');
    await expect(deslizante(page)).toHaveAttribute('aria-valuemax', '10');
    await expect(page.getByText('Toque para dar a nota', { exact: true })).toBeVisible();
    await expect(page.getByText('0 = muito leve', { exact: true })).toBeVisible();
    await expect(page.getByText('10 = máximo', { exact: true })).toBeVisible();
    await expect(limpar(page)).toHaveCount(0);

    // Toque num ponto da faixa.
    const sete = await pontoDa(page, 7);
    await page.mouse.click(sete.x, sete.y);
    await nota(page, 7);
    await expect(deslizante(page)).toHaveAttribute('aria-valuetext', '7');

    // Arraste de 2 até 9.
    const dois = await pontoDa(page, 2);
    const nove = await pontoDa(page, 9);
    await page.mouse.move(dois.x, dois.y);
    await page.mouse.down();
    await page.mouse.move(nove.x, nove.y, { steps: 12 });
    await page.mouse.up();
    await nota(page, 9);

    // Teclado: End, setas, Home, PageUp.
    await deslizante(page).focus();
    await deslizante(page).press('End');
    await nota(page, 10);
    await deslizante(page).press('ArrowRight');
    await nota(page, 10);
    await deslizante(page).press('ArrowLeft');
    await nota(page, 9);
    await deslizante(page).press('Home');
    await nota(page, 0);
    await deslizante(page).press('PageUp');
    await nota(page, 2);
    await deslizante(page).press('ArrowUp');
    await nota(page, 3);

    // Limpar volta a ficar sem nota e devolve o foco à faixa; escolher de novo.
    await limpar(page).click();
    await expect(deslizante(page)).toHaveAttribute('aria-valuetext', 'sem nota');
    await expect(deslizante(page)).toBeFocused();
    await deslizante(page).press('End');
    await deslizante(page).press('ArrowLeft');
    await deslizante(page).press('ArrowLeft');
    await nota(page, 8);

    // "Resultado": a escolha muda e só uma fica marcada.
    const tudo = page.getByRole('radio', { name: 'Fiz tudo', exact: true });
    const parte = page.getByRole('radio', { name: 'Fiz em parte', exact: true });
    await tudo.click();
    await expect(tudo).toHaveAttribute('aria-checked', 'true');
    await expect(parte).toHaveAttribute('aria-checked', 'false');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await salvar(page);
    await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
    expect(api.conclusoes[0]).toMatchObject({ esforco: 8, resultado: 'COMPLETA' });
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('esforço opcional: sem tocar, a conclusão vai sem esforço; "Fiz em parte" escolhido (390px)', async ({ page }) => {
  const api = await abrir(page, 390, 'CLARO');
  const parte = page.getByRole('radio', { name: 'Fiz em parte', exact: true });
  await page.getByRole('radio', { name: 'Fiz tudo', exact: true }).click();
  await parte.click();
  await expect(parte).toHaveAttribute('aria-checked', 'true');
  await salvar(page);
  await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
  expect(api.conclusoes[0]).toMatchObject({ esforco: null, resultado: 'PARCIAL' });
  expect(api.errosDaPagina).toEqual([]);
});

test('esforço limpo depois de escolhido também vai como null (390px)', async ({ page }) => {
  const api = await abrir(page, 390, 'ESCURO');
  const ponto = await pontoDa(page, 5);
  await page.mouse.click(ponto.x, ponto.y);
  await nota(page, 5);
  await limpar(page).click();
  await salvar(page);
  await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
  expect(api.conclusoes[0]).toMatchObject({ esforco: null });
});

/** PNG de 1 × 1 px (a tela reduz e reencoda em JPEG). */
const FOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

for (const largura of [360, 390]) {
  test(`mídia: Galeria e Vídeo em blocos iguais numa linha, contador e × para tirar a foto (${largura}px)`, async ({ page }) => {
    await abrir(page, largura, 'CLARO', true);
    const galeria = page.getByRole('button', { name: 'Galeria: escolher fotos', exact: true });
    const video = page.getByRole('button', { name: 'Vídeo: escolher vídeo de até 30 segundos', exact: true });
    // A câmera só existe no celular (no navegador não há captura de foto).
    await expect(page.getByRole('button', { name: /^Câmera/ })).toHaveCount(0);
    await expect(page.getByText('Só você e seu treinador veem.', { exact: true })).toBeVisible();
    const [a, b] = [(await caixaParada(galeria))!, (await caixaParada(video))!];
    expect(Math.abs(a.y - b.y)).toBeLessThan(1);
    expect(Math.abs(a.width - b.width)).toBeLessThan(1);
    expect(Math.abs(a.height - b.height)).toBeLessThan(1);
    expect(a.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByLabel('0 de 4 fotos, 0 de 1 vídeo de até 30 segundos', { exact: true })).toHaveText('0/4 fotos · 0/1 vídeo de até 30 s');

    const seletor = page.waitForEvent('filechooser');
    await galeria.click();
    await (await seletor).setFiles([{ name: 'a.png', mimeType: 'image/png', buffer: FOTO }, { name: 'b.png', mimeType: 'image/png', buffer: FOTO }]);
    await expect(page.getByRole('img', { name: 'Foto 2' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByLabel('2 de 4 fotos, 0 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Tirar foto 1', exact: true }).click();
    await expect(page.getByRole('img', { name: 'Foto 2' })).toHaveCount(0);
    await expect(page.getByLabel('1 de 4 fotos, 0 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
