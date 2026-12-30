import { expect, test, type Page } from '@playwright/test';

import type { PaginaInadimplentes } from '../src/api/financeiroTipos';
import type { AvisoDeNotaNoTreino } from '../src/api/avisosDeNota';
import type { PainelTreinador } from '../src/api/tipos';
import type { BlocoDoPainelId } from '../src/dominio/painelBlocos';
import { fixarHoje } from './aluno';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { PAINEL_COM_DADOS } from './financeiro-falso';

/**
 * Guarda do cabeçalho dos cartões do Início (22/12, defeito recorrente): entre o fim do título e a linha divisória há no
 * máximo 24 px, em TODO cartão, e todos os cabeçalhos têm a mesma altura (uma linha). O vazio de ~60 px vinha de uma altura
 * medida em JS e guardada por linha da grade, então a conferência também redimensiona a janela sem recarregar e atrasa a
 * fonte. Só dados fictícios; relógio em 19/10/2026.
 */
const VAO_MAXIMO = 24;
const LARGURAS = [1280, 1366, 1536, 1920, 2560, 3440] as const;
const ALTURA: Record<number, number> = { 390: 844, 1280: 720, 1366: 768, 1536: 864, 1920: 1080, 2560: 1080, 3440: 1440 };

const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 3, atualizacoesAtrasadas: 2, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 33, alunosAtivos: 24,
  alunosSemRegistro: Array.from({ length: 6 }, (_, i) => ({ id: id(100 + i), nome: `Aluno Fictício ${i + 1}`, ultimoRegistro: '2026-10-05' })),
  ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 4, pastasParaRenovar: [], alunosSemPastaComPeriodo: 2, alunosSemRegistroTotal: 6,
  alunosSemAcesso: 0, alunosInativos: 3, sessoesConcluidas7Dias: 18,
};
const INADIMPLENTES: PaginaInadimplentes = { itens: [], total: 3, cobrancas: 4, valorTotalCentavos: 124_000, pagina: 0 };
const AVISO: AvisoDeNotaNoTreino = {
  id: 'n1', alunoId: id(1), alunoNome: 'Ana Fictícia', exercicioNome: 'Supino reto', exercicioUid: 'e1', sessaoUid: 'sa',
  data: '2026-10-18', criadoEm: '2026-10-18T20:00:00Z', vistoEm: null, trecho: 'Nota fictícia.', dor: false, vistoPorNome: null,
};
const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'REGISTRO_LER', 'REGISTRO_REAGIR', 'TREINO_LER', 'AGENDA_LER', 'AGENDA_ALTERAR', 'FINANCEIRO_LER', 'SATISFACAO_LER'];

/** De fábrica (os 13 blocos) e o arranjo do relato: a linha Atualizações, Interessados, Treinos, Pastas e Agenda no ultrawide. */
const ARRANJOS: Record<string, BlocoDoPainelId[]> = { 'de fábrica': [], 'sem o bloco Sem registro': ['semRegistro'] };

