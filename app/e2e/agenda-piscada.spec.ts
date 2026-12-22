import { expect, type Locator, type Page, test } from '@playwright/test';

import { json, PERMISSOES_TREINADOR, type PedidoFalso, type Resposta, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { API_DA_AGENDA } from './sem-faixa-vazia/dados-a/agenda-e-comunidade';

/**
 * Agenda sem piscar (21/12): trocar Dia, Semana, Mês e Ano não remonta nem redimensiona a coluna da esquerda e a barra, não
 * mostra quadro vazio, não repete chamada com o período em memória e leva menos de 100 ms; as setas usam o período vizinho já
 * carregado; Dia e Semana abrem na hora certa sem rolar depois; e a janela "Criar" tem a mesma altura nos dois tipos. A API
 * falsa responde com atraso para um quadro vazio aparecer. Relógio em segunda, 19/10/2026, 12:00. Só dados fictícios.
 */
const LARGURAS = [[1280, 900], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440], [390, 844]] as const;
const VISOES = ['Mês', 'Ano', 'Dia', 'Semana'] as const;
const ATRASO = 250;

interface Quadro { t: number; visao: string; vazio: boolean; topo: string; esquerda: string; area: string; opacidade: number; rolagem: number }
interface NaPagina { quadros: Quadro[]; clique: number; marcados: Element[] }

/** Toda leitura da agenda responde depois de `ATRASO` ms, como numa rede de verdade. */
function comAtraso(rotas: RespostasApi): RespostasApi {
  const lenta = (resposta: Resposta): Resposta => async (p, route) => {
    await new Promise((r) => setTimeout(r, ATRASO));
    await (typeof resposta === 'function' ? resposta(p, route) : json(route, resposta.corpo ?? null, resposta.status));
  };
  return Object.fromEntries(Object.entries(rotas).map(([rota, resposta]) => [rota, lenta(resposta)]));
}

async function abrir(page: Page, caminho = '/treinador/agenda') {
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR', 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 2, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 2, alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [] } },
    ...comAtraso(API_DA_AGENDA),
  });
  await page.goto(caminho);
  await expect(page.getByRole('radiogroup', { name: 'Visão do calendário' })).toBeVisible();
  await expect.poll(() => temConteudo(page)).toBe(true);
  return api;
}

/** Algo da visão aberta está desenhado (dia, item, mês), em qualquer uma das quatro. */
const CONTEUDO = /Abrir (o dia|compromisso|evento|janeiro)|de 2026, (hoje, )?(nada marcado|\d+ ite)/.source;
const temConteudo = (page: Page) => page.evaluate((fonte) => [...document.querySelectorAll('[aria-label]')]
  .some((e) => new RegExp(fonte).test(e.getAttribute('aria-label') ?? '')), CONTEUDO);
const daAgenda = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo === 'GET' && /^\/(agenda|atualizacoes|painel$|responsaveis)/.test(p.caminho))
  .map((p) => `${p.caminho}?${p.busca.toString()}`);
/** Espera a rede da agenda ficar parada (as pré-cargas terminaram). */
async function redeParada(pedidos: PedidoFalso[]) {
  let antes = -1;
  await expect.poll(() => { const igual = pedidos.length === antes; antes = pedidos.length; return igual; }, { intervals: [ATRASO * 3] }).toBe(true);
}

