import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

import type { PaginaDoMural, PostDoMural } from '../src/api/comunidadeTipos';
import type { ConteudoDieta, ItemDieta, PastaDoAluno, Refeicao, RegistroPeso } from '../src/api/tipos';
import { ALUNO, erroApi, json, simularApi } from './api-falsa';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';

/**
 * Barra de baixo do aluno no celular (R4 de `docs/planos/rodada-apk-29-11.md`; `ui/BarraAoRolar`, regra em
 * `dominio/barraAoRolar`): some ao rolar para baixo, volta ao rolar para cima, fica no topo, volta ao trocar de tela e o
 * fim do conteúdo nunca fica atrás dela. Escondida, sai da árvore acessível e do Tab (`inert`). Só dados fictícios.
 * Capturas com `E2E_CAPTURAS=<pasta>` (fora do git).
 */

const LARGURA = 390;
const ALTURA = 760;
const BASE = process.env.E2E_CAPTURAS;

const SESSOES = [['sa', 'Peito e tríceps'], ['sb', 'Costas e bíceps'], ['sc', 'Pernas'], ['sd', 'Ombros'], ['se', 'Glúteos'], ['sf', 'Braços'], ['sg', 'Core']]
  .map(([uid, nome], i) => sessaoFalsa(uid, nome, i + 1, 5))
  .concat([sessaoFalsa('sh', 'Mobilidade extra', null, 3), sessaoFalsa('si', 'Cardio leve', null, 2)]);
const SESSOES_CURTAS = SESSOES.slice(0, 2);
const alimento = (uid: string, kcal: number): ItemDieta => ({
  uid, alimentoId: null, nome: 'Alimento fictício', quantidade: 100, unidade: 'g', kcal, proteina: 10, carboidrato: 10, gordura: 5, manual: true,
}) as ItemDieta;
const REFEICOES: Refeicao[] = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar', 'Ceia'].map((nome, i) => ({
  uid: `r${i}`, nome, horario: `${String(7 + i * 3).padStart(2, '0')}:00`, observacao: null,
  opcoes: [{ uid: `o${i}`, rotulo: 'A', itens: [alimento(`i${i}a`, 200 + i * 40), alimento(`i${i}b`, 120)] }],
}));
const DIETA = {
  dieta: {
    id: 'd0000000-0000-4000-8000-000000000001', planoId: 'd0000000-0000-4000-8000-000000000002', numero: 1, titulo: 'Dieta', inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z',
    conteudo: { objetivo: null, dataInicio: null, profissional: null, observacoes: null, orientacoes: [], suplementacao: [], ergogenicos: null, aguaLitros: 3, variacoes: [], refeicoes: REFEICOES } satisfies ConteudoDieta,
  },
};
const PASTAS: PastaDoAluno[] = [{ id: 'p-out', titulo: 'Outubro', inicio: '2026-10-05', fim: '2026-11-01', concluidaEm: null, atual: true, temTreino: true, temDieta: true }];
const PESOS: RegistroPeso[] = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, data: `2026-09-${String(7 + i * 4).padStart(2, '0')}`, pesoKg: 72 - i * 0.3, variacao: i ? -0.3 : null, observacao: null }));
const POST: PostDoMural = {
  id: 'x', autorId: 'u1', autorNome: 'Aluno Fictício', autorApelido: null, autorEhAluno: true, autorFotoUrl: null, texto: '',
  tipo: 'CONVERSA', videoUrl: null, capaId: null, enquete: null, fotos: [], respondida: false, fixado: false, criadoEm: '2026-10-18T09:00:00-03:00',
  reacoes: {}, minhasReacoes: [], totalComentarios: 0, podId: null, podNome: null,
};
// Avisos da treinadora: a Comunidade abre na lista dos avisos.
const POSTS: PostDoMural[] = Array.from({ length: 8 }, (_, i) => ({
  ...POST, id: `a${i}`, autorId: 'u1', autorNome: 'Treinadora Teste', autorEhAluno: false, tipo: 'AVISO', totalComentarios: i,
  texto: `Aviso fictício ${i + 1}: a academia muda o horário na sexta e o treino de teste segue a semana com constância.`,
}));
const pagina = (content: PostDoMural[]): PaginaDoMural => ({ content, totalElements: content.length });

