import { expect, type Locator, type Page } from '@playwright/test';

import type { Carga, ConteudoTreino, PlanoDetalhe, Receita, Serie } from '../../../src/api/tipos';
import { json, type RespostasApi } from '../../api-falsa';
import { CONTEUDO_TREINO, criarSerie, PLANO_TREINO_ID, rotasTreino } from '../fatia-01-treino-dieta';
import { prepararTreinadoraAurora } from '../seed-base-aurora';
import { prepararPaginaParaVideo } from './gravador-fluxo';

export const ROTA_EDITOR = `/treinador/treinos/${PLANO_TREINO_ID}/editar`;

/** Cópia do plano do Lucas sem as séries indicadas (o que o fluxo vai adicionar). */
export function treinoSemSeries(...uids: string[]): ConteudoTreino {
  const c = structuredClone(CONTEUDO_TREINO);
  for (const s of c.sessoes) for (const e of s.exercicios) e.series = e.series.filter((x) => !uids.includes(x.uid));
  return c;
}

/** Cópia do plano do Lucas com uma mudança. */
export function treinoCom(mudar: (c: ConteudoTreino) => void): ConteudoTreino {
  const c = structuredClone(CONTEUDO_TREINO);
  mudar(c);
  return c;
}

/**
 * Estado final do P01: o `CONTEUDO_TREINO` com a série de trabalho do supino (s-a1-6) em "Carga de trabalho (WS)".
 * O editor não oferece "% da WS" na série de trabalho (só "Carga de trabalho" e "Carga fixa"), então os 80% a 85% do
 * `CONTEUDO_TREINO` não se montam pela tela; a diferença vai no relatório do P01.
 */
export const ESPERADO_P01 = treinoCom((c) => {
  const s = c.sessoes[0].exercicios[0].series.find((x) => x.uid === 's-a1-6')!;
  s.carga = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null };
});

/**
 * Sessão da Marina no editor do treino do Lucas, com o rascunho `rascunho` e o "Salvar rascunho" gravando em `salvos`
 * (o conteúdo que a tela mandou, para conferir o estado final).
 */
