import fs from 'node:fs';
import path from 'node:path';

import { expect, type Page } from '@playwright/test';

import type { DiaDeTreino, EuResponse, ExercicioPlano, PainelAluno, RegistroEnvio, Serie, SerieFeita, Sessao, TreinoAtual } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, rotasDePlacasETrocaLivre, sessao, simularApi, type PlacasETrocaFalsas, type RespostasApi } from './api-falsa';

/**
 * Dados e atalhos dos specs do aluno da frente "placas no aluno" (`placas-aluno.spec.ts` e `troca-livre.spec.ts`): um treino
 * "Pernas" na segunda, 19/10/2026, com Leg press (máquina, sem alternativa) e Supino (com uma alternativa), a biblioteca
 * simulada e a API falsa da frente (`rotasDePlacasETrocaLivre`). Só dados fictícios.
 */
export const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
export const LEG = 'e0000000-0000-4000-8000-0000000000c1';
export const HACK = 'e0000000-0000-4000-8000-0000000000c2';
export const SUPINO = 'e0000000-0000-4000-8000-0000000000c3';
export const SUPINO_HALTERES = 'e0000000-0000-4000-8000-0000000000c4';
export const ELEVACAO = 'e0000000-0000-4000-8000-0000000000c5';
export const ESTEIRA = 'e0000000-0000-4000-8000-0000000000c6';
export const AGACHAMENTO_ANTIGO = 'e0000000-0000-4000-8000-0000000000c7';

export const EXERCICIO_LEG = '/aluno/sessao/sa/ex-leg?data=2026-10-19';
export const EXERCICIO_SUPINO = '/aluno/sessao/sa/ex-sup?data=2026-10-19';
export const LISTA_DO_DIA = '/aluno/sessao/sa?data=2026-10-19';

const DE_TRABALHO = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null } as const;
const series = (prefixo: string, n: number): Serie[] =>
  Array.from({ length: n }, (_, i) => ({ uid: `${prefixo}-${i + 1}`, tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: DE_TRABALHO, esforco: null, descansoSegundos: null }));

