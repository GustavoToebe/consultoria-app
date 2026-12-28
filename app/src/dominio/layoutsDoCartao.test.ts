import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ExercicioPlano } from '../api/tipos';
import { numerosDoCartao } from './cartaoDoTreino';
import {
  fundosDoLayout,
  guardarLayoutDoCartao,
  LAYOUTS_DO_CARDIO,
  LAYOUTS_DO_CARTAO,
  motivoSemLayoutDeCardio,
  lerLayoutDoCartao,
  linhaDoTreino,
  listaDoCartao,
  melhoresSeries,
  motivoSemLayout,
  resumoEmUmaLinha,
  textoDaMelhorSerie,
  textoDaSequencia,
  ultimosSeteDias,
  type EntradaDasMelhores,
} from './layoutsDoCartao';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const exercicio = (uid: string, nome: string) => ({ uid, exercicioId: `ex-${uid}`, nome, series: [{ uid: `${uid}-1` }] }) as unknown as ExercicioPlano;
const feita = (carga: number | null, repeticoes: number) => ({ carga, repeticoes, concluida: true, etapas: null });

const exercicios = [exercicio('a', 'Puxada'), exercicio('b', 'Remada'), exercicio('c', 'Baixa'), exercicio('d', 'Rosca')];
const registros: Record<string, ReturnType<typeof feita>> = { 'a-1': feita(70, 10), 'b-1': feita(60, 8), 'c-1': feita(35, 12), 'd-1': feita(20, 10) };

const entrada: EntradaDasMelhores = {
  exercicios,
  metodologia: null,
  registroDe: (uid) => registros[uid],
  recordesDe: (e): ReturnType<EntradaDasMelhores['recordesDe']> =>
    e.uid === 'b' ? { 'b-1': [{ tipo: 'MAIOR_CARGA', carga: 60, repeticoes: 8, valor: 60 }] } : {},
  recordesDoPacote: { ate: '2026-12-01', exercicios: { 'ex-b': { maiorCarga: 55, maiorVolume: 440, repeticoesPorCarga: [] } } },
  registros: [
    // registrado depois do corte: vira a base do recorde
    { planoVersaoId: 'v', exercicioUid: 'b', serieUid: 'b-1', exercicioId: 'ex-b', data: '2026-12-14', ...feita(57.5, 8) },
    // o de hoje nesta linha não conta como anterior
    { planoVersaoId: 'v', exercicioUid: 'b', serieUid: 'b-1', exercicioId: 'ex-b', data: '2026-12-21', ...feita(60, 8) },
  ],
  versaoId: 'v',
  data: '2026-12-21',
};

it('melhores séries: recorde primeiro, com a diferença, até 3', () => {
  const linhas = melhoresSeries(entrada);
  expect(linhas.map((l) => l.nome)).toEqual(['Remada', 'Puxada', 'Baixa']);
  expect(textoDaMelhorSerie(linhas[0]!, 'kg')).toEqual({ serie: '60 kg × 8', aMais: '+2,5' });
  expect(textoDaMelhorSerie(linhas[1]!, 'kg').aMais).toBeNull();
});

it('melhores séries: a diferença só compara a mesma posição do seletor', () => {
  const naPosicao = (id: string) => ({ montagem: JSON.stringify({ perfil: { id, rotulo: id } }) });
  const linha = (data: string, carga: number, id: string) =>
    ({ planoVersaoId: 'v', exercicioUid: 'b', serieUid: 'b-2', exercicioId: 'ex-b', data, ...feita(carga, 8), ...naPosicao(id) });
  const linhas = melhoresSeries({
    ...entrada,
    recordesDe: (e): ReturnType<EntradaDasMelhores['recordesDe']> =>
      e.uid === 'b' ? { 'b-1': [{ tipo: 'MAIOR_CARGA', carga: 65, repeticoes: 8, valor: 65, perfilId: 'p5' }] } : {},
    recordesDoPacote: {
      ate: '2026-12-01',
      exercicios: {
        'ex-b': { maiorCarga: 50, maiorVolume: 400, repeticoesPorCarga: [] },
        'ex-b|p5': { maiorCarga: 60, maiorVolume: 480, repeticoesPorCarga: [] },
      },
    },
    registros: [linha('2026-12-14', 80, 'p3')],
  });
  expect(textoDaMelhorSerie(linhas[0]!, 'kg')).toEqual({ serie: '65 kg × 8', aMais: '+5' });
});