async function abrir(page: Page, largura: number, o: { escondidos?: BlocoDoPainelId[]; meus?: boolean; passos?: boolean; fonteSegurada?: boolean } = {}) {
  await page.setViewportSize({ width: largura, height: ALTURA[largura] });
  await fixarHoje(page);
  await page.addInitScript(([uid, escondidos]) => {
    try { localStorage.setItem(`treinos:${uid}:preferencias`, JSON.stringify({ painelDoInicio: { ordem: [], escondidos, meus: {} } })); } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, o.escondidos ?? []] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: TODAS, pagamentosHabilitados: true, retornoHabilitado: true, regrasAtencaoHabilitada: true,
      perfil: { id: 'p1', nome: 'Perfil fictício', acessoTotal: !o.meus },
    }, o.passos ? { primeirosPassos: null } : undefined)),
    'GET /painel': { corpo: PAINEL },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 4, EM_CONTATO: 4, EM_NEGOCIACAO: 2 }, abertas: 10, todas: 10, retornosAtrasados: 1, retornosHoje: 1 } },
    'GET /inscricoes/configuracao': { corpo: { aberta: false, codigo: null, link: null, responsavelId: null, texto: null, versao: null } },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /trocas-de-exercicio/pendentes': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, trocas: [] } },
    'GET /notas-de-exercicio/avisos': { corpo: { avisos: [AVISO], totalParaVer: 1 } },
    'GET /agenda/agendas': { corpo: [] },
    'GET /agenda/compromissos': { corpo: [] },
    'GET /financeiro/painel': { corpo: PAINEL_COM_DADOS },
    'GET /financeiro/inadimplentes/por-aluno': { corpo: INADIMPLENTES },
  });
  // Com a fonte segurada, o `load` da página nunca viria: ela é pedida junto com a área, antes de ele disparar.
  await page.goto('/treinador', { waitUntil: o.fonteSegurada ? 'commit' : 'load' });
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible({ timeout: 20_000 });
  return api;
}

interface Cabecalho { titulo: string; vao: number; altura: number; linhasDoTitulo: number; cortado: boolean }

/** Cada cartão com título (h2): a linha divisória é a borda de baixo do ancestral mais próximo do título que tem borda. */
const medir = (page: Page): Promise<Cabecalho[]> => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid="cartao"]')].flatMap((cartao) => {
  const h = cartao.querySelector<HTMLElement>('[role="heading"][aria-level="2"], h2');
  if (!h) return [];
  let faixa = h.parentElement;
  while (faixa && faixa !== cartao && !(parseFloat(getComputedStyle(faixa).borderBottomWidth) > 0)) faixa = faixa.parentElement;
  if (!faixa || faixa === cartao) return [{ titulo: `${h.textContent} (sem linha divisória)`, vao: Infinity, altura: 0, linhasDoTitulo: 0, cortado: false }];
  const t = h.getBoundingClientRect(); const f = faixa.getBoundingClientRect();
  return [{
    titulo: h.textContent ?? '', vao: Math.round(f.bottom - t.bottom), altura: Math.round(f.height),
    linhasDoTitulo: Math.round(t.height / parseFloat(getComputedStyle(h).lineHeight)),
    cortado: h.scrollWidth > h.clientWidth,
  }];
}));

/** Espera o layout assentar (duas leituras iguais) e confere todos os cartões. `minimo`: sem ele, a conferência passaria vazia. */
async function conferir(page: Page, onde: string, minimo = 12) {
  await expect(page.locator('[data-testid^="bloco-do-inicio-"]')).toHaveCount(minimo);
  await expect(page.locator('[data-testid^="bloco-do-inicio-"] [role="progressbar"]')).toHaveCount(0);
  let antes = '';
  await expect.poll(async () => {
    const agora = JSON.stringify(await medir(page));
    const igual = agora === antes;
    antes = agora;
    return igual;
  }, { intervals: [300] }).toBe(true);
  const m = await medir(page);
  if (process.env.CABECALHO_DEPURAR) console.log(`[cabecalho] ${onde}: ${m.map((c) => `${c.titulo} ${c.vao}/${c.altura}`).join(' | ')}`);
  // A captura espera a fonte: no caso da fonte atrasada, travaria.
  if (process.env.CAPTURAS && !onde.includes('fonte')) await page.screenshot({ path: `${process.env.CAPTURAS}/cabecalho-${onde.replace(/\W+/g, '-')}.png` });
  expect(m.length).toBeGreaterThanOrEqual(minimo);
  expect.soft(m.filter((c) => c.vao > VAO_MAXIMO).map((c) => `${c.titulo}: ${c.vao} px`), `vão do título à linha, ${onde}`).toEqual([]);
  expect.soft(m.filter((c) => c.linhasDoTitulo !== 1).map((c) => c.titulo), `título em uma linha, ${onde}`).toEqual([]);
  expect.soft([...new Set(m.map((c) => c.altura))], `uma altura só de cabeçalho, ${onde}`).toHaveLength(1);
  // Quem cede o lugar é a descrição: nenhum título de fábrica corta; no celular, só o mais longo deles pode ganhar o "…".
  const podeCortar = page.viewportSize()!.width < 768 ? ['Recebido e lançamentos'] : [];
  expect.soft(m.filter((c) => c.cortado && !podeCortar.includes(c.titulo)).map((c) => c.titulo), `título inteiro, ${onde}`).toEqual([]);
  const altura = async (nome: string) => (await page.getByRole('button', { name: nome, exact: true }).boundingBox())!.height;
  expect.soft(await altura('Marcar na agenda'), `"Marcar" da altura do ícone ao lado, ${onde}`).toBe(await altura('Abrir agenda'));
}