function sessoesDoPlano() {
  const s = sessaoFalsa('sa', 'Pernas', 1, 2);
  const leg: ExercicioPlano = { ...s.exercicios[0]!, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', series: series('leg', 3), alternativas: [] };
  const supino: ExercicioPlano = {
    ...s.exercicios[1]!, uid: 'ex-sup', exercicioId: SUPINO, nome: 'Supino reto', modalidade: 'LIVRE', series: series('sup', 2),
    alternativas: [{ exercicioId: SUPINO_HALTERES, nome: 'Supino com halteres', videoUrl: null }],
  };
  return [{ ...s, exercicios: [leg, supino] }];
}

export const biblioteca = (): PlacasETrocaFalsas['biblioteca'] => [
  { id: LEG, nome: 'Leg press', grupoMuscular: 'Pernas', modalidade: 'MAQUINA' },
  { id: HACK, nome: 'Hack', grupoMuscular: 'Pernas', modalidade: 'MAQUINA' },
  { id: SUPINO, nome: 'Supino reto', grupoMuscular: 'Peito', modalidade: 'LIVRE' },
  { id: SUPINO_HALTERES, nome: 'Supino com halteres', grupoMuscular: 'Peito', modalidade: 'LIVRE' },
  { id: ELEVACAO, nome: 'Elevação pélvica', grupoMuscular: 'Glúteos', modalidade: 'LIVRE' },
  { id: ESTEIRA, nome: 'Esteira', grupoMuscular: null, modalidade: 'CARDIO' },
  { id: AGACHAMENTO_ANTIGO, nome: 'Agachamento antigo', grupoMuscular: 'Pernas', modalidade: 'LIVRE', ativo: false },
];

/** Série feita do histórico do servidor (em placas quando `placas` vem, com o peso dado). */
export const serieFeita = (id: string, serieUid: string, carga: number, repeticoes: number, placas?: { placas: number; peso: number }): SerieFeita => ({
  id, serieUid, tipo: 'WS', trabalho: true, carga, unidade: 'kg', repeticoes, concluida: true, observacao: null,
  placas: placas?.placas ?? null, pesoDaPlacaKg: placas?.peso ?? null,
});

/** Um dia do histórico com um exercício da sessão "Pernas". */
export const diaComExercicio = (data: string, exercicioUid: string, exercicioId: string, nome: string, feitas: SerieFeita[]): DiaDeTreino => ({
  data, sessoes: [{ sessaoUid: 'sa', sessao: 'Pernas', planoVersaoId: 't0000000-0000-4000-8000-000000000002', exercicios: [{ exercicioUid, exercicioId, nome, grupoMuscular: 'Pernas', series: feitas }] }],
});

export type Tema = import('../src/api/tipos').Tema;

export interface OpcoesDoAluno {
  largura?: number;
  tema?: Tema;
  /** Muda o estado da API falsa antes de abrir (histórico, placas, opção da consultoria). */
  estado?: Partial<PlacasETrocaFalsas>;
  /** O `GET /eu` do aluno (ex.: `alunoTrocaLivre: false`, `retornoHabilitado: true`). */
  eu?: Partial<EuResponse>;
  /** Mesmo estado de outra página (outro aparelho ou o recarregar). */
  f?: PlacasETrocaFalsas;
  /** Rotas a mais (vencem as da frente). */
  rotas?: (f: PlacasETrocaFalsas) => RespostasApi;
  /** Outro plano no lugar do "Pernas" (mesma sessão `sa` na segunda) e o arredondamento da metodologia (padrão 1 kg). */
  sessoes?: Sessao[];
  arredondamentoKg?: number;
}

/** Abre a API falsa do aluno com o treino "Pernas" e a frente das placas; não navega. */
export async function prepararAluno(page: Page, o: OpcoesDoAluno = {}) {
  await fixarHoje(page);
  await page.setViewportSize({ width: o.largura ?? 390, height: 900 });
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [ALUNO.id, o.tema] as const);
  const base = await sessaoDeAlunoComTreino(page, o.sessoes ?? sessoesDoPlano());
  const doPlano = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const painel = o.arredondamentoKg ? { ...doPlano, configuracao: { ...doPlano.configuracao, arredondamentoKg: o.arredondamentoKg } } : doPlano;
  const comRetorno = !!o.eu?.retornoHabilitado;
  const f: PlacasETrocaFalsas = o.f ?? {
    alunoId: ALUNO_ID, biblioteca: biblioteca(), trocaLivre: true, placas: [], dias: [], treino: painel.treino as TreinoAtual,
    painel: comRetorno ? { ...painel, anteriores: { ate: '2026-10-19', exercicios: {} } } : painel,
    ...o.estado,
  };
  const api = await simularApi(page, {
    ...base,
    ...(o.eu ? await sessao(page, ALUNO, o.eu) : {}),
    ...(comRetorno ? {
      'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
      'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
      'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    } : {}),
    'GET /aluno/progresso': (p, route) => json(route, f.dias.flatMap((d) => d.sessoes.flatMap((s) => s.exercicios
      .filter((e) => e.exercicioId === p.busca.get('exercicioId'))
      .map((e) => ({ data: d.data, maiorCargaTrabalho: Math.max(...e.series.map((x) => x.carga ?? 0)), repeticoes: e.series[0]?.repeticoes ?? null }))))),
    ...rotasDePlacasETrocaLivre(f),
    ...(o.rotas?.(f) ?? {}),
  });
  return { ...api, f };
}

/** Registros que a tela mandou no lote (inclusive os de tentativas que falharam). */
export const enviados = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]): RegistroEnvio[] =>
  pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/execucoes/lote').flatMap((p) => (p.corpo as { registros: RegistroEnvio[] }).registros);

/** O último registro enviado de uma série. */
export const ultimoDaSerie = (pedidos: Parameters<typeof enviados>[0], serieUid: string) => enviados(pedidos).filter((r) => r.serieUid === serieUid).at(-1);

/** Captura para o relatório, só com `E2E_CAPTURAS=<pasta fora do git>`. */
export async function capturar(page: Page, nome: string) {
  const base = process.env.E2E_CAPTURAS;
  if (!base) return;
  fs.mkdirSync(base, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(base, `${nome}.png`), fullPage: true });
}

export const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
