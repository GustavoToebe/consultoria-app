import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

import type { DiaDeTreino, PastaDoAluno, SerieFeita } from '../src/api/tipos';
import { ALUNO, erroApi, simularApi } from './api-falsa';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa, SESSOES_COM_DIAS } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * Três defeitos do app do aluno achados nas capturas para vídeo de 04/12 (`docs/planos/aluno-defeitos-capturas.md`):
 * (1) Registros e cargas › Por dia mostrava o código da série (WARM_UP, FEEDER...) em vez do nome da metodologia;
 * (2) em Por divisão, o cabeçalho "REPS" e "SÉRIES" se sobrepunha a 360 e 390 px.
 * (3) o título "Equipamentos para hoje" fora de hoje fica no spec `treino-do-aluno-lacunas`.
 * Só dados fictícios. Capturas só com `E2E_CAPTURAS` apontando uma pasta fora do git (e `E2E_CAPTURAS_ROTULO`, ex.: antes).
 */

const PASTAS: PastaDoAluno[] = [{ id: 'p-out', titulo: 'Outubro', inicio: '2026-10-05', fim: '2026-11-01', concluidaEm: null, atual: true, temTreino: true, temDieta: true }];
const CODIGOS = /WARM_UP|FEEDER|WORKING|BACK_OFF|TOP_SET/;

const serie = (id: string, tipo: string, trabalho: boolean, carga: number, repeticoes: number): SerieFeita => ({
  id, serieUid: id, tipo, trabalho, carga, unidade: 'kg', repeticoes, concluida: true, observacao: null,
});
const exercicio = (uid: string, nome: string, i: number) => ({
  exercicioUid: uid, exercicioId: uid, nome,
  series: [serie(`${uid}-a`, 'WARM_UP', false, 30 + i, 15), serie(`${uid}-f`, 'FEEDER', false, 50 + i, 6), serie(`${uid}-w1`, 'WORKING', true, 70 + i, 8), serie(`${uid}-w2`, 'WORKING', true, 70 + i, 8), serie(`${uid}-b`, 'BACK_OFF', false, 60 + i, 10)],
});
const DIAS: DiaDeTreino[] = ['2026-10-05', '2026-10-12', '2026-10-19'].map((data, i) => ({
  data,
  sessoes: [{ sessaoUid: 'sa', sessao: 'Peito e tríceps', planoVersaoId: 't0000000-0000-4000-8000-000000000002', exercicios: [exercicio('sae1', 'Supino reto', i), exercicio('sae2', 'Crucifixo inclinado', i)] }],
}));

async function abrir(page: Page, largura: number, tema: 'CLARO' | 'ESCURO') {
  await page.setViewportSize({ width: largura, height: largura >= 1280 ? 900 : 844 });
  await page.addInitScript(({ id, t }) => {
    try {
      localStorage.removeItem('menu-lateral-recolhido');
      localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t }));
    } catch { /* sem armazenamento */ }
  }, { id: ALUNO.id, t: tema });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
    'GET /aluno/pastas': { corpo: PASTAS },
    'GET /aluno/execucoes': { corpo: DIAS },
    'GET /aluno/progresso': { corpo: [] },
    'GET /aluno/pesos': { corpo: [] },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: [] },
    'GET /aluno/atualizacoes': { corpo: [] },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
  });
  await page.goto('/aluno/historico');
  await expect(page.getByRole('heading', { level: 1, name: 'Histórico' })).toBeVisible();
  return api;
}

const CAPTURAS = process.env.E2E_CAPTURAS;
const ROTULO = process.env.E2E_CAPTURAS_ROTULO ?? 'depois';
async function capturar(page: Page, nome: string) {
  if (!CAPTURAS) return;
  fs.mkdirSync(CAPTURAS, { recursive: true });
  await page.screenshot({ path: path.join(CAPTURAS, `${ROTULO}-${nome}.png`) });
}

const aba = (page: Page, nome: string) => page.getByRole('tab', { name: nome, exact: true });