async function abrir(page: Page, caminho = '/aluno', tema: 'ESCURO' | 'CLARO' = 'ESCURO', sessoes = SESSOES) {
  await page.setViewportSize({ width: LARGURA, height: ALTURA });
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, tema] as const);
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessoes)),
    'GET /aluno/dieta': { corpo: DIETA },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/atualizacoes': { corpo: [] },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
    'GET /aluno/pastas': { corpo: PASTAS },
    'GET /aluno/progresso': { corpo: [] },
    'GET /aluno/pesos': { corpo: PESOS },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: [] },
    'GET /aluno/comunidade/configuracao': { corpo: { alunosPublicam: true, podeAnexarFoto: false, pod: null } },
    'GET /aluno/comunidade/mural': (_p, route) => json(route, pagina(POSTS)),
    'GET /aluno/comunidade/aulas': { corpo: [] },
    'GET /aluno/comunidade/conquistas': { corpo: [] },
    'GET /aluno/comunidade/perfis': { corpo: { itens: [], total: 0 } },
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return api;
}

const bloco = (page: Page) => page.getByTestId('bloco-de-baixo');
const menu = (page: Page) => page.getByRole('menubar');

/** Topo do bloco de baixo (selo, descanso e barra) na janela, já parado. */
async function topoDoBloco(page: Page) {
  let anterior = Number.NaN;
  let atual = Number.NaN;
  await expect.poll(async () => {
    anterior = atual;
    atual = (await bloco(page).boundingBox())?.y ?? Number.NaN;
    return Math.abs(atual - anterior) < 0.5;
  }, { intervals: [120] }).toBe(true);
  return atual;
}

async function barraVisivel(page: Page) {
  await expect(menu(page)).toBeVisible();
  const caixa = await bloco(page).boundingBox();
  expect(caixa).not.toBeNull();
  await expect.poll(async () => Math.round(((await bloco(page).boundingBox())?.y ?? 0) + (caixa?.height ?? 0))).toBe(ALTURA);
}

async function barraEscondida(page: Page) {
  // Fora da janela, fora da árvore acessível e fora do Tab.
  await expect(menu(page)).toHaveCount(0);
  await expect.poll(async () => (await topoDoBloco(page)) >= ALTURA - 1).toBe(true);
  await expect(bloco(page).locator('[inert]')).toHaveCount(1);
}

/** Rola a tela com a roda do mouse no meio dela (eventos de rolagem de verdade). */
async function rolar(page: Page, dy: number) {
  await page.mouse.move(LARGURA / 2, ALTURA / 3);
  await page.mouse.wheel(0, dy);
  await page.waitForTimeout(350);
}

/** A rolagem da tela (a do `h1`) e o fim do conteúdo dela, sem a folga do fim. */
const medidasDaRolagem = (page: Page) => page.evaluate(() => {
  const h1 = document.querySelector('h1, [role="heading"][aria-level="1"]');
  let no: HTMLElement | null = h1 as HTMLElement | null;
  while (no && !(no.scrollHeight > no.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(no).overflowY))) no = no.parentElement;
  if (!no) return null;
  const conteudo = no.firstElementChild?.firstElementChild as HTMLElement | null;
  return { topo: no.scrollTop, maximo: no.scrollHeight - no.clientHeight, fimDoConteudo: conteudo?.getBoundingClientRect().bottom ?? Number.NaN };
});

async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  fs.mkdirSync(BASE, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(BASE, `${nome}.png`) });
}

const ABAS: { nome: string; rotulo: RegExp; caminho: string }[] = [
  { nome: 'inicio', rotulo: /^Início/, caminho: '/aluno' },
  { nome: 'treino', rotulo: /^Treino/, caminho: '/aluno/treino' },
  { nome: 'dieta', rotulo: /^Dieta/, caminho: '/aluno/dieta' },
  { nome: 'historico', rotulo: /^Histórico/, caminho: '/aluno/historico' },
  { nome: 'comunidade', rotulo: /^Mural/, caminho: '/aluno/comunidade' },
];