export async function abrirEditorDoLucas(page: Page, rascunho: ConteudoTreino, extras: RespostasApi = {}) {
  await prepararPaginaParaVideo(page);
  const rotas = rotasTreino();
  const chave = `GET /planos-treino/${PLANO_TREINO_ID}`;
  const detalhe = (rotas[chave] as { corpo: PlanoDetalhe<ConteudoTreino> }).corpo;
  const salvos: ConteudoTreino[] = [];
  rotas[chave] = { corpo: { ...detalhe, rascunho } };
  rotas[`PUT /planos-treino/${PLANO_TREINO_ID}/rascunho`] = (p, route) => {
    const corpo = p.corpo as { conteudo: ConteudoTreino };
    salvos.push(corpo.conteudo);
    return json(route, { ...detalhe, rascunho: corpo.conteudo, plano: { ...detalhe.plano, versao: detalhe.plano.versao + 1, rascunhoAlteradoDepoisDePublicar: true } });
  };
  const api = await prepararTreinadoraAurora(page, { rotasExtras: { ...rotas, ...extras } });
  await page.goto(ROTA_EDITOR);
  await expect(page.getByText('Membros Superiores — Força e Hipertrofia', { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId('bloco-aberto')).toBeVisible();
  return { api, salvos };
}

const pct = (min: number, max: number | null = null): Carga => ({ modo: 'PERCENTUAL_WS', percentualMin: min, percentualMax: max });
const ws = (): Carga => ({ modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null });
const aquec = (uid: string) => criarSerie(uid, { tipo: 'WARM_UP', repsMin: 10, repsMax: 15, carga: null, esforco: null, descansoSegundos: 60 });
const fs = (uid: string, min: number, max: number | null = null) =>
  criarSerie(uid, { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: pct(min, max), esforco: null, descansoSegundos: 90 });
const trabalho = (uid: string, min = 3, max = 6, rir = 0) => criarSerie(uid, { repsMin: min, repsMax: max, carga: ws(), esforco: { rir, rpe: null }, descansoSegundos: 180 });
const backOff = (uid: string) => criarSerie(uid, { tipo: 'BACK_OFF', repsMin: 6, repsMax: 8, carga: pct(85), esforco: { rir: 1, rpe: null }, descansoSegundos: 120 });

function receitaDeSeries(id: string, nome: string, descricao: string | null, series: Serie[], origem: Receita['origem'] = 'PADRAO', ordem = 0): Receita {
  return { id, tipo: 'SERIES', origem, nome, descricao, conteudo: { series }, ordem, pastaId: null, versao: 1 };
}

/** As receitas de séries padrão (nomes e descrições das `ReceitasPadrao` da API) e uma da consultoria. */
export const RECEITAS_DE_SERIES: Receita[] = [
  receitaDeSeries('rc-1', 'Aquecimento + 3 FS + WS + 2 Back off 85%', 'Aquecimento, FS 3x3 (50/70/85 a 90%), WS 1x3-6, Back off 2x6-8 (85%).',
    [aquec('r1-1'), fs('r1-2', 50), fs('r1-3', 70), fs('r1-4', 85, 90), trabalho('r1-5'), backOff('r1-6'), backOff('r1-7')], 'PADRAO', 1),
  receitaDeSeries('rc-2', '3 FS + WS + 2 Back off 85%', 'FS 3x3 (50/70/85 a 90%), WS 1x3-6, Back off 2x6-8 (85%).',
    [fs('r2-1', 50), fs('r2-2', 70), fs('r2-3', 85, 90), trabalho('r2-4'), backOff('r2-5'), backOff('r2-6')], 'PADRAO', 2),
  receitaDeSeries('rc-3', '2 FS + WS + 2 Back off 85%', 'FS 2x3 (70/85 a 90%), WS 1x3-6, Back off 2x6-8 (85%).',
    [fs('r3-1', 70), fs('r3-2', 85, 90), trabalho('r3-3'), backOff('r3-4'), backOff('r3-5')], 'PADRAO', 3),
  receitaDeSeries('rc-4', '2 FS + 2 WS', 'FS 2x3 (70/85 a 90%), WS 2x3-6, sem back off.',
    [fs('r4-1', 70), fs('r4-2', 85, 90), trabalho('r4-3'), trabalho('r4-4')], 'PADRAO', 4),
  receitaDeSeries('rc-5', '1 FS + 2 WS', 'FS 1x3-5 (85%), WS 2x3-6.', [fs('r5-1', 85), trabalho('r5-2'), trabalho('r5-3')], 'PADRAO', 5),
  receitaDeSeries('rc-6', 'Séries simples 3x8-12', 'Sem FS: 3 séries de trabalho de 8 a 12, 2 RIR.',
    [trabalho('r6-1', 8, 12, 2), trabalho('r6-2', 8, 12, 2), trabalho('r6-3', 8, 12, 2)], 'PADRAO', 6),
  receitaDeSeries('rc-7', 'Força com back off — Aurora', 'A base dos treinos de força da consultoria.',
    [aquec('r7-1'), fs('r7-2', 70), trabalho('r7-3', 6, 8, 1), trabalho('r7-4', 6, 8, 1), backOff('r7-5')], 'CONSULTORIA', 7),
];

/**
 * Rotas das receitas de séries: a lista (com memória, para a receita salva aparecer) e o "Salvar como receita", que grava
 * em `criadas` o corpo que a tela mandou.
 */
export function rotasDeReceitas(criadas: unknown[]): RespostasApi {
  const lista = [...RECEITAS_DE_SERIES];
  return {
    'GET /receitas': (_p, route) => json(route, lista),
    'GET /pastas-modelos': { corpo: [] },
    'POST /receitas': (p, route) => {
      const corpo = p.corpo as { nome: string; descricao: string | null; conteudo: unknown };
      criadas.push(corpo);
      const nova = receitaDeSeries(`rc-${lista.length + 1}`, corpo.nome, corpo.descricao, (corpo.conteudo as { series: Serie[] }).series, 'CONSULTORIA', lista.length + 1);
      lista.push(nova);
      return json(route, nova, 201);
    },
  };
}

/** Rola o contêiner do editor até o topo de `alvo` ficar em `y` (px da janela). */
export async function rolarAte(alvo: Locator, y: number): Promise<void> {
  await alvo.first().evaluate((el, yAlvo) => {
    let pai = el.parentElement;
    while (pai && pai !== document.body) {
      const st = getComputedStyle(pai);
      if (/(auto|scroll)/.test(st.overflowY) && pai.scrollHeight > pai.clientHeight) {
        pai.scrollTop = Math.max(0, pai.scrollTop + el.getBoundingClientRect().top - yAlvo);
        return;
      }
      pai = pai.parentElement;
    }
    window.scrollBy(0, el.getBoundingClientRect().top - yAlvo);
  }, y);
  await alvo.page().waitForTimeout(300);
}

/**
 * JSON com as chaves em ordem, sem os `uid` das séries (a série nova ganha uid aleatório), sem o `equipamento` do exercício
 * (a tela não o manda: a API o copia da biblioteca ao publicar) e com campo ausente igual a `null`.
 */
function canonico(v: unknown, chave = ''): unknown {
  if (Array.isArray(v)) return v.map((x) => canonico(x, chave));
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const fora = (k: string) => (chave === 'series' && k === 'uid') || (chave === 'exercicios' && k === 'equipamento') || o[k] == null;
    return Object.fromEntries(Object.keys(o).sort().filter((k) => !fora(k)).map((k) => [k, canonico(o[k], k)]));
  }
  return v;
}

/** Caminhos onde o conteúdo salvo difere do `CONTEUDO_TREINO` (vazio = estado final igual ao que o aluno vê). */
export function diferencasDoFinal(salvo: ConteudoTreino, esperado: ConteudoTreino = CONTEUDO_TREINO): string[] {
  const dif: string[] = [];
  const andar = (a: unknown, b: unknown, caminho: string) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      const chaves = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
      for (const k of chaves) andar((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${caminho}.${k}`);
      return;
    }
    dif.push(`${caminho}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
  };
  andar(canonico(salvo), canonico(esperado), 'conteudo');
  return dif;
}
