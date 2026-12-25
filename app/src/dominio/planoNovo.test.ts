import type { ConteudoDieta, ConteudoTreino, PlanoNovo, Serie } from '../api/tipos';
import { agrupar } from './agrupamento';
import { escolhasPendentes, linhaDoBloco, resumoDoPlanoNovo, seloDaProposta, textoDaProposta } from './planoNovo';

const serie = (p: Partial<Serie> = {}): Serie => ({ uid: 's', tipo: 'NORMAL', repsMin: 8, repsMax: 12, descansoSegundos: 90, ...p }) as Serie;
const linha = (...series: Serie[]) => linhaDoBloco(agrupar(series)[0], null, '—');
const novo = (p: Partial<PlanoNovo> = {}): { novo: PlanoNovo; desfeita: boolean } => ({ desfeita: false, novo: { porQue: ['Três dias'], fontes: [], naoEncontrados: [], ...p } });
const falta = (uid: string) => ({ uid, onde: 'Treino A', nome: 'Remada fictícia', candidatos: [] });

it('a linha do bloco diz séries, repetições, descanso e carga; o que falta fica "—", nunca um valor inventado', () => {
  expect(linha(serie(), serie({ uid: 's2' }))).toBe('2 × 8 a 12 reps · Descanso 1 min 30 s · Carga —');
  expect(linha(serie({ repsMin: null, repsMax: null, descansoSegundos: null }))).toBe('1 × — reps · Descanso — · Carga —');
  expect(linhaDoBloco(agrupar([serie()])[0], null, 'Carga de trabalho')).toBe('1 × 8 a 12 reps · Descanso 1 min 30 s · Carga de trabalho');
});

it('o resumo conta o que está no plano, de treino ou de dieta', () => {
  const treino = { sessoes: [{ uid: 'a', nome: 'A', exercicios: [{ uid: 'e', nome: 'Supino', series: [serie(), serie()] }] }] } as unknown as ConteudoTreino;
  expect(resumoDoPlanoNovo(novo({ treino }))).toBe('1 sessão · 1 exercício · 2 séries');
  const dieta = { refeicoes: [{ uid: 'r', nome: 'Café', opcoes: [{ uid: 'o', rotulo: 'A', itens: [{ uid: 'i', nome: 'Aveia' }, { uid: 'j', nome: 'Leite' }] }] }] } as unknown as ConteudoDieta;
  expect(resumoDoPlanoNovo(novo({ dieta }))).toBe('1 refeição · 2 itens');
});

it('com item por escolher o selo diz quantos faltam, só enquanto a proposta está aberta', () => {
  const p = novo({ naoEncontrados: [falta('1'), falta('2')] });
  expect(escolhasPendentes(p)).toBe(2);
  expect(escolhasPendentes({ novo: null })).toBe(0);
  expect(seloDaProposta(p, 'ABERTA')).toEqual({ texto: 'Faltam 2 escolhas', tipo: 'atencao' });
  expect(seloDaProposta(novo({ naoEncontrados: [falta('1')] }), 'ABERTA').texto).toBe('Falta 1 escolha');
  expect(seloDaProposta(p, 'VENCIDA').texto).toBe('Venceu');
  expect(seloDaProposta(novo(), 'ABERTA').texto).toBe('Falta confirmar');
  expect(seloDaProposta({ ...novo(), desfeita: true }, 'APLICADA').texto).toBe('Desfeita');
});

it('o texto da situação separa criar um rascunho novo de mexer no que existe', () => {
  expect(textoDaProposta(novo(), 'ABERTA')).toContain('sem mexer no plano atual');
  expect(textoDaProposta({ ...novo(), desfeita: true }, 'APLICADA')).toContain('arquivado');
  expect(textoDaProposta({ desfeita: false }, 'ABERTA')).toContain('muda só o rascunho');
  expect(textoDaProposta({ desfeita: true }, 'APLICADA')).toBe('O rascunho voltou ao que era.');
});