test('390: some ao descer, volta ao subir e no topo, sem mudar o tamanho do conteúdo', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, '/aluno/dieta');
  await barraVisivel(page);
  // A folga do fim nasce das medidas (onLayout) e chega em partes depois da tela: só com o máximo parado ele é o final.
  const altura = (await bloco(page).boundingBox())?.height ?? Number.POSITIVE_INFINITY;
  let anterior = Number.NaN;
  await expect.poll(async () => {
    const m = await medidasDaRolagem(page);
    const parado = m?.maximo === anterior && m.maximo + ALTURA - (m.fimDoConteudo + m.topo) >= altura;
    anterior = m?.maximo ?? Number.NaN;
    return parado;
  }, { intervals: [500] }).toBe(true);
  const antes = await medidasDaRolagem(page);
  expect(antes?.maximo ?? 0).toBeGreaterThan(200);

  await rolar(page, 400);
  await barraEscondida(page);
  // Esconder não redimensiona a rolagem (a barra passa por cima): o máximo é o mesmo.
  expect((await medidasDaRolagem(page))?.maximo).toBe(antes?.maximo);

  await rolar(page, -60);
  await barraVisivel(page);

  await rolar(page, 300);
  await barraEscondida(page);
  await rolar(page, -5000);
  await barraVisivel(page);
  expect((await medidasDaRolagem(page))?.topo).toBe(0);
  expect(errosDaPagina).toEqual([]);
});

test('390: trocar de tela traz a barra de volta', async ({ page }) => {
  await abrir(page, '/aluno');
  await menu(page).getByRole('link', { name: /^Dieta/ }).click();
  await expect(page).toHaveURL(/\/aluno\/dieta$/);
  await rolar(page, 400);
  await barraEscondida(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/aluno$/);
  await barraVisivel(page);
});

test('390: tela que não rola mantém a barra (Treino com duas divisões)', async ({ page }) => {
  await abrir(page, '/aluno/treino', 'ESCURO', SESSOES_CURTAS);
  expect((await medidasDaRolagem(page))?.maximo ?? 0).toBeLessThanOrEqual(24);
  await rolar(page, 400);
  await barraVisivel(page);
});