it('melhores séries: sem série com carga o layout fica indisponível', () => {
  const vazio = melhoresSeries({ ...entrada, registroDe: () => feita(null, 10), recordesDe: () => ({}) });
  expect(motivoSemLayout('melhores', { melhores: vazio, exercicios: [1] })).toBe('Precisa de séries com carga');
  expect(motivoSemLayout('lista', { melhores: vazio, exercicios: [1] })).toBeNull();
  expect(motivoSemLayout('lista', { melhores: vazio, exercicios: [] })).toBe('Precisa de séries feitas');
  expect(motivoSemLayout('classico', { melhores: vazio, exercicios: [] })).toBeNull();
});

it('layouts do cardio: motivo por falta de dado e transparente só neles', () => {
  expect(motivoSemLayoutDeCardio('cardio', { cardio: null, hoje: [1] })).toBe('Precisa de um cardio registrado');
  expect(motivoSemLayoutDeCardio('hoje', { cardio: null, hoje: [] })).toBe('Precisa de um treino ou cardio feito');
  expect(motivoSemLayoutDeCardio('hoje', { cardio: null, hoje: [1] })).toBeNull();
  for (const { id } of LAYOUTS_DO_CARDIO) expect(fundosDoLayout(id, false)).toContain('transparente');
  for (const { id } of LAYOUTS_DO_CARTAO) expect(fundosDoLayout(id, true)).toEqual(['marca', 'escuro', 'claro', 'foto']);
});

it('resumo numa linha: só os números que existem', () => {
  const numeros = (duracaoSegundos: number | null) => numerosDoCartao({ duracaoSegundos, volume: { valor: 8240, completo: true }, series: 0, unidade: 'kg' });
  expect(resumoEmUmaLinha('Costas', '2026-12-21', numeros(null))).toBe('Costas · 21/12');
  expect(resumoEmUmaLinha('Costas', '2026-12-21', numeros(3120), true)).toBe('Costas · 21/12 · 52 min · 8.240 kg');
  expect(linhaDoTreino('Costas', '2026-12-21')).toBe('Segunda · Costas · 21/12');
});

it('lista: 6 exercícios e o resto contado', () => {
  const tipos = [{ codigo: 'AQ', nome: 'Aquecimento', cor: null, quantidade: 1 }];
  const lista = listaDoCartao(Array.from({ length: 8 }, (_, i) => ({ nome: `E${i}`, tipos })));
  expect(lista.exercicios).toHaveLength(6);
  expect(lista.exercicios[0]!.tipos[0]!.texto).toBe('Aquec. 1×');
  expect(lista.mais).toBe('+ 2 exercícios');
  expect(listaDoCartao(Array.from({ length: 8 }, (_, i) => ({ nome: `E${i}`, tipos })), 4).mais).toBe('+ 4 exercícios');
});

it('semana: 7 dias até hoje e sequência', () => {
  const dias = ultimosSeteDias('2026-12-21', new Map([['2026-12-16', []]]));
  expect(dias.map((d) => d.letra).join('')).toBe('TQQSSDS');
  expect(dias.filter((d) => d.treinou).map((d) => d.numero)).toEqual([16]);
  expect(dias[6]!.hoje).toBe(true);
  expect(textoDaSequencia(0)).toBeNull();
  expect(textoDaSequencia(2)).toBe('2 semanas seguidas');
});

it('lembra o último layout no aparelho e ignora valor desconhecido', async () => {
  expect(await lerLayoutDoCartao('u')).toBe('classico');
  await guardarLayoutDoCartao('u', 'semana');
  expect(await lerLayoutDoCartao('u')).toBe('semana');
  await AsyncStorage.setItem('treinos:u:layout-do-cartao', 'outro');
  expect(await lerLayoutDoCartao('u')).toBe('classico');
});
