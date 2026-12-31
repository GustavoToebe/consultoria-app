import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { CardioDoTreinador } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, TREINADOR, type Resposta } from './api-falsa';
import { esperarAssentar } from './layoutEstavel';
import { ACESSO_TOTAL, abrirRota } from './sem-faixa-vazia/base';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';

/**
 * Ficha › Acompanhamento › Cardio (`docs/planos/cardio-registro-e-imagem.md`, C1-06): o que o aluno registrou, separado em "Do plano" e
 * "Por conta própria", nas oito larguras do aceite, com vazio, erro, carregando, muitos registros e a restrição do esforço. API simulada, só
 * dados fictícios; relógio em segunda, 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const cardio = (n: number, c: Partial<CardioDoTreinador>): CardioDoTreinador => ({
  id: `d0000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, data: '2026-10-19', tipo: 'ESTEIRA', duracaoSeg: 1800, removido: false,
  alteradoNoAparelhoEm: '2026-10-19T10:00:00Z', batimentoMedio: null, calorias: null, esforco: null, doPlano: false, exercicioNome: null, restrito: false, ...c,
});
const CARDIOS: CardioDoTreinador[] = [
  cardio(1, { doPlano: true, exercicioNome: 'Esteira inclinada', distanciaM: 5230, inclinacao: 2.5, esforco: 7, pedido: { duracaoSeg: 2400 } }),
  cardio(2, { data: '2026-10-18', tipo: 'CORRIDA_AO_AR_LIVRE', duracaoSeg: 3900, distanciaM: 10400, esforco: 8 }),
  cardio(3, { data: '2026-10-16', doPlano: true, planoAnterior: true, tipo: 'BIKE', exercicioNome: 'Caminhada na esteira com inclinação progressiva e apoio leve nas mãos', distanciaM: 12000, nivel: 8, pedido: { distanciaM: 15000 } }),
  cardio(4, { data: '2026-10-09', tipo: 'ESCADA', duracaoSeg: 1200, andares: 64 }),
];
const SEM_SENSIVEL = ACESSO_TOTAL.filter((p) => p !== 'ALUNO_SENSIVEL_LER');

async function abrir(page: Page, o: { largura?: number; tema?: 'CLARO' | 'ESCURO'; cardios?: Resposta; permissoes?: string[]; pronta?: string } = {}) {
  const largura = o.largura ?? 1280;
  const tema = o.tema ?? 'ESCURO';
  const api = await abrirRota(page, {
    arquivo: '', nome: 'cardio', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=acompanhamento`, pronta: 'Cardio', eu: { permissoes: o.permissoes ?? ACESSO_TOTAL },
    api: { ...apiDaFicha(), [`GET /alunos/${ID_DA_FICHA}/cardios`]: o.cardios ?? { corpo: CARDIOS } },
    preparar: async (p) => {
      await fixarHoje(p);
      await p.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t, graficos: true })), [TREINADOR.id, tema] as const);
    },
  }, { largura, altura: largura < 768 ? 844 : largura >= 2560 ? 1440 : 900, nome: '' }, false);
  await expect(page.getByRole('heading', { name: 'Frequência e mobilidade' })).toBeVisible();
  return api;
}

const cartao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Cardio', exact: true }) }).first();

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  fs.mkdirSync(pasta, { recursive: true });
  await cartao(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(pasta, `cardio-${nome}.png`) });
  await cartao(page).screenshot({ path: path.join(pasta, `cardio-${nome}-cartao.png`) });
}

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  for (const tema of largura === 390 || largura === 1280 ? (['CLARO', 'ESCURO'] as const) : (['ESCURO'] as const)) {
    test(`${largura} px · ${tema}: do plano e por conta própria, sem faixa vazia nem rolagem de lado`, async ({ page }) => {
      const api = await abrir(page, { largura, tema });
      const c = cartao(page);
      await expect(c.getByRole('heading', { level: 3 })).toHaveText(['Do plano', 'Por conta própria']);
      await expect(c.getByText('Esteira inclinada · hoje')).toBeVisible();
      await expect(c.getByText('5,23 km em 30:00 · 5:44 min/km · inclinação 2,5%')).toBeVisible();
      await expect(c.getByText('Esforço 7/10')).toBeVisible();
      await expect(c.getByText('Feito no plano anterior', { exact: true })).toBeVisible();
      // D6: pedido e feito no do plano, sem nota nem opinião; o avulso não tem.
      await expect(c.getByText(/^Pedido/)).toHaveText(['Pedido 40 min · Feito 30 min', 'Pedido 15 km · Feito 12 km']);
      // O tipo só aparece quando o aluno fez outro cardio no lugar do prescrito.
      await expect(c.getByText('Bike · 12 km em 30:00 · 24 km/h · nível 8')).toBeVisible();
      await expect(c.getByText('Corrida ao ar livre · ontem')).toBeVisible();
      await expect(c.getByText('10,4 km em 1:05:00 · 6:15 min/km')).toBeVisible();
      await expect(c.getByText('Tempo 20:00 · 64 andares')).toBeVisible();
      await expect(c.getByText(/batimento|bpm|caloria|kcal|restrito/i)).toHaveCount(0);

      await esperarAssentar(page, 'css:[data-testid="cartao"]');
      await expect(async () => expect(await medirColunasQueAcabamCedo(page)).toEqual([])).toPass({ timeout: 10_000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // Nada cortado nem saindo do cartão.
      expect(await c.evaluate((el) => [...el.querySelectorAll('*')].filter((f) => f.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length)).toBe(0);
      expect(api.errosDaPagina).toEqual([]);
      expect(api.naoTratadas.filter((r) => r.includes('cardio'))).toEqual([]);
      await capturar(page, `${largura}-${tema.toLowerCase()}`);
    });
  }
}

test('pede os últimos 14 dias, uma vez só', async ({ page }) => {
  const api = await abrir(page);
  await expect(cartao(page).getByText('Do plano')).toBeVisible();
  const pedidos = api.pedidos.filter((p) => p.caminho.endsWith('/cardios'));
  expect(pedidos.map((p) => [p.busca.get('de'), p.busca.get('ate')])).toEqual([['2026-10-06', '2026-10-19']]);
});

test('sem ALUNO_SENSIVEL_LER: tempo e distância ficam, o esforço some e o cartão diz por quê', async ({ page }) => {
  await abrir(page, { largura: 390, permissoes: SEM_SENSIVEL, cardios: { corpo: CARDIOS.map((c) => ({ ...c, esforco: null, restrito: true })) } });
  const c = cartao(page);
  await expect(c.getByText('5,23 km em 30:00 · 5:44 min/km · inclinação 2,5%')).toBeVisible();
  await expect(c.getByText(/Esforço \d/)).toHaveCount(0);
  await expect(c.getByText('Esforço: conteúdo restrito à sua permissão.')).toHaveCount(1);
  await expect(c.getByText(/batimento|bpm|caloria|kcal/i)).toHaveCount(0);
  await capturar(page, '390-restrito');
});

test('sem REGISTRO_LER o cartão não aparece nem é pedido', async ({ page }) => {
  const api = await abrirRota(page, { arquivo: '', nome: 'sem registro', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=acompanhamento`, pronta: '', preparar: fixarHoje,
    eu: { permissoes: ACESSO_TOTAL.filter((p) => p !== 'REGISTRO_LER') }, api: apiDaFicha() }, { largura: 1280, altura: 900, nome: '' }, false);
  await expect(page.getByRole('heading', { name: 'Evolução das respostas' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cardio', exact: true })).toHaveCount(0);
  expect(api.pedidos.filter((p) => p.caminho.endsWith('/cardios'))).toEqual([]);
});

for (const largura of [390, 1280, 2560]) {
  test(`${largura} px · sem cardio: o vazio diz o período`, async ({ page }) => {
    await abrir(page, { largura, cardios: { corpo: [] } });
    await expect(cartao(page).getByText('Nenhum cardio com tempo registrado nos últimos 14 dias.')).toBeVisible();
    await expect(cartao(page).getByRole('heading', { level: 3 })).toHaveCount(0);
    await esperarAssentar(page, 'css:[data-testid="cartao"]');
    await capturar(page, `${largura}-vazio`);
  });
}

for (const largura of [390, 1280]) {
  test(`${largura} px · erro da API: só este cartão avisa, e "Tentar de novo" traz a lista`, async ({ page }) => {
    let falhar = true;
    await abrir(page, { largura, cardios: (_p, route) => {
      const e = erroApi(500, 'Erro interno.');
      return falhar ? json(route, e.corpo, e.status) : json(route, CARDIOS);
    } });
    const tentar = cartao(page).getByRole('button', { name: 'Tentar de novo' });
    await expect(tentar).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Treinos concluídos', exact: true })).toBeVisible();
    await capturar(page, `${largura}-erro`);
    falhar = false;
    await tentar.click();
    await expect(cartao(page).getByText('Esteira inclinada · hoje')).toBeVisible();
    await expect(tentar).toHaveCount(0);
  });
}

test('carregando: o esqueleto fica no lugar da lista', async ({ page }) => {
  let soltar = () => {};
  const espera = new Promise<void>((r) => { soltar = r; });
  await abrir(page, { cardios: async (_p, route) => { await espera; return json(route, CARDIOS); } });
  await expect(cartao(page).getByRole('progressbar')).toBeVisible();
  await capturar(page, '1280-carregando');
  soltar();
  await expect(cartao(page).getByText('Esteira inclinada · hoje')).toBeVisible();
});

test('muitos registros: cinco por grupo, e "Ver todos" abre o resto pelo teclado', async ({ page }) => {
  await abrir(page, { largura: 390, cardios: { corpo: Array.from({ length: 12 }, (_, i) => cardio(i + 1, { doPlano: i < 4, data: `2026-10-${19 - i}`, duracaoSeg: 600 + i * 60 })) } });
  const c = cartao(page);
  const linhas = c.getByText(/^Tempo /);
  await expect(linhas).toHaveCount(9);
  const ver = c.getByRole('button', { name: 'Ver todos (8): Por conta própria' });
  await expect(c.getByRole('button')).toHaveCount(2); // com o "Ver evolução"
  await capturar(page, '390-muitos');
  await ver.focus();
  await page.keyboard.press('Enter');
  await expect(linhas).toHaveCount(12);
  const menos = c.getByRole('button', { name: 'Mostrar menos: Por conta própria' });
  await expect(menos).toBeFocused();
  await menos.press('Enter');
  await expect(linhas).toHaveCount(9);
});

for (const largura of [360, 390, 1280, 2560]) {
  test(`${largura} px · Ver evolução: o histórico inteiro só ao abrir, com totais, recordes e gráficos`, async ({ page }) => {
    const antigos = [cardio(11, { data: '2025-12-30', tipo: 'CORRIDA_AO_AR_LIVRE', duracaoSeg: 3600, distanciaM: 12100 }), cardio(12, { data: '2026-10-05', tipo: 'ESTEIRA', duracaoSeg: 2400, distanciaM: 6000 })];
    const api = await abrir(page, { largura, cardios: (p, route) => json(route, p.busca.get('de') === '2000-01-01' ? [...CARDIOS, ...antigos] : CARDIOS) });
    const inteiros = () => api.pedidos.filter((p) => p.caminho.endsWith('/cardios') && p.busca.get('de') === '2000-01-01').length;
    expect(inteiros()).toBe(0);
    const botao = cartao(page).getByRole('button', { name: 'Ver evolução do cardio' });
    await botao.click();
    const folha = page.getByRole('dialog', { name: 'Evolução do cardio' });
    await expect(folha.getByRole('heading', { level: 3 })).toHaveText(['Esta semana', 'Este mês', 'Recordes', 'Distância por cardio', 'Ritmo médio por cardio (min/km)']);
    expect(inteiros()).toBe(1);
    await expect(folha.getByLabel('Maior distância: 6 km. em 05/10')).toBeVisible();
    // Os gráficos medem a coluna depois de abrir: só então dá para ver se algo sai da folha.
    await esperarAssentar(page, 'css:[role="dialog"], [role="dialog"] svg');
    expect(await folha.evaluate((el) => [...el.querySelectorAll('*')].filter((f) => f.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length)).toBe(0);
    await expect(folha.getByText(/batimento|bpm|caloria|kcal/i)).toHaveCount(0);
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: path.join(process.env.E2E_CAPTURAS, `evolucao-treinador-${largura}.png`) });
    await page.keyboard.press('Escape');
    await expect(folha).toHaveCount(0);
    await expect(botao).toBeFocused();
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('Ver evolução: erro com "Tentar de novo" e vazio', async ({ page }) => {
  let falhar = true;
  await abrir(page, { largura: 390, cardios: (p, route) => {
    const e = erroApi(500, 'Erro interno.');
    return falhar && p.busca.get('de') === '2000-01-01' ? json(route, e.corpo, e.status) : json(route, []);
  } });
  await cartao(page).getByRole('button', { name: 'Ver evolução do cardio' }).click();
  const folha = page.getByRole('dialog', { name: 'Evolução do cardio' });
  const tentar = folha.getByRole('button', { name: 'Tentar de novo' });
  await expect(tentar).toBeVisible();
  falhar = false;
  await tentar.click();
  await expect(folha.getByText('O aluno ainda não registrou cardio com tempo.')).toBeVisible();
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: path.join(process.env.E2E_CAPTURAS, 'evolucao-treinador-390-vazio.png') });
});