for (const [arranjo, escondidos] of Object.entries(ARRANJOS)) {
  const blocos = 13 - escondidos.length;
  for (const largura of [390, ...LARGURAS]) {
    for (const meus of [false, true]) {
      test(`cabeçalho sem vazio: ${arranjo}, ${largura} px, ${meus ? 'só os meus' : 'todos'}`, async ({ page }) => {
        const { errosDaPagina } = await abrir(page, largura, { escondidos, meus });
        await conferir(page, `${largura} px ${meus ? 'meus' : 'todos'}`, blocos);
        expect(errosDaPagina).toEqual([]);
      });
    }
  }

  test(`cabeçalho sem vazio ao redimensionar sem recarregar: ${arranjo}`, async ({ page }) => {
    await abrir(page, 1366, { escondidos });
    await conferir(page, 'abriu em 1366', blocos);
    // A janela arrastada entre monitores: 1366 → 3440 → 1366, direto e passando pelas larguras do meio (a coluna estreita entra).
    for (const largura of [3440, 1366, 1280, 390, 1536, 1920, 2560, 3440, 1366]) {
      await page.setViewportSize({ width: largura, height: ALTURA[largura] });
      await conferir(page, `redimensionou para ${largura}`, blocos);
    }
  });
}

test('cabeçalho sem vazio com os Primeiros passos no topo', async ({ page }) => {
  await abrir(page, 1366, { passos: true });
  await expect(page.getByRole('heading', { name: 'Primeiros passos', level: 2 })).toBeVisible();
  await conferir(page, '1366 com os Primeiros passos', 13);
  await page.setViewportSize({ width: 3440, height: 1440 });
  await conferir(page, '3440 com os Primeiros passos', 13);
  await page.setViewportSize({ width: 390, height: 844 });
  await conferir(page, '390 com os Primeiros passos', 13);
});

// O app espera a fonte por até 6 s e abre com a do sistema se ela não vier; ela troca com a tela já montada.
for (const largura of [1366, 3440]) {
  test(`cabeçalho sem vazio com a fonte chegando depois da tela (${largura} px)`, async ({ page }) => {
    let soltar = () => {};
    const segurada = new Promise<void>((pronto) => { soltar = pronto; });
    await page.route(/\.(ttf|otf|woff2?)(\?|$)/, async (rota) => { await segurada; await rota.continue(); });
    const fonteDoTitulo = () => page.evaluate(() => document.fonts.check('18px Geist_600SemiBold'));
    await abrir(page, largura, { escondidos: ['semRegistro'], fonteSegurada: true });
    // Sem isto a conferência passaria vazia: a tela tem de estar montada antes da fonte.
    expect(await fonteDoTitulo()).toBe(false);
    await conferir(page, `${largura} com a fonte do sistema`, 12);
    soltar();
    await expect.poll(fonteDoTitulo).toBe(true);
    await conferir(page, `${largura} com a fonte atrasada`, 12);
  });
}
