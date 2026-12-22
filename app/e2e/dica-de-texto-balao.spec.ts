import { expect, test, type Locator, type Page } from '@playwright/test';

import type { SessoesConcluidasResponse } from '../src/api/tipos';
import { dietaFalsa, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * Balão do ⓘ (`ui/DicaDeTexto`, PR #402): abre em cima quando o ⓘ está na metade de baixo da janela e embaixo na metade de
 * cima. Confere na tela renderizada, o que o jest (`DicaDeTexto.test.tsx`, com `measureInWindow` síncrono) não vê: o balão
 * inteiro dentro da janela, do lado certo, sem cobrir o ⓘ e por cima do resto (`elementFromPoint` no centro e nos cantos,
 * que pega corte por `overflow: hidden` e camada errada). Casos reais, com nome de exercício longo (> 36 caracteres):
 * - "Próximo" da barra fixa da execução (metade de baixo, abre em cima);
 * - ⓘ do nome na barra do treino em andamento, acima da navegação (metade de baixo, abre em cima);
 * - "Como o volume é contado" do resumo ao vivo, no topo da execução (metade de cima, abre embaixo).
 * O primeiro quadro depois de abrir é registrado em `[medida]` (o RN-web mede em `setTimeout(0)`), sem travar o teste: o
 * "montado" é a montagem no DOM, antes de qualquer pintura; só os "quadro N" foram à tela.
 * Dados fictícios; relógio em 19/10/2026, 12:00. Capturas em `testInfo.outputPath` e, com `E2E_CAPTURAS`, na pasta dada.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const BASE = process.env.E2E_CAPTURAS;
const LISTA = '/aluno/sessao/sx?data=2026-10-19';
const NOME_DO_ATUAL = 'Supino inclinado com halteres no banco articulado fictício';
const NOME_DO_PROXIMO = 'Remada unilateral apoiada no banco com pegada neutra e pausa fictícia';
const TAMANHOS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 1280, height: 800 },
] as const;

type Tamanho = { width: number; height: number };

async function abrir(page: Page, tamanho: Tamanho) {
  await page.setViewportSize(tamanho);
  await fixarHoje(page);
  await page.addInitScript(([usuario, prefs]) => {
    try { localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, { tema: 'ESCURO', contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA' }] as const);
  const sessoes = [sessaoFalsa('sx', 'Segunda - Costas', 1, 2)];
  const [primeiro, segundo] = sessoes[0]!.exercicios;
  sessoes[0]!.exercicios = [{ ...primeiro!, nome: NOME_DO_ATUAL }, { ...segundo!, nome: NOME_DO_PROXIMO }];
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
    const lote = (p.corpo as { registros: { id: string }[] }).registros;
    return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  };
  // "Concluir treino" ligado (`retornoHabilitado`): sem ele o resumo ao vivo, e o ⓘ do topo, não aparecem.
  return simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessoes)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': aceitar,
    'POST /aluno/sessoes-concluidas': aceitar,
    'POST /aluno/notas-de-exercicio': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    // Em 1280 a execução abre em colunas, com o histórico aberto (`aluno-layout-exercicio.spec.ts`): sem pontos.
    'GET /aluno/progresso': { corpo: [] },
    'GET /aluno/dieta': { corpo: dietaFalsa(2, null) },
    'GET /aluno/atualizacoes': { corpo: [] },
  });
}

/** "Começar treino" na lista do dia: abre a execução no primeiro exercício (o "Próximo" é o segundo, de nome longo). */
async function comecar(page: Page) {
  await page.goto(LISTA);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1/);
}

const DO_PROXIMO = 'Ver nome completo do próximo exercício';
const DA_BARRA = 'Ver nome completo do exercício em andamento';
const DO_VOLUME = 'Como o volume é contado';

interface Caixa { top: number; bottom: number; left: number; right: number }
interface Medida {
  botao: Caixa;
  balao: Caixa | null;
  texto: string;
  janela: { largura: number; altura: number };
  /** Pontos do balão (centro e cantos recuados) em que o elemento de cima não é o balão: cortado ou coberto. */
  encobertos: string[];
}

/**
 * O balão mora num portal fora do cartão (`ui/Balao`, PR #360) e leva `data-balao`; só um fica aberto por vez.
 */
