import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { DiaDeTreino, RegistroCardio } from '../src/api/tipos';
import { fixarHoje, sessaoComCardio, sessaoDeAlunoComTreino } from './aluno';
import { ALUNO, erroApi, json, simularApi, type RespostasApi } from './api-falsa';

/**
 * Imagem do cardio para compartilhar (docs/planos/cardio-registro-e-imagem.md, C1-07): os dois layouts, sem distância, o dia
 * com treino e vários cardios, o PNG transparente de verdade e os caminhos até a tela (Histórico e o "Salvou").
 * Dados fictícios. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
const HOJE = '2026-10-19';
const ID = 'c0000000-0000-4000-8000-000000000001';
const IMAGEM = `/aluno/cardio/imagem?data=${HOJE}&id=${ID}`;
const VERSAO = 't0000000-0000-4000-8000-000000000002';

const gravado = (extra: Partial<RegistroCardio> = {}): RegistroCardio => ({
  id: ID, data: HOJE, tipo: 'CORRIDA_AO_AR_LIVRE', planoVersaoId: null, sessaoUid: null, exercicioUid: null, serieUid: null, exercicioId: null,
  duracaoSeg: 1800, distanciaM: 5230, inclinacao: null, nivel: null, andares: null, batimentoMedio: 157, calorias: 4321, esforco: 9, removido: false,
  alteradoNoAparelhoEm: '2026-10-19T12:00:00.000Z', ...extra,
});
const DIA_CHEIO = [
  gravado(),
  gravado({ id: 'c0000000-0000-4000-8000-000000000002', tipo: 'BIKE', duracaoSeg: 2700, distanciaM: 18000 }),
  gravado({ id: 'c0000000-0000-4000-8000-000000000003', tipo: 'ESCADA', duracaoSeg: 600, distanciaM: null, andares: 40 }),
];
const serie = (uid: string, carga: number | null, repeticoes: number | null) => ({
  id: `id-${uid}`, serieUid: uid, tipo: 'WORKING', trabalho: carga !== null, carga, unidade: 'kg', repeticoes, concluida: true, observacao: null,
});

async function abrir(page: Page, caminho: string, { cardios = [gravado()], tema = 'CLARO', compartilha = false, extras = {} }: {
  cardios?: RegistroCardio[]; tema?: 'CLARO' | 'ESCURO'; compartilha?: boolean; extras?: RespostasApi;
} = {}) {
  await fixarHoje(page);
  await page.addInitScript(({ id, t, c }) => {
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t }));
    if (c) {
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', { value: async () => undefined, configurable: true });
    }
  }, { id: ALUNO.id, t: tema, c: compartilha });
  const sessoes = sessaoComCardio();
  const forca = sessoes[0]!.exercicios[0]!;
  const execucoes: DiaDeTreino[] = [{
    data: HOJE,
    sessoes: [{
      sessaoUid: 'cardio', sessao: 'Treino com cardio', planoVersaoId: VERSAO,
      exercicios: [
        { exercicioUid: forca.uid, exercicioId: null, nome: forca.nome, series: forca.series.map((s) => serie(s.uid, 60, 8)) },
        { exercicioUid: 'esteira', exercicioId: null, nome: 'Esteira de teste', series: [serie('esteira-s1', null, null)] },
      ],
    }],
  }];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessoes)),
    'GET /aluno/execucoes': { corpo: execucoes },
    'GET /aluno/cardios': { corpo: cardios },
    'POST /aluno/cardios': (p, route) => json(route, { resultados: (p.corpo as { registros: RegistroCardio[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
    'GET /aluno/historico': { corpo: [] },
    'GET /aluno/progresso/exercicios': { corpo: [] },
    'GET /aluno/peso': { corpo: [] },
    ...extras,
  });
  await page.goto(caminho);
  return api;
}

const imagem = (page: Page) => page.getByRole('img', { name: /^Imagem do cardio/ });
const fundo = (page: Page, nome: string) => page.getByRole('tab', { name: new RegExp(`: ${nome}$`) }).click();
const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.screenshot({ path: path.join(pasta, `cardio-imagem-${nome}.png`), fullPage: true });
}

/** Baixa o PNG e devolve o nome, o tamanho e a opacidade de um canto e do ponto mais opaco. */
async function baixar(page: Page, captura?: string) {
  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar imagem', exact: true }).click();
  const baixado = await baixando;
  const png = readFileSync((await baixado.path())!);
  if (captura && process.env.E2E_CAPTURAS) writeFileSync(path.join(process.env.E2E_CAPTURAS, `cardio-imagem-png-${captura}.png`), png);
  const lido = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const x = c.getContext('2d')!;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let vazios = 0;
    let maximo = 0;
    for (let i = 3; i < d.length; i += 4) {
      if (d[i] === 0) vazios++;
      maximo = Math.max(maximo, d[i]!);
    }
    return { largura: c.width, altura: c.height, canto: d[3]!, vazios: vazios / (d.length / 4), maximo };
  }, png.toString('base64'));
  return { nome: baixado.suggestedFilename(), ...lido };
}

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`os dois layouts, o PNG transparente e nada de saúde (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const api = await abrir(page, IMAGEM, { cardios: DIA_CHEIO, tema, compartilha: largura === 390 });
      await expect(page.getByRole('heading', { name: 'Imagem do cardio', level: 1 })).toBeVisible();
      await expect(page).toHaveTitle(/^Imagem do cardio · /);
      await expect(imagem(page)).toHaveAttribute('aria-label', /layout Cardio, fundo Cor da marca, Stories 9:16: Corrida ao ar livre, Segunda · 19\/10\. Distância 5,23 km, Tempo 30:00, Ritmo 5:44 min\/km\./);
      const sufixo = `${largura}-${tema.toLowerCase()}`;
      await capturar(page, `cardio-marca-${sufixo}`);
      // Cor da marca, escuro, claro e transparente; sem foto escolhida não há "Com foto".
      await expect(page.getByRole('tab')).toHaveCount(4);
      const cheio = await baixar(page);
      expect(cheio).toMatchObject({ nome: `cardio-${HOJE}-stories.png`, largura: 1080, altura: 1920, canto: 255, vazios: 0 });

      await fundo(page, 'Transparente');
      await capturar(page, `cardio-transparente-${sufixo}`);
      const vazado = await baixar(page, `cardio-${sufixo}`);
      expect(vazado).toMatchObject({ canto: 0, maximo: 255 });
      expect(vazado.vazios).toBeGreaterThan(0.7);

      await page.getByRole('radio', { name: 'Hoje teve', exact: true }).click();
      await expect(imagem(page)).toHaveAttribute('aria-label', /layout Hoje teve, fundo Transparente.*Hoje teve, Segunda · 19\/10\. Treino com cardio: .*3 séries; Corrida ao ar livre: 5,23 km · 30:00 · 5:44 min\/km; Bike: 18 km · 45:00 · 24 km\/h; Escada: 10:00; Esteira de teste: feito\./);
      await capturar(page, `hoje-transparente-${sufixo}`);
      await fundo(page, 'Escuro');
      await page.getByRole('radio', { name: 'Feed 4:5' }).click();
      await capturar(page, `hoje-feed-escuro-${sufixo}`);
      expect(await baixar(page)).toMatchObject({ nome: `cardio-${HOJE}-feed.png`, altura: 1350, canto: 255 });

      await expect(page.getByRole('button', { name: 'Publicar na comunidade' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Compartilhar nos Stories' })).toHaveCount(largura === 390 ? 1 : 0);
      expect(await page.locator('body').innerText()).not.toMatch(/157|4321|batimento|caloria/i);
      expect(await imagem(page).getAttribute('aria-label')).not.toMatch(/157|4321|esfor/i);
      expect(await semRolagemDeLado(page)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test(`foto clara de fundo: entra na imagem e dá para trocar (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, IMAGEM, { cardios: DIA_CHEIO });
    await expect(imagem(page)).toBeVisible();
    // Daqui em diante: a abertura da tela renova a sessão com um POST.
    const enviados: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes('/api/')) enviados.push(r.url()); });
    const jpeg = Buffer.from(await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 900;
      c.height = 1600;
      const x = c.getContext('2d')!;
      x.fillStyle = '#EDE6DA';
      x.fillRect(0, 0, 900, 1600);
      return c.toDataURL('image/jpeg').split(',')[1]!;
    }), 'base64');
    const seletor = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Usar minha foto', exact: true }).click();
    await (await seletor).setFiles({ name: 'foto-ficticia.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await expect(imagem(page)).toHaveAttribute('aria-label', /layout Cardio, fundo Com foto/);
    await expect(page.getByRole('tab')).toHaveCount(5);
    await expect(page.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
    await capturar(page, `cardio-foto-clara-${largura}`);
    expect(await baixar(page, `foto-clara-${largura}`)).toMatchObject({ canto: 255, vazios: 0 });
    await page.getByRole('radio', { name: 'Hoje teve', exact: true }).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /layout Hoje teve, fundo Com foto/);
    await capturar(page, `hoje-foto-clara-${largura}`);
    expect(enviados).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`do Histórico e do cardio recém-salvo até a imagem, sem distância o tempo é o destaque (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, '/aluno/historico', { cardios: [gravado({ data: '2026-10-18', tipo: 'ESCADA', distanciaM: null })] });
    const criar = page.getByRole('button', { name: /^Criar imagem do cardio: Escada/ });
    await criar.scrollIntoViewIfNeeded();
    await capturar(page, `historico-${largura}`);
    await criar.click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /: Escada, Domingo · 18\/10\. Tempo 30:00\. /);
    // Dia passado, sem treino registrado: não diz "Hoje".
    await page.getByRole('radio', { name: 'Hoje teve', exact: true }).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /Neste dia teve, Domingo · 18\/10\. Escada: 30:00\./);
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/historico/);

    await page.goto('/aluno/cardio/registrar?modo=feito');
    await expect(page).toHaveTitle(/^Outro cardio · /);
    await page.getByRole('button', { name: /^Tipo de cardio/ }).click();
    // Só na lista aberta: a tela de baixo ("Outro cardio") também tem a Bike, e um clique preso nela fica coberto pela lista.
    await page.getByRole('dialog', { name: 'Tipo de cardio' }).getByRole('option', { name: 'Bike', exact: true }).click();
    await page.getByLabel('Tempo', { exact: true }).fill('45');
    await page.getByRole('button', { name: 'Salvar cardio', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Seu primeiro na bike', level: 1 })).toBeVisible();
    await capturar(page, `salvou-${largura}`);
    await page.getByRole('button', { name: 'Criar imagem', exact: true }).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /: Bike, Segunda · 19\/10\. Tempo 45:00\. /);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`cardio que não existe mais e falha da API: diz o que houve e leva ao Histórico (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page, `/aluno/cardio/imagem?data=2026-10-10&id=${ID}`, { extras: { 'GET /aluno/cardios': erroApi(500, 'Falha de teste.') } });
    await expect(page.getByText('Este cardio não está aqui', { exact: true })).toBeVisible();
    await capturar(page, `vazio-${largura}`);
    await page.getByRole('button', { name: 'Ver histórico', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/historico/);
  });
}

test('só o ✓ no dia: "Cardio" fica desabilitado com o motivo e abre em "Hoje teve"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await abrir(page, `/aluno/cardio/imagem?data=${HOJE}`, { cardios: [] });
  await expect(imagem(page)).toHaveAttribute('aria-label', /layout Hoje teve.*Esteira de teste: feito\./);
  await expect(page.getByRole('radio', { name: 'Cardio. Precisa de um cardio registrado' })).toBeDisabled();
});

test('sem rolagem de lado nem faixa vazia, do celular pequeno à tela ultralarga', async ({ page }) => {
  await abrir(page, IMAGEM, { cardios: DIA_CHEIO });
  for (const largura of [360, 430, 768, 1366, 1920, 2560, 3440]) {
    await page.setViewportSize({ width: largura, height: 900 });
    await expect(imagem(page)).toBeVisible();
    await capturar(page, `largura-${largura}`);
    expect(await semRolagemDeLado(page), `${largura}`).toBe(true);
  }
});