/** Grava cada quadro da tela: se o conteúdo sumiu e onde estão a barra e a coluna da esquerda. */
async function gravarQuadros(page: Page) {
  await page.evaluate((fonte) => {
    const w = window as unknown as NaPagina;
    const daVisao = new RegExp(fonte);
    w.quadros = [];
    w.clique = 0;
    const caixa = (e: Element | null) => {
      if (!e) return 'sumiu';
      const r = e.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map(Math.round).join(',');
    };
    const barra = () => document.querySelector('[role="radiogroup"][aria-label="Visão do calendário"]');
    const esquerda = () => document.querySelector('[data-testid="lateral-da-agenda"]');
    w.marcados = [barra(), esquerda()].filter((e): e is Element => !!e);
    document.addEventListener('click', () => { w.clique = performance.now(); }, true);
    const quadro = () => {
      const area = document.querySelector('[data-testid="conteudo-da-agenda"]');
      const conteudo = [...document.querySelectorAll('[aria-label]')].some((e) => daVisao.test(e.getAttribute('aria-label') ?? ''));
      // A grade de horários: a caixa que rola em volta dos blocos.
      const grade = document.querySelector('[data-testid="pista-dos-blocos"]')?.parentElement?.parentElement?.parentElement;
      w.quadros.push({
        t: performance.now(), visao: barra()?.querySelector('[aria-checked="true"]')?.textContent ?? '', vazio: !conteudo, topo: caixa(barra()), esquerda: caixa(esquerda()),
        area: caixa(area), opacidade: area ? Number(getComputedStyle(area).opacity) : 1, rolagem: grade?.scrollTop ?? 0,
      });
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }, CONTEUDO);
}

async function trocarPara(page: Page, visao: string) {
  await page.evaluate(() => { (window as unknown as NaPagina).quadros = []; });
  await page.getByRole('radiogroup', { name: 'Visão do calendário' }).getByRole('radio', { name: visao, exact: true }).click();
  await expect(page.getByRole('radio', { name: visao, exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => temConteudo(page)).toBe(true);
  await page.waitForTimeout(ATRASO + 200);
  return page.evaluate((alvo) => {
    const w = window as unknown as NaPagina;
    const depois = w.quadros.filter((q) => q.t >= w.clique);
    const nova = depois.filter((q) => q.visao === alvo && !q.vazio);
    return {
      ms: Math.round((nova[0]?.t ?? Infinity) - w.clique),
      vazios: depois.filter((q) => q.vazio).length,
      areas: [...new Set(nova.map((q) => q.area))],
      rolagens: [...new Set(nova.map((q) => q.rolagem))],
      topos: [...new Set(w.quadros.map((q) => q.topo))],
      esquerdas: [...new Set(w.quadros.map((q) => q.esquerda))],
      opacidadeMinima: Math.min(...depois.map((q) => q.opacidade)),
      remontou: w.marcados.some((e) => !e.isConnected),
    };
  }, visao);
}

for (const [largura, altura] of LARGURAS) {
  test.describe(`agenda sem piscar em ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('trocar de visão: nenhum quadro vazio, esquerda e topo parados, zero chamada repetida', async ({ page }) => {
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page);
      await redeParada(pedidos);
      const naAbertura = daAgenda(pedidos);
      // Aquece o Ano (a pré-carga já o trouxe) e volta à Semana antes de medir.
      await gravarQuadros(page);
      const medidas: Record<string, Awaited<ReturnType<typeof trocarPara>>> = {};
      for (const visao of VISOES) medidas[visao] = await trocarPara(page, visao);
      await redeParada(pedidos);
      const depois = daAgenda(pedidos).slice(naAbertura.length);
      if (process.env.MEDIR) console.log(JSON.stringify({ largura, naAbertura, depois, medidas }, null, 1));

      expect(new Set(naAbertura).size, `pedidos repetidos ao abrir: ${naAbertura.join(' | ')}`).toBe(naAbertura.length);
      // Trocar com o período em memória não repete nada: só saem, uma vez, os anos vizinhos (as setas do Ano), que ninguém tinha pedido.
      expect(depois.filter((p) => !/de=(2025|2027)-01-01/.test(p)), 'chamadas ao trocar de visão com o período em memória').toEqual([]);
      expect(new Set(depois).size, `pedidos repetidos ao trocar: ${depois.join(' | ')}`).toBe(depois.length);
      for (const visao of VISOES) {
        const m = medidas[visao];
        expect(m.ms, `${visao}: tempo do clique ao primeiro quadro da visão`).toBeLessThan(100);
        expect(m.opacidadeMinima, `${visao}: esmaecer nunca apaga o conteúdo`).toBeGreaterThanOrEqual(0.4);
        expect(m.rolagens, `${visao}: a grade rolou depois de desenhar`).toHaveLength(1);
        // PC: a área da direita tem a mesma caixa nas quatro visões.
        if (largura >= 768) expect(m.areas, `${visao}: a área mudou de tamanho`).toEqual(medidas['Mês'].areas);
        expect(m.vazios, `${visao}: quadros vazios`).toBe(0);
        expect(m.remontou, `${visao}: a barra ou a coluna remontou`).toBe(false);
        expect(m.topos, `${visao}: a barra mudou de lugar`).toHaveLength(1);
        expect(m.esquerdas, `${visao}: a coluna mudou`).toHaveLength(1);
      }
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test.describe('setas, voltar e movimento reduzido', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('as setas usam o período vizinho já carregado e o voltar desfaz a troca de visão sem remontar', async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page);
    await redeParada(pedidos);
    await gravarQuadros(page);
    await trocarPara(page, 'Mês');
    await redeParada(pedidos);
    const janela = (de: string) => daAgenda(pedidos).filter((p) => p.startsWith('/agenda/compromissos?') && p.includes(`de=${de}`)).length;
    expect([janela('2026-08-31'), janela('2026-09-28'), janela('2026-10-26')]).toEqual([1, 1, 1]);
    await page.evaluate(() => { (window as unknown as NaPagina).quadros = []; });
    await page.getByRole('button', { name: 'Próximo mês', exact: true }).click();
    // O título da barra e o do mini calendário.
    await expect(page.getByRole('heading', { name: 'Novembro de 2026', exact: true })).toHaveCount(2);
    expect(await page.evaluate(() => (window as unknown as NaPagina).quadros.filter((q) => q.vazio).length)).toBe(0);
    await redeParada(pedidos);
    // Novembro veio da memória; só dezembro (o vizinho novo) foi à rede.
    expect([janela('2026-10-26'), janela('2026-11-30')]).toEqual([1, 1]);
    await page.goBack();
    await expect(page.getByRole('radio', { name: 'Semana', exact: true })).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => (window as unknown as NaPagina).marcados.every((e) => e.isConnected))).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test('com movimento reduzido a troca é direta, sem esmaecer', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { pedidos } = await abrir(page);
    await redeParada(pedidos);
    await gravarQuadros(page);
    expect((await trocarPara(page, 'Mês')).opacidadeMinima).toBe(1);
  });
});

const abrirCriar = async (page: Page, tipo: string): Promise<Locator> => {
  await page.getByRole('button', { name: 'Criar', exact: true }).click();
  await page.getByRole('menu', { name: 'Criar' }).getByRole('menuitem', { name: new RegExp(`^${tipo}\\.`) }).click();
  const folha = page.getByRole('dialog', { name: 'Criar', exact: true });
  await expect(folha.getByRole('radio', { name: tipo, exact: true, checked: true })).toBeVisible();
  return folha;
};

for (const [largura, altura] of LARGURAS) {
  test.describe(`janela Criar em ${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('mesma altura e mesmo primeiro bloco nos dois tipos', async ({ page }) => {
      const { errosDaPagina } = await abrir(page);
      const folha = await abrirCriar(page, 'Compromisso com aluno');
      const medir = async () => {
        await page.waitForTimeout(400);
        return page.evaluate(() => {
          const d = document.querySelector('[role="dialog"]')!;
          const c = (e: Element) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), l: Math.round(r.width), a: Math.round(r.height) }; };
          const primeiro = document.querySelector('[data-testid="primeiro-bloco"]');
          const inicio = document.querySelector('input[aria-label="Início"]');
          return { janela: c(d), primeiro: primeiro ? c(primeiro) : null, inicio: inicio ? c(inicio) : null };
        });
      };
      const compromisso = await medir();
      await folha.getByRole('radio', { name: 'Evento pessoal', exact: true }).click();
      const evento = await medir();
      if (process.env.MEDIR) console.log(JSON.stringify({ largura, compromisso, evento }));
      expect(evento).toEqual(compromisso);
      expect(compromisso.primeiro).not.toBeNull();
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('trocar de tipo mantém data, hora, duração, repetição, local e notificações', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrir(page);
  const folha = await abrirCriar(page, 'Compromisso com aluno');
  await folha.getByLabel('Data', { exact: true }).fill('22/10/2026');
  await folha.getByRole('textbox', { name: 'Início', exact: true }).fill('09:00');
  await folha.getByRole('radio', { name: '45 min', exact: true }).click();
  await folha.getByLabel('Local (opcional)').fill('Sala 2');
  await folha.getByRole('button', { name: 'Adicionar notificação', exact: true }).click();
  await folha.getByRole('button', { name: /^Repetição: / }).click();
  await page.getByRole('dialog', { name: 'Repetição' }).getByRole('radio', { name: 'Toda semana', exact: true }).click();
  await folha.getByLabel('Quantas vezes').fill('6');
  const conferir = async () => {
    await expect(folha.getByLabel('Data', { exact: true })).toHaveValue('22/10/2026');
    await expect(folha.getByRole('textbox', { name: 'Início', exact: true })).toHaveValue('09:00');
    await expect(folha.getByRole('textbox', { name: 'Fim', exact: true })).toHaveValue('09:45');
    await expect(folha.getByRole('button', { name: 'Repetição: Toda semana. Escolher.', exact: true })).toBeVisible();
    await expect(folha.getByRole('checkbox', { name: 'Quinta-feira', exact: true })).toBeChecked();
    await expect(folha.getByLabel('Quantas vezes')).toHaveValue('6');
    await expect(folha.getByLabel('Local (opcional)')).toHaveValue('Sala 2');
    await expect(folha.getByText('Notificações · 2 de 5')).toBeVisible();
  };
  await conferir();
  await folha.getByRole('radio', { name: 'Evento pessoal', exact: true }).click();
  await conferir();
  await folha.getByRole('radio', { name: 'Compromisso com aluno', exact: true }).click();
  await conferir();
});