function medir(botao: Locator): Promise<Medida> {
  return botao.evaluate((b) => {
    const caixa = (r: DOMRect) => ({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
    const balao = document.querySelector('[data-balao]');
    const r = balao?.getBoundingClientRect() ?? null;
    const encobertos: string[] = [];
    if (balao && r) {
      // Recuo de 6 px: dentro do canto arredondado (raio 12), que o teste de toque respeita.
      const pontos = [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]] as const;
      for (const [fx, fy] of pontos) {
        const x = r.left + 6 + fx * (r.width - 12);
        const y = r.top + 6 + fy * (r.height - 12);
        const el = document.elementFromPoint(x, y);
        if (!el || !balao.contains(el)) {
          encobertos.push(`(${Math.round(x)}, ${Math.round(y)}): ${el ? `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}"` : 'fora da janela'}`);
        }
      }
    }
    return { botao: caixa(b.getBoundingClientRect()), balao: r ? caixa(r) : null, texto: balao?.textContent ?? '', janela: { largura: innerWidth, altura: innerHeight }, encobertos };
  });
}

function ladoDe(m: Medida): 'acima' | 'abaixo' | 'sobre o ⓘ' | 'fechado' {
  if (!m.balao) return 'fechado';
  if (m.balao.bottom <= m.botao.top + 0.5) return 'acima';
  if (m.balao.top >= m.botao.bottom - 0.5) return 'abaixo';
  return 'sobre o ⓘ';
}

/** O ⓘ está na metade da janela que o caso pede (senão o teste não prova o lado). */
async function naMetade(botao: Locator, metade: 'de cima' | 'de baixo') {
  // Só depois de a tela parar (o ⓘ no mesmo lugar em duas leituras): logo após a navegação ele já conta como visível com a
  // barra ainda se arrumando (medido em 0), e um clique aí abre o balão antes do lugar final.
  let anterior = '';
  await expect.poll(async () => {
    const m = await medir(botao);
    const agora = JSON.stringify(m.botao);
    const parado = agora === anterior;
    anterior = agora;
    const centro = (m.botao.top + m.botao.bottom) / 2;
    if (!parado) return 'ainda se movendo';
    return centro > m.janela.altura / 2 ? 'de baixo' : 'de cima';
  }, { message: 'metade da janela em que o ⓘ está, já parado', intervals: [200] }).toBe(metade);
}

/** Balão aberto do lado `lado`, inteiro na janela, sem cobrir o ⓘ e por cima do resto; `texto` confere o conteúdo. */
async function conferirBalao(botao: Locator, lado: 'acima' | 'abaixo', caso: string, texto?: string) {
  // Espera o lado assentar (o primeiro quadro, antes da medida, é o registrado em `gravarQuadros`).
  await expect.poll(async () => ladoDe(await medir(botao)), { message: `lado do balão (${caso})` }).toBe(lado);
  const m = await medir(botao);
  console.log(`[medida] ${caso}: ${JSON.stringify(m)}`);
  const b = m.balao!;
  expect(b.top, `${caso}: topo do balão`).toBeGreaterThanOrEqual(0);
  expect(b.bottom, `${caso}: base do balão`).toBeLessThanOrEqual(m.janela.altura);
  expect(b.left, `${caso}: esquerda do balão`).toBeGreaterThanOrEqual(0);
  expect(b.right, `${caso}: direita do balão`).toBeLessThanOrEqual(m.janela.largura);
  const cobre = b.left < m.botao.right && b.right > m.botao.left && b.top < m.botao.bottom - 0.5 && b.bottom > m.botao.top + 0.5;
  expect(cobre, `${caso}: o balão cobre o ⓘ`).toBe(false);
  expect(m.encobertos, `${caso}: partes do balão cortadas ou cobertas`).toEqual([]);
  if (texto) expect(m.texto.replace(/\s+/g, ' ').trim()).toBe(texto);
}

/**
 * Antes de abrir: registra o balão no momento em que ele entra no DOM (a primeira montagem) e nos 4 quadros seguintes
 * (`requestAnimationFrame`, o que vai à tela). Lido por `quadrosGravados`.
 */
async function gravarQuadros(botao: Locator) {
  await botao.evaluate((b) => {
    const w = window as unknown as { __quadros: { quando: string; top: number; bottom: number; left: number; right: number; botaoTop: number; botaoBottom: number }[] };
    w.__quadros = [];
    const registrar = (quando: string) => {
      const balao = document.querySelector('[data-balao]');
      if (!balao) return;
      const r = balao.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      w.__quadros.push({ quando, top: r.top, bottom: r.bottom, left: r.left, right: r.right, botaoTop: rb.top, botaoBottom: rb.bottom });
    };
    let quadro = 0;
    const porQuadro = () => {
      registrar(`quadro ${quadro}`);
      quadro += 1;
      if (quadro < 4) requestAnimationFrame(porQuadro);
    };
    const observador = new MutationObserver(() => {
      if (!document.querySelector('[data-balao]')) return;
      registrar('montado');
      observador.disconnect();
      requestAnimationFrame(porQuadro);
    });
    observador.observe(document.body, { childList: true, subtree: true });
  });
}

async function quadrosGravados(page: Page, caso: string) {
  await expect.poll(() => page.evaluate(() => (window as unknown as { __quadros?: unknown[] }).__quadros?.length ?? 0), { message: `quadros do balão (${caso})` })
    .toBeGreaterThanOrEqual(5);
  const quadros = await page.evaluate(() => (window as unknown as { __quadros: { quando: string; top: number; bottom: number; left: number; right: number; botaoTop: number; botaoBottom: number }[] }).__quadros);
  const largura = page.viewportSize()!.width;
  const resumo = quadros.map((q) => {
    const lado = q.bottom <= q.botaoTop + 0.5 ? 'acima' : q.top >= q.botaoBottom - 0.5 ? 'abaixo' : 'sobre o ⓘ';
    const fora = q.left < 0 || q.right > largura ? `, fora da janela na horizontal (${Math.round(q.left)} a ${Math.round(q.right)})` : '';
    return `${q.quando}: ${lado}${fora}`;
  });
  console.log(`[medida] primeiros quadros (${caso}): ${resumo.join(' | ')}`);
  test.info().annotations.push({ type: 'primeiros quadros', description: `${caso}: ${resumo.join(' | ')}` });
}

async function capturar(page: Page, nome: string) {
  await page.screenshot({ path: test.info().outputPath(`${nome}.png`) });
  if (BASE) await page.screenshot({ path: `${BASE}/${nome}.png` });
}

for (const tamanho of TAMANHOS) {
  const sufixo = `${tamanho.width}x${tamanho.height}`;

  test(`(${sufixo}) "Próximo" com nome longo na barra fixa: o balão abre em cima, inteiro na janela, sem cobrir o ⓘ`, async ({ page }) => {
    const api = await abrir(page, tamanho);
    await comecar(page);
    const botao = page.getByRole('button', { name: DO_PROXIMO, exact: true });
    await expect(botao).toBeVisible();
    await naMetade(botao, 'de baixo');
    await gravarQuadros(botao);
    await botao.click();
    await quadrosGravados(page, `próximo ${sufixo}`);
    await conferirBalao(botao, 'acima', `próximo ${sufixo}`, NOME_DO_PROXIMO);
    await expect(botao).toHaveAttribute('aria-expanded', 'true');
    await capturar(page, `dica-proximo-${sufixo}`);
    // Esc fecha só o balão (WCAG 1.4.13); a barra continua.
    await page.keyboard.press('Escape');
    await expect.poll(async () => ladoDe(await medir(botao))).toBe('fechado');
    await expect(botao).toBeVisible();
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`(${sufixo}) barra do treino em andamento com nome longo: o balão abre em cima, acima da navegação, inteiro na janela`, async ({ page }) => {
    const api = await abrir(page, tamanho);
    await comecar(page);
    // Fora da execução a barra volta do aparelho (o andamento fica salvo).
    await page.goto('/aluno/treino');
    const barra = page.getByRole('region', { name: 'Treino em andamento' });
    await expect(barra).toBeVisible();
    const botao = barra.getByRole('button', { name: DA_BARRA, exact: true });
    await expect(botao).toBeVisible();
    await naMetade(botao, 'de baixo');
    await gravarQuadros(botao);
    await botao.click();
    await quadrosGravados(page, `barra ${sufixo}`);
    await conferirBalao(botao, 'acima', `barra ${sufixo}`, NOME_DO_ATUAL);
    await capturar(page, `dica-barra-${sufixo}`);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`(${sufixo}) ⓘ do volume no topo da execução (metade de cima): o balão abre embaixo, por cima das séries`, async ({ page }) => {
    const api = await abrir(page, tamanho);
    await comecar(page);
    const botao = page.getByRole('button', { name: DO_VOLUME, exact: true });
    await expect(botao).toHaveCount(1);
    await expect(botao).toBeVisible();
    await naMetade(botao, 'de cima');
    await gravarQuadros(botao);
    await botao.click();
    await quadrosGravados(page, `volume ${sufixo}`);
    await conferirBalao(botao, 'abaixo', `volume ${sufixo}`);
    await capturar(page, `dica-volume-${sufixo}`);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test.describe('no toque (celular)', () => {
  test.use({ hasTouch: true });

  test('(390x844) tocar no ⓘ do "Próximo": abre em cima sem o mouse (o caminho do celular); tocar de novo fecha', async ({ page }) => {
    const api = await abrir(page, { width: 390, height: 844 });
    await comecar(page);
    const botao = page.getByRole('button', { name: DO_PROXIMO, exact: true });
    await expect(botao).toBeVisible();
    await gravarQuadros(botao);
    await botao.tap();
    await quadrosGravados(page, 'próximo no toque 390x844');
    await conferirBalao(botao, 'acima', 'próximo no toque 390x844', NOME_DO_PROXIMO);
    await capturar(page, 'dica-proximo-toque-390x844');
    await botao.tap();
    await expect.poll(async () => ladoDe(await medir(botao))).toBe('fechado');
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
});