/** Abre todos os blocos recolhidos da área (cada divisão e cada semana nasce com o que couber aberto). */
async function abrirTudo(page: Page) {
  // Só os blocos de divisão e de semana: "Filtros" também tem aria-expanded e abriria a folha.
  const blocos = page.locator('[aria-expanded="false"]').filter({ hasNotText: /Filtros|PDF/ });
  for (let i = 0; i < 20 && (await blocos.count()) > 0; i++) await blocos.first().click();
}

const LARGURAS: [number, 'CLARO' | 'ESCURO'][] = [[360, 'ESCURO'], [390, 'ESCURO'], [390, 'CLARO'], [1280, 'ESCURO'], [1280, 'CLARO']];

for (const [largura, tema] of LARGURAS) {
  test(`Por dia mostra o nome da série e nunca o código (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, tema);
    await aba(page, 'Por dia').click();
    await abrirTudo(page);
    await capturar(page, `por-dia-${largura}-${tema.toLowerCase()}`);
    const corpo = page.locator('body');
    await expect(corpo).toContainText('Aquecimento 1 × 15');
    await expect(corpo).toContainText('FS 1 × 6');
    await expect(corpo).toContainText('WS 2 × 8');
    await expect(corpo).toContainText('Back off 1 × 10');
    expect(await corpo.innerText()).not.toMatch(CODIGOS);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Por divisão: "Reps" e "Séries" no cabeçalho não se sobrepõem (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, tema);
    await aba(page, 'Por divisão').click();
    await abrirTudo(page);
    await page.getByText('Séries', { exact: true }).first().scrollIntoViewIfNeeded();
    await capturar(page, `por-divisao-${largura}-${tema.toLowerCase()}`);
    const reps = page.getByText('Reps', { exact: true }).first();
    const series = page.getByText('Séries', { exact: true }).first();
    await expect(reps).toBeVisible();
    await expect(series).toBeVisible();
    await series.scrollIntoViewIfNeeded();
    const [r, s] = [await caixaParada(reps), await caixaParada(series)];
    expect(r && s).toBeTruthy();
    // Tabela larga: o cabeçalho é uma linha só e um termina antes de o outro começar (respiro de 2 px). Tabela estreita
    // (360 px): vira cartões "rótulo: valor", um embaixo do outro. Nunca os dois rótulos podem se cruzar.
    const lado = r!.x + r!.width <= s!.x - 2 || s!.x + s!.width <= r!.x - 2;
    const empilhados = r!.y + r!.height <= s!.y || s!.y + s!.height <= r!.y;
    expect(lado || empilhados).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

// (3) Título do cartão de equipamentos: hoje (19/10, `fixarHoje`) e uma segunda anterior (12/10).
for (const [largura, tema] of [[390, 'ESCURO'], [390, 'CLARO'], [1280, 'ESCURO'], [1280, 'CLARO']] as const) {
  for (const [rotulo, data, titulo] of [['hoje', '2026-10-19', 'Equipamentos para hoje'], ['outro-dia', '2026-10-12', 'Equipamentos do treino']] as const) {
    test(`Equipamentos: ${rotulo} (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura >= 1280 ? 900 : 844 });
      await page.addInitScript(({ id, t }) => {
        try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* sem armazenamento */ }
      }, { id: ALUNO.id, t: tema });
      await fixarHoje(page);
      const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 2)];
      sessoes[0]!.exercicios = sessoes[0]!.exercicios.map((e, i) => ({ ...e, exercicioId: `x${i + 1}`, nome: i === 0 ? 'Supino reto' : 'Remada curvada', equipamento: i === 0 ? 'Banco reto' : 'Barra' }));
      const api = await simularApi(page, { ...(await sessaoDeAlunoComTreino(page, sessoes)) });
      await page.goto(`/aluno/sessao/sx?data=${data}`);
      const cartao = page.getByText(/^Equipamentos (para hoje|do treino)$/);
      await expect(cartao).toBeVisible();
      await capturar(page, `equipamentos-${rotulo}-${largura}-${tema.toLowerCase()}`);
      await expect(cartao).toHaveText(titulo);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}
