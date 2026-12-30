import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { PerfilDaComunidade } from '../src/api/comunidadeTipos';
import type { FimDeTemporada, HistoricoDeTemporadas, PatenteNova, Rank, Ranking, ResumoDaGamificacao, TemporadaDoHistorico } from '../src/api/gamificacaoTipos';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, RESUMO_SEM_TREINO, sessao, simularApi, type RespostasApi } from './api-falsa';
import { REGRAS_DA_TEMPORADA, TEMPORADA_ATUAL } from './regrasDaGamificacao';

/**
 * As telas do aluno com as temporadas valendo (`modo: TEMPORADA`): Início, Conquistas, fim da temporada, ranking, "Como
 * funciona", perfil do colega e moldura. O `modo: PERMANENTE` é o dos outros specs da gamificação; daqui, só o ranking da
 * pré-temporada. Só dados fictícios. Capturas com `E2E_CAPTURAS`.
 */
const BASE = process.env.E2E_CAPTURAS;
const LARGURAS = [360, 390, 430, 1280, 1366, 1920, 2560, 3440];

const OURO_I: Rank = { codigo: 'OURO', nome: 'Ouro', divisao: 1 };
const PLATINA_III: Rank = { codigo: 'PLATINA', nome: 'Platina', divisao: 3 };
const RESUMO: ResumoDaGamificacao = {
  ...RESUMO_SEM_TREINO, modo: 'TEMPORADA', temporada: TEMPORADA_ATUAL, xp: 183,
  patente: { codigo: 'BRONZE', nome: 'Bronze', divisao: 3, inicio: 150, proximo: 208 },
  seguinte: { codigo: 'BRONZE', nome: 'Bronze', divisao: 2, inicio: 208, proximo: 267 },
  sequencia: { atual: 6, maior: 9, folgas: 1 },
};
const PRIMEIRA: TemporadaDoHistorico = {
  codigo: 20271, nome: 'Temporada 1 · 2027', inicio: '2027-01-04', fim: '2027-04-04', rank: OURO_I, xp: 630, semanasCumpridas: 7, treinos: 28, recordes: 5,
  encerrada: true,
};
const PRE: TemporadaDoHistorico = {
  codigo: 20260, nome: 'Pré-temporada 2026', inicio: null, fim: '2027-01-03', rank: PLATINA_III, xp: 3120, semanasCumpridas: 31, treinos: 140, recordes: 22,
  encerrada: true,
};
const HISTORICO: HistoricoDeTemporadas = { melhor: PRE, itens: [PRIMEIRA, PRE] };
const FIM: FimDeTemporada = { encerrada: PRIMEIRA, nova: { ...TEMPORADA_ATUAL, diasRestantes: 87 } };

async function preparar(page: Page, largura: number, tema = 'CLARO') {
  await fixarHoje(page);
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, tema] as const);
}

const naTemporada = async (page: Page, extra: RespostasApi = {}) => simularApi(page, {
  ...(await sessaoDeAluno(page)),
  ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
  'GET /aluno/gamificacao': { corpo: RESUMO },
  'GET /aluno/gamificacao/temporadas': { corpo: HISTORICO },
  'GET /aluno/gamificacao/regras': { corpo: REGRAS_DA_TEMPORADA },
  ...extra,
});

async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  fs.mkdirSync(BASE, { recursive: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(BASE, `temporadas-${nome}.png`) });
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