test('390: no fim da rolagem o último item fica acima da barra', async ({ page }) => {
  await abrir(page, '/aluno/dieta');
  const altura = (await bloco(page).boundingBox())?.height ?? 0;
  expect(altura).toBeGreaterThan(40);
  // A folga do fim nasce da medida do bloco de baixo (onLayout): se ela chega depois da rolagem, o máximo cresce e o topo fica
  // para trás (falha de 30/11: 2259 de 2317). Rola de novo até o layout assentar; as duas conferências são as mesmas.
  await expect(async () => {
    await rolar(page, 6000);
    const fim = await medidasDaRolagem(page);
    expect(fim?.topo).toBe(fim?.maximo);
    // A folga reservada no fim tem a altura do bloco: com a barra de volta, nada fica atrás dela.
    expect(fim?.fimDoConteudo ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(ALTURA - altura + 0.5);
  }).toPass({ timeout: 15_000 });
  await rolar(page, -40);
  await barraVisivel(page);
});

test('390: quem anda com Tab chega ao menu (a barra não sai com o foco do teclado)', async ({ page }) => {
  await abrir(page, '/aluno/dieta');
  await page.mouse.click(LARGURA / 2, 10);
  let noMenu = false;
  for (let i = 0; i < 120 && !noMenu; i += 1) {
    await page.keyboard.press('Tab');
    noMenu = await page.evaluate(() => !!document.activeElement?.closest('[role="menubar"]'));
  }
  expect(noMenu).toBe(true);
  await barraVisivel(page);
});

test('390: o elástico do fim não traz a barra de volta', async ({ page }) => {
  await abrir(page, '/aluno/dieta');
  await rolar(page, 6000);
  await rolar(page, 600);
  await barraEscondida(page);
});

test('390: com descanso correndo a barra fica; depois de pular, volta a sumir ao rolar', async ({ page }) => {
  // Descanso de 5 min iniciado à mão no exercício (o relógio fixo de `fixarHoje` não o deixa terminar); a Dieta abre pelo
  // menu, sem recarregar, para o descanso (só em memória) continuar.
  await abrir(page, '/aluno/sessao/sa/sae1?data=2026-10-19');
  await page.getByRole('button', { name: 'Descanso: iniciar descanso' }).click();
  await page.getByRole('button', { name: '5 min', exact: true }).click();
  // A execução não tem a navegação de baixo (30/11): sai pela seta (vai à divisão, sem recarregar, 01/12) e abre a Dieta.
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  // A barra da divisão ainda entrando: o toque pegava o menu trocando de lugar na CI (23/12).
  await expect(page).not.toHaveURL(/sae1/);
  await barraVisivel(page);
  await menu(page).getByRole('link', { name: /^Dieta/ }).click();
  await expect(page).toHaveURL(/\/aluno\/dieta$/);
  const cronometro = page.getByRole('timer', { name: 'Descanso' });
  await expect(cronometro).toBeVisible();
  await barraVisivel(page);

  await rolar(page, 400);
  await barraVisivel(page);
  await expect(cronometro).toBeInViewport();

  await page.getByRole('button', { name: 'Pular descanso' }).click();
  await expect(cronometro).toHaveCount(0);
  await rolar(page, 300);
  await barraEscondida(page);
});

test('capturas das 5 abas a 390 (topo, meio e fim; barra visível e escondida)', async ({ page }) => {
  test.skip(!BASE, 'Só com E2E_CAPTURAS');
  test.setTimeout(180_000);
  await abrir(page, '/aluno');
  for (const [i, aba] of ABAS.entries()) {
    if (i > 0) {
      await rolar(page, -8000);
      await barraVisivel(page);
      await menu(page).getByRole('link', { name: aba.rotulo }).click();
      await expect(page).toHaveURL(new RegExp(`${aba.caminho}(\\?.*)?$`));
    }
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForTimeout(600);
    await barraVisivel(page);
    await capturar(page, `${String(i + 1)}-${aba.nome}-a-topo-barra-visivel`);
    // Tela curta (não rola): a barra fica; não há meio nem fim.
    if (((await medidasDaRolagem(page))?.maximo ?? 0) <= 24) {
      await rolar(page, 500);
      await barraVisivel(page);
      continue;
    }
    await rolar(page, 500);
    await barraEscondida(page);
    await capturar(page, `${String(i + 1)}-${aba.nome}-b-meio-barra-escondida`);
    await rolar(page, -60);
    await barraVisivel(page);
    await capturar(page, `${String(i + 1)}-${aba.nome}-c-meio-barra-visivel`);
    await rolar(page, 9000);
    await capturar(page, `${String(i + 1)}-${aba.nome}-d-fim-barra-escondida`);
    await rolar(page, -40);
    await barraVisivel(page);
    await capturar(page, `${String(i + 1)}-${aba.nome}-e-fim-barra-visivel`);
  }
});

test('captura sem conexão: o selo passa por cima do conteúdo junto com a barra', async ({ page }) => {
  test.skip(!BASE, 'Só com E2E_CAPTURAS');
  await abrir(page, '/aluno/dieta');
  await page.waitForTimeout(600);
  await page.context().setOffline(true);
  await expect(page.getByText(/Sem conexão/)).toBeVisible({ timeout: 8000 });
  await rolar(page, 500);
  await barraEscondida(page);
  await capturar(page, '7-dieta-sem-conexao-meio-barra-escondida');
  await rolar(page, -60);
  await barraVisivel(page);
  await capturar(page, '7-dieta-sem-conexao-meio-barra-visivel');
  await rolar(page, 9000);
  await rolar(page, -20);
  await capturar(page, '7-dieta-sem-conexao-fim-barra-visivel');
});

test('captura no tema claro (Início, meio, barra visível)', async ({ page }) => {
  test.skip(!BASE, 'Só com E2E_CAPTURAS');
  await abrir(page, '/aluno', 'CLARO');
  await page.waitForTimeout(600);
  await rolar(page, 500);
  await rolar(page, -60);
  await barraVisivel(page);
  await capturar(page, '6-inicio-claro-meio-barra-visivel');
});
