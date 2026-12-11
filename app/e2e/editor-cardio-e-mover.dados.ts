import { expect, type Page } from '@playwright/test';

import type { ConteudoTreino, Exercicio, Receita } from '../src/api/tipos';
import { exercicio, serie, sessao as sessaoDoPlano } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Dados e abertura do modelo de semana usado por `editor-cardio-e-mover-01-12.spec.ts` e pelas capturas de 01/12
 * (R1128-C11, C12, C13; a onda 2, C01 e C16, passa o próprio conteúdo). Segunda com uma remada e uma bike (com cadência e isometria que ficaram gravadas, que o cardio não
 * mostra) e quarta com um supino. A biblioteca traz os cardios padrão (Bike, Caminhada, Corrida). Só dados fictícios.
 */
export const ID = 'm0000000-0000-4000-8000-0000000001c1';
const cardio = (n: number, nome: string, tipoDeCardio: Exercicio['tipoDeCardio']): Exercicio => ({
  id: `e${n}000000-0000-4000-8000-0000000001c1`, nome, grupoMuscular: null, equipamento: null, modalidade: 'CARDIO', videoUrl: null,
  observacoes: null, origem: 'MANUAL', imagens: [], imagemPropriaEm: null, tipoDeCardio, medidasDeCardio: ['DISTANCIA', 'RITMO'],
} as Exercicio);
export const BIBLIOTECA: Exercicio[] = [cardio(1, 'Bike', 'BIKE'), cardio(2, 'Caminhada', 'OUTRO'), cardio(3, 'Corrida', 'CORRIDA_AO_AR_LIVRE')];

const blocoContinuo = (uid: string) => serie(uid, { tipo: null, repsMin: null, repsMax: null, carga: null,
  cardio: { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: 2, intervalos: null } });

export function conteudoInicial(): ConteudoTreino {
  return { objetivo: null, orientacoes: null, sessoes: [
    sessaoDoPlano('seg', [
      exercicio('remada', { nome: 'Remada fictícia', modalidade: 'LIVRE', series: [serie('r1', { descansoSegundos: 90 })] }),
      exercicio('bike', { exercicioId: BIBLIOTECA[0].id, nome: 'Bike fictícia', modalidade: 'CARDIO', unidade: 'nenhuma', progressao: false,
        cadencia: '3-1-1-0', isometriaSegundos: 10, series: [blocoContinuo('b1')] }),
    ], [], { nome: 'Segunda - Costas', diaSemana: 1 }),
    sessaoDoPlano('qua', [exercicio('supino', { nome: 'Supino fictício', modalidade: 'LIVRE', series: [serie('p1', { descansoSegundos: 90 })] })], [],
      { nome: 'Quarta - Peito', diaSemana: 3 }),
  ] };
}

export type Tema = 'CLARO' | 'ESCURO';

export async function abrirModelo(page: Page, largura: number, tema: Tema = 'CLARO', conteudo: ConteudoTreino = conteudoInicial()) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1000 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  let atual: Receita = { id: ID, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Semana fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1,
    conteudo };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'BIBLIOTECA_LER'], cardioIntervaladoHabilitado: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios': { corpo: BIBLIOTECA },
    [`GET /receitas/${ID}`]: (_p, route) => json(route, atual),
    [`PUT /receitas/${ID}/conteudo`]: (p, route) => {
      atual = { ...atual, ...(p.corpo as Receita), versao: atual.versao + 1 };
      return json(route, atual);
    },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID}/editar`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true }).first()).toBeVisible();
  return api;
}

/** Duas colunas (lista + inspetor) a partir de 960 px de conteúdo; abaixo, cartões empilhados que abrem um por vez. */
export async function abrirExercicio(page: Page, largura: number, n: number, total: number, nome: string) {
  if (largura >= 1280) await page.getByRole('button', { name: new RegExp(`^Exercício ${n} de ${total}: ${nome}`) }).click();
  else await page.getByRole('button', { name: `Editar ${nome}`, exact: true }).click();
}