test('Início e Conquistas na temporada: quanto falta, a atual em destaque, o melhor elo e o resumo de cada uma, em todas as larguras', async ({ page }) => {
  await preparar(page, LARGURAS[0]);
  const api = await naTemporada(page);
  await page.goto('/aluno');
  for (const largura of LARGURAS) {
    await page.setViewportSize({ width: largura, height: 900 });
    await expect(page.getByText('Temporada 2 · 2027')).toBeVisible();
    await expect(page.getByText('Termina em 23 dias')).toBeVisible();
    await expect(page.getByText('Faltam 25 XP para Bronze II')).toBeVisible();
    await semRolagemLateral(page);
    if (largura === 390 || largura === 1280) {
      // A largura acabou de mudar: o cartão pode ser remontado no meio da rolagem.
      await expect(() => page.getByText('Termina em 23 dias').scrollIntoViewIfNeeded({ timeout: 2000 })).toPass();
      await capturar(page, `inicio-${largura}`);
    }
  }
  await page.goto('/aluno/conquistas');
  for (const largura of LARGURAS) {
    await page.setViewportSize({ width: largura, height: 900 });
    await expect(page.getByRole('heading', { name: 'Temporada atual', exact: true })).toBeVisible();
    await expect(page.getByTestId('melhor-rank')).toContainText('Platina III');
    await expect(page.getByRole('button', { name: /Ver o resumo$/ })).toHaveCount(2);
    await semRolagemLateral(page);
    // Sem faixa vazia: a última temporada da linha vai até a borda do cartão, como o conteúdo de cima.
    // Medida com a grade já assentada na largura nova.
    await expect.poll(async () => {
      const [ultima, melhor] = await Promise.all([page.getByRole('button', { name: /^Pré-temporada 2026/ }).boundingBox(), page.getByTestId('melhor-rank').boundingBox()]);
      return Math.abs(ultima!.x + ultima!.width - (melhor!.x + melhor!.width));
    }).toBeLessThanOrEqual(2);
    await capturar(page, `conquistas-${largura}`);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByRole('button', { name: /^Temporada 1 · 2027, Ouro I/ }).click();
  const folha = page.getByRole('dialog', { name: 'Temporada 1 · 2027' });
  await expect(folha.getByText('04/01/2027 a 04/04/2027')).toBeVisible();
  await expect(folha.getByRole('heading', { name: 'Ouro I' })).toBeVisible();
  for (const texto of ['630', 'Semanas cumpridas', '28', 'Recordes']) await expect(folha.getByText(texto, { exact: true })).toBeVisible();
  await capturar(page, 'resumo-390');
  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);
  await page.getByRole('button', { name: /^Pré-temporada 2026/ }).click();
  await expect(page.getByTestId('resumo-da-temporada').getByText(/pela regra daquela época/)).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('Suas temporadas: a que está fechando avisa, a vazia diz o que vem e a falha tenta de novo sem derrubar a tela', async ({ page }) => {
  await preparar(page, 390, 'ESCURO');
  let resposta: 'erro' | HistoricoDeTemporadas = 'erro';
  await naTemporada(page, {
    'GET /aluno/gamificacao/temporadas': (_p, route) => (resposta === 'erro' ? json(route, erroApi(500, 'Falha fictícia.').corpo, 500) : json(route, resposta)),
  });
  await page.goto('/aluno/conquistas');
  await expect(page.getByText('Bronze III').first()).toBeVisible();
  resposta = { melhor: null, itens: [] };
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText('Quando esta temporada terminar, o seu elo final fica guardado aqui.')).toBeVisible();
  resposta = { melhor: PRIMEIRA, itens: [{ ...PRIMEIRA, encerrada: false }] };
  await page.reload();
  await expect(page.getByText('Fechando')).toBeVisible();
  await page.getByRole('button', { name: /fechando\. Ver o resumo$/ }).click();
  await expect(page.getByText('Elo até agora')).toBeVisible();
  await expect(page.getByText(/72 horas depois do fim/)).toBeVisible();
});

const tela = (page: Page) => page.getByTestId('fim-de-temporada');

/** As rotas do fim: a API entrega uma vez só, como a de verdade. */
function rotasDoFim(patenteNova: PatenteNova | null = null) {
  const conta = { fim: 0, patente: 0 };
  let [fim, nova] = [FIM as FimDeTemporada | null, patenteNova];
  const respostas: RespostasApi = {
    'GET /aluno/gamificacao/novidades': (_p, route) => json(route, { emblemas: [], xpDeHoje: [], conquistasAtualizadas: false, patenteNova: nova, fimDeTemporada: fim }),
    'POST /aluno/gamificacao/temporada/comemorada': (_p, route) => { conta.fim += 1; const agora = fim; fim = null; return json(route, { fimDeTemporada: agora }); },
    'POST /aluno/gamificacao/patente/comemorada': (_p, route) => { conta.patente += 1; const agora = nova; nova = null; return json(route, { patenteNova: agora }); },
  };
  return { conta, respostas };
}

for (const [largura, tema, onde] of [[360, 'CLARO', '/aluno'], [390, 'ESCURO', '/aluno/conquistas'], [1280, 'CLARO', '/aluno']] as const) {
  test(`fim da temporada: elo final e resumo, depois a nova, uma vez só e sem confete (${largura} px, ${onde})`, async ({ page }) => {
    await preparar(page, largura, tema);
    const { conta, respostas } = rotasDoFim();
    const api = await naTemporada(page, respostas);
    await page.goto(onde);
    await expect(page.getByRole('dialog', { name: 'Temporada 1 · 2027 encerrada. Seu elo final: Ouro I.' })).toBeVisible();
    const continuar = page.getByRole('button', { name: 'Continuar' });
    await expect(continuar).toBeVisible();
    await expect(tela(page).getByRole('heading', { name: 'Ouro I' })).toBeVisible();
    await expect(tela(page).getByText('630', { exact: true })).toBeVisible();
    await expect(tela(page).getByTestId('simbolo-antigo')).toHaveCount(0, { timeout: 10_000 });
    await expect(page.locator('[data-testid*="confete" i], [id*="confete" i]')).toHaveCount(0);
    await semRolagemLateral(page);
    await capturar(page, `fim-${largura}`);
    await continuar.click();

    const nova = page.getByRole('dialog', { name: /^Nova temporada: Temporada 2 · 2027\./ });
    await expect(nova).toBeFocused();
    await expect(nova.getByText('Todo mundo recomeçou em Ferro III, com 0 XP.')).toBeVisible();
    await expect(nova.getByText('Termina em 87 dias.')).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `nova-${largura}`);
    await nova.getByRole('button', { name: 'Começar' }).click();
    await expect(tela(page)).toHaveCount(0);
    expect(conta.fim).toBe(1);
    // O `history.go(-1)` da tela que fechou assenta antes do reload.
    await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);
    await page.reload();
    await expect(page.getByText('Termina em 23 dias')).toBeVisible();
    await expect(tela(page)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('fim da temporada com "Reduzir animações": pronta na hora, sem partícula; a patente nova só vem depois', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await preparar(page, 390);
  const { conta, respostas } = rotasDoFim({
    de: { codigo: 'FERRO', nome: 'Ferro', divisao: 1, inicio: 100, proximo: 150 }, para: RESUMO.patente, seguinte: RESUMO.seguinte, xp: RESUMO.xp,
  });
  await naTemporada(page, respostas);
  await page.goto('/aluno');
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await expect(page.getByTestId('simbolo-antigo')).toHaveCount(0);
  expect(conta).toEqual({ fim: 1, patente: 0 });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(page.getByTestId('patente-nova')).toBeVisible();
  await expect(tela(page)).toHaveCount(0);
  expect(conta).toEqual({ fim: 1, patente: 1 });
});

test('fim da temporada: se a API falha, o Início segue normal e fica para a próxima', async ({ page }) => {
  await preparar(page, 390);
  const api = await naTemporada(page, { ...rotasDoFim().respostas, 'POST /aluno/gamificacao/temporada/comemorada': erroApi(500, 'Falha fictícia.') });
  await page.goto('/aluno');
  await expect.poll(() => api.pedidos.filter((p) => p.caminho.endsWith('/temporada/comemorada')).length).toBe(1);
  await expect(page.getByText('Termina em 23 dias')).toBeVisible();
  await expect(tela(page)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

for (const [largura, tema] of [[390, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`ranking da temporada: "Temporada" e "Este mês", sem as setas dos meses (${largura} px, ${tema})`, async ({ page }) => {
    await preparar(page, largura, tema);
    const base: Omit<Ranking, 'periodo' | 'mes'> = { ativo: true, participa: true, podeParticipar: true, primeiros: [], voce: null, preTemporada: false };
    let falhar = false;
    const api = await naTemporada(page, {
      'GET /aluno/gamificacao/ranking': (p, route) => {
        if (p.busca.get('periodo') === 'MES') {
          return falhar ? json(route, erroApi(500, 'Falha fictícia.').corpo, 500) : json(route, { ...base, periodo: 'MES', mes: '2026-10' } satisfies Ranking);
        }
        return json(route, {
          ...base, periodo: 'TEMPORADA', mes: null,
          primeiros: [{ posicao: 1, nome: 'Pessoa Um', xp: 290, ehVoce: false, autorId: 'c1', patente: PLATINA_III },
            { posicao: 2, nome: ALUNO.nome, xp: 183, ehVoce: true, autorId: ALUNO.id, patente: RESUMO.patente },
            { posicao: 2, nome: 'Pessoa Três', xp: 183, ehVoce: false, autorId: 'c3', patente: RESUMO.patente }],
        } satisfies Ranking);
      },
    });
    await page.goto('/aluno/conquistas?aba=ranking');
    await expect(page.getByRole('heading', { name: 'Ranking da temporada', exact: true })).toBeVisible();
    // Empate divide a posição (vem da API).
    await expect(page.getByText('2º', { exact: true })).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Mês anterior' })).toHaveCount(0);
    await capturar(page, `ranking-${largura}`);
    await page.getByRole('radio', { name: 'Este mês' }).click();
    await expect(page.getByText('Ninguém pontuou neste mês ainda.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mês anterior' })).toHaveCount(0);
    expect(api.pedidos.filter((p) => p.caminho.endsWith('/ranking')).map((p) => p.busca.toString())).toEqual(['periodo=TEMPORADA', 'periodo=MES']);
    await page.getByRole('radio', { name: 'Temporada' }).click();
    await expect(page.getByText('Pessoa Um')).toBeVisible();
    // Falhou no mês: as opções continuam, para voltar.
    falhar = true;
    await page.getByRole('radio', { name: 'Este mês' }).click();
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await page.getByRole('radio', { name: 'Temporada' }).click();
    await expect(page.getByText('Pessoa Um')).toBeVisible();
    await semRolagemLateral(page);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`"Este mês" da temporada: linha com o elo e a frase do mês (${largura} px, ${tema})`, async ({ page }) => {
    await preparar(page, largura, tema);
    const base = { ativo: true, participa: true, podeParticipar: true, voce: null, preTemporada: false };
    const linhas: Ranking['primeiros'] = [{ posicao: 1, nome: 'Pessoa Um', xp: 95, ehVoce: false, autorId: 'c1', patente: PLATINA_III },
      { posicao: 2, nome: ALUNO.nome, xp: 80, ehVoce: true, autorId: ALUNO.id, patente: RESUMO.patente }];
    const api = await naTemporada(page, {
      'GET /aluno/gamificacao/ranking': (p, route) => json(route, (p.busca.get('periodo') === 'MES'
        ? { ...base, primeiros: linhas, periodo: 'MES', mes: '2026-10' } : { ...base, primeiros: linhas, periodo: 'TEMPORADA', mes: null }) satisfies Ranking),
    });
    await page.goto('/aluno/conquistas?aba=ranking');
    await expect(page.getByRole('button', { name: /^1º, Pessoa Um, Platina III, / })).toBeVisible();
    await page.getByRole('radio', { name: 'Este mês' }).click();
    await expect(page.getByRole('heading', { name: 'Quem mais ganhou XP no mês', exact: true })).toBeVisible();
    await expect(page.getByText('Conta só o XP de outubro. O elo é o da temporada.')).toBeVisible();
    const lista = page.getByRole('list', { name: 'Posições' });
    await expect(page.getByRole('button', { name: '1º, Pessoa Um, Platina III, 95 XP', exact: true })).toBeVisible();
    await expect(lista.getByText('Platina III')).toBeVisible();
    await capturar(page, `ranking-mes-${largura}`);
    await page.getByRole('radio', { name: 'Temporada' }).click();
    await expect(lista.getByText('Platina III')).toBeVisible();
    await semRolagemLateral(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const [largura, tema] of [[390, 'ESCURO'], [1280, 'CLARO']] as const) {
  test(`pré-temporada: "Pré-temporada" e "Este mês", as duas com o elo e sem setas (${largura} px, ${tema})`, async ({ page }) => {
    await preparar(page, largura, tema);
    const base = { ativo: true, participa: true, podeParticipar: true, voce: null, preTemporada: true };
    const linha = (xp: number) => [{ posicao: 1, nome: 'Pessoa Um', xp, ehVoce: false, autorId: 'c1', patente: PLATINA_III }];
    let falhar = false;
    const api = await naTemporada(page, {
      'GET /aluno/gamificacao': { corpo: { ...RESUMO, modo: 'PERMANENTE', temporada: null } satisfies ResumoDaGamificacao },
      'GET /aluno/gamificacao/ranking': (p, route) => {
        if (p.busca.get('periodo') !== 'MES') return json(route, { ...base, primeiros: linha(1480), periodo: 'TEMPORADA', mes: null } satisfies Ranking);
        return falhar ? json(route, erroApi(500, 'Falha fictícia.').corpo, 500)
          : json(route, { ...base, primeiros: linha(625), periodo: 'MES', mes: '2026-12' } satisfies Ranking);
      },
    });
    await page.goto('/aluno/conquistas?aba=ranking');
    await expect(page.getByRole('heading', { name: 'Ranking da pré-temporada', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '1º, Pessoa Um, Platina III, 1.480 XP', exact: true })).toBeVisible();
    const lista = page.getByRole('list', { name: 'Posições' });
    await expect(lista.getByText('Platina III')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mês anterior' })).toHaveCount(0);
    await capturar(page, `ranking-pre-${largura}`);

    await page.getByRole('radio', { name: 'Este mês', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Quem mais ganhou XP no mês', exact: true })).toBeVisible();
    await expect(page.getByText('Conta só o XP de dezembro. O elo é o da pré-temporada.')).toBeVisible();
    await expect(page.getByRole('button', { name: '1º, Pessoa Um, Platina III, 625 XP', exact: true })).toBeVisible();
    await expect(lista.getByText('Platina III')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Próximo mês' })).toHaveCount(0);
    await capturar(page, `ranking-pre-mes-${largura}`);
    expect(api.pedidos.filter((p) => p.caminho.endsWith('/ranking')).map((p) => p.busca.toString())).toEqual(['periodo=TEMPORADA', 'periodo=MES']);

    // Falhou no mês: a opção continua "Pré-temporada", para voltar.
    await page.getByRole('radio', { name: 'Pré-temporada', exact: true }).click();
    await expect(page.getByRole('button', { name: /1.480 XP$/ })).toBeVisible();
    falhar = true;
    await page.getByRole('radio', { name: 'Este mês', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await page.getByRole('radio', { name: 'Pré-temporada', exact: true }).click();
    await expect(page.getByRole('button', { name: /1.480 XP$/ })).toBeVisible();
    await semRolagemLateral(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const [largura, tema] of [[360, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`"Como funciona" na temporada mostra só a regra dela (${largura} px, ${tema})`, async ({ page }) => {
    await preparar(page, largura, tema);
    await naTemporada(page);
    await page.goto('/aluno/conquistas');
    await page.getByRole('button', { name: 'Como funciona' }).click();
    const folha = page.getByRole('dialog', { name: 'Como funciona' });
    await expect(folha.getByRole('heading', { name: 'A temporada', exact: true })).toBeVisible();
    await expect(folha.getByText('Temporada 2 · 2027: 05/04/2027 a 04/07/2027. Termina em 23 dias.')).toBeVisible();
    await expect(folha.getByTestId('patente-LENDA')).toContainText('1.150 XP');
    await expect(folha.getByTestId('xp-TREINO')).toContainText('até 70 XP');
    await expect(folha.getByTestId('xp-exemplo')).toContainText('95 XP na semana');
    await expect(folha.getByText('No máximo 100 XP por semana.')).toBeVisible();
    for (const antiga of ['xp-PARCIAL', 'xp-EMBLEMA']) await expect(folha.getByTestId(antiga)).toHaveCount(0);
    await expect(folha.getByText('Um por dia: vale o melhor.')).toHaveCount(0);
    await expect(folha.getByRole('heading', { name: 'Ranking da temporada', exact: true })).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `como-funciona-${largura}`);
  });
}

for (const largura of [360, 1280]) {
  test(`perfil do colega: o rank atual, a moldura e o histórico, sem XP; reservado esconde (${largura} px)`, async ({ page }) => {
    await preparar(page, largura);
    const visivel: PerfilDaComunidade = {
      autorId: 'c1', nome: 'Pessoa Um', ehVoce: false, reservado: false, cor: 'VERDE', moldura: 'DUPLA', treinosConcluidos: 42, patente: RESUMO.patente,
      temporadas: [PRIMEIRA, PRE].map(({ codigo, nome, rank }) => ({ codigo, nome, rank })), molduraDaTemporada: { temporada: PRIMEIRA.nome, rank: OURO_I },
      destaques: [], conquistas: [], recordes: [], temFoto: false, atividade: { diasTreinadosUltimos30: [], ultimasConquistas: [] },
    };
    await naTemporada(page, {
      'GET /aluno/comunidade/configuracao': { corpo: { alunosPublicam: true, podeAnexarFoto: false } },
      'GET /aluno/comunidade/mural': { corpo: { content: [], totalElements: 0 } },
      'GET /aluno/comunidade/aulas': { corpo: [] },
      'GET /aluno/comunidade/perfis': { corpo: { itens: ['c1', 'c2'].map((id, i) => ({ autorId: id, nome: `Pessoa ${i ? 'Dois' : 'Um'}`, ehVoce: false, temFoto: false, patente: RESUMO.patente })), total: 2 } },
      'GET /aluno/comunidade/perfis/{id}': (p, route) => json(route, p.caminho.endsWith('c1') ? visivel : { autorId: 'c2', nome: 'Pessoa Dois', ehVoce: false, reservado: true }),
    });
    await page.goto('/aluno/comunidade?aba=colegas');
    await page.getByRole('button', { name: 'Ver perfil de Pessoa Um' }).click();
    const folha = page.getByRole('dialog', { name: 'Perfil na Comunidade' });
    await expect(folha.getByText('Bronze III', { exact: true })).toBeVisible();
    await expect(folha.getByRole('heading', { name: 'Temporadas', exact: true })).toBeVisible();
    await expect(folha.getByText('Platina III', { exact: true })).toBeVisible();
    await expect(folha.getByTestId('moldura-do-rank')).toBeVisible();
    await expect(folha.getByText('Moldura de Ouro I, Temporada 1 · 2027')).toBeVisible();
    await expect(folha.getByText(/\bXP\b/)).toHaveCount(0);
    await semRolagemLateral(page);
    await capturar(page, `colega-${largura}`);
    await page.keyboard.press('Escape');
    await expect(folha).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver perfil de Pessoa Dois' }).click();
    await expect(folha.getByText('Pessoa Dois')).toBeVisible();
    await expect(folha.getByRole('heading', { name: 'Temporadas', exact: true })).toHaveCount(0);
    await expect(folha.getByTestId('moldura-do-rank')).toHaveCount(0);
  });

  test(`moldura do rank em Meu perfil: liga na prévia e vai no Salvar perfil (${largura} px)`, async ({ page }) => {
    await preparar(page, largura, 'ESCURO');
    const api = await naTemporada(page, {
      'GET /aluno/gamificacao': { corpo: { ...RESUMO, molduraDaTemporada: { temporada: PRIMEIRA.nome, rank: OURO_I, emUso: false } } satisfies ResumoDaGamificacao },
      'PUT /aluno/gamificacao/moldura': { status: 204 },
    });
    await page.goto('/aluno/conta?secao=meu-perfil');
    const opcao = page.getByRole('switch', { name: 'Usar a moldura de Ouro I' });
    await opcao.scrollIntoViewIfNeeded();
    await expect(page.getByTestId('moldura-do-rank')).toHaveCount(0);
    await opcao.click();
    await expect(page.getByTestId('moldura-do-rank')).toBeVisible();
    await capturar(page, `moldura-${largura}`);
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await expect(page.getByText('Tudo salvo')).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo === 'PUT').map((p) => [p.caminho, p.corpo])).toEqual([['/aluno/gamificacao/moldura', { usar: true }]]);
    expect(api.errosDaPagina).toEqual([]);
  });
}
