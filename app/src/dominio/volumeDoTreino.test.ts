import type { Cardio, ExercicioPlano } from '../api/tipos';
import { exercicio, serie, sessao } from './exemplosDeTreino.apoioTeste';
import { minutosDoCardio, resumoDoTreino, SEM_GRUPO, textoDoCardioPorTipo, textoDoSeloDeCardio, textoSemDuracao } from './volumeDoTreino';

const trabalho = (uid: string) => serie(uid);
const aquecimento = (uid: string) => serie(uid, { tipo: 'WARM_UP' });
const backOff = (uid: string) => serie(uid, { tipo: 'BACK_OFF' });
const bloco = (uid: string, cardio: Cardio | null) => serie(uid, { tipo: null, repsMin: null, repsMax: null, carga: null, cardio });
const cardio = (uid: string, ...blocos: (Cardio | null)[]) => exercicio(uid, { modalidade: 'CARDIO', series: blocos.map((b, i) => bloco(`${uid}-${i}`, b)) });
const continuo = (duracaoMin: number | null, distanciaKm: number | null = null): Cardio => ({ duracaoMin, distanciaKm, ritmo: null, zona: 2, intervalos: null });
// HIIT curto: 5 min + 10 × (30 s + 30 s) + 5 min = 20 min.
const hiit: Cardio = { modo: 'INTERVALADO', protocolo: 'CURTO', aquecimentoSeg: 300, desaquecimentoSeg: 300, intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 10 } };

const GRUPOS: Record<string, string> = { supino: 'Peito', crucifixo: 'Peito', remada: 'Costas', puxada: 'Costas', agachamento: 'Quadríceps' };
const grupoDe = (e: ExercicioPlano) => GRUPOS[e.uid.split('-')[0]] ?? null;

describe('resumoDoTreino (sessão e semana, uma regra só)', () => {
  const semana = [
    sessao('a', [
      exercicio('supino-a', { series: [aquecimento('1'), trabalho('2'), trabalho('3'), backOff('4')] }),
      exercicio('remada-a', { series: [trabalho('5'), trabalho('6')] }),
    ], [], { diaSemana: 1 }),
    sessao('b', [
      exercicio('puxada-b', { series: [trabalho('7'), trabalho('8'), trabalho('9')] }),
      exercicio('crucifixo-b', { series: [trabalho('10')] }),
    ], [], { diaSemana: 3 }),
    sessao('c', [exercicio('agachamento-c', { series: [trabalho('11'), aquecimento('12')] })], [], { diaSemana: 5 }),
  ];

  it('séries de trabalho por grupo na semana: soma todas as sessões, do maior para o menor', () => {
    const r = resumoDoTreino(semana, null, grupoDe, 'volume');
    expect(r.porGrupoMuscular.map((g) => [g.grupo, g.seriesDeTrabalho])).toEqual([['Costas', 5], ['Peito', 3], ['Quadríceps', 1]]);
    expect(r.seriesDeTrabalho).toBe(9);
    expect(r.exercicios).toBe(5);
    expect(r.series).toBe(12);
    expect(r.sessoes).toBe(3);
    expect(r.sessoesDeTreino).toBe(3);
    expect(r.semDiaFixo).toBe(false);
  });

  it('frequência por grupo: em quantas sessões ele tem série de trabalho (cada sessão uma vez, sem multiplicar)', () => {
    const comFrequencia = semana.map((s) => ({ ...s, frequenciaSemanal: 2 }));
    const r = resumoDoTreino(comFrequencia, null, grupoDe, 'volume');
    expect(r.porGrupoMuscular.map((g) => [g.grupo, g.sessoes])).toEqual([['Costas', 2], ['Peito', 2], ['Quadríceps', 1]]);
    // Dois exercícios do mesmo grupo na mesma sessão contam uma sessão só.
    const dobrada = resumoDoTreino([sessao('x', [exercicio('supino-x', { series: [trabalho('1')] }), exercicio('crucifixo-x', { series: [trabalho('2')] })])], null, grupoDe);
    expect(dobrada.porGrupoMuscular).toEqual([{ grupo: 'Peito', seriesDeTrabalho: 2, sessoes: 1 }]);
    // A sessão sem dia fixo é contada uma vez, e o resumo avisa.
    expect(resumoDoTreino([sessao('y')], null, grupoDe).semDiaFixo).toBe(true);
  });

  it('séries por tipo somando a semana, na ordem em que o tipo aparece, com o nome da metodologia', () => {
    const r = resumoDoTreino(semana, null, grupoDe, 'volume');
    expect(r.porTipo).toEqual([
      { codigo: 'WARM_UP', nome: 'Aquecimento', quantidade: 2 },
      { codigo: 'WORKING', nome: 'WS', quantidade: 9 },
      { codigo: 'BACK_OFF', nome: 'Back off', quantidade: 1 },
    ]);
  });

  it('cardio soma os minutos por tipo (contínuo e intervalado), do maior para o menor, e conta as sessões com cardio', () => {
    const r = resumoDoTreino([
      sessao('a', [cardio('esteira-a', continuo(50))]),
      sessao('b', [exercicio('supino-b', { series: [trabalho('1')] }), cardio('bike-b', hiit, continuo(30))]),
      sessao('c', [cardio('remo-c', continuo(70))]),
      sessao('d', [exercicio('supino-d', { series: [trabalho('2')] })]),
    ], null, grupoDe, 'volume');
    expect(r.cardio.sessoes).toBe(3);
    expect(r.cardio.semDuracao).toBe(0);
    expect(minutosDoCardio(r.cardio.segundos)).toBe(170);
    expect(r.cardio.porTipo.map(textoDoCardioPorTipo)).toEqual(['Contínuo · 150 min', 'HIIT curto · 20 min']);
    expect(textoDoSeloDeCardio(r.cardio)).toBe('Cardio 170 min');
    // Cardio não é série de trabalho nem tipo de série, mas conta em séries e exercícios.
    expect(r.seriesDeTrabalho).toBe(2);
    expect(r.porTipo.map((t) => t.codigo)).toEqual(['WORKING']);
    expect(r.series).toBe(6);
  });

  it('cardio sem duração (só distância, sem bloco ou sem prescrição) conta à parte e nunca vira número', () => {
    const r = resumoDoTreino([
      sessao('a', [cardio('esteira-a', continuo(null, 5), continuo(30))]),
      sessao('b', [cardio('bike-b', null)]),
      sessao('c', [exercicio('remo-c', { modalidade: 'CARDIO', series: [] })]),
    ], null, grupoDe);
    expect(r.cardio.semDuracao).toBe(3);
    expect(r.cardio.sessoes).toBe(3);
    expect(minutosDoCardio(r.cardio.segundos)).toBe(30);
    expect(textoSemDuracao(r.cardio)).toBe('3 sem duração');
    expect(textoSemDuracao(resumoDoTreino([sessao('d', [cardio('x', continuo(10))])], null, grupoDe).cardio)).toBeNull();
    // Só sem duração: sem o selo "Cardio N min" (não inventa número).
    expect(textoDoSeloDeCardio(resumoDoTreino([sessao('e', [cardio('y', null)])], null, grupoDe).cardio)).toBeNull();
  });

  it('sessão off com cardio: o cardio entra na semana, a sessão não conta como de treino; o texto antigo não entra', () => {
    const r = resumoDoTreino([
      sessao('a', [exercicio('supino-a', { series: [trabalho('1')] })], [], { tipo: 'TREINO' }),
      sessao('b', [cardio('esteira-b', continuo(40))], [], { tipo: 'DESCANSO_ATIVO', cardio: 'Caminhada de 60 min' }),
      sessao('c', [], [], { tipo: 'DESCANSO', cardio: '30 min de bike' }),
      sessao('d', [exercicio('remada-d', { series: [trabalho('2')] })], [], { tipo: 'ACESSORIOS' }),
    ], null, grupoDe);
    expect(r.sessoes).toBe(4);
    expect(r.sessoesDeTreino).toBe(2);
    expect(minutosDoCardio(r.cardio.segundos)).toBe(40);
    expect(r.cardio.sessoes).toBe(1);
  });

  it('exercício sem grupo vira "Sem grupo", por último mesmo com mais séries, nas duas ordens', () => {
    const s = [
      sessao('a', [exercicio('livre-a', { series: [trabalho('1'), trabalho('2'), trabalho('3')] }), exercicio('supino-a', { series: [trabalho('4')] })]),
      sessao('b', [exercicio('outro-b', { series: [trabalho('5')] }), exercicio('remada-b', { series: [trabalho('6'), trabalho('7')] })]),
    ];
    expect(resumoDoTreino(s, null, grupoDe, 'volume').porGrupoMuscular).toEqual([
      { grupo: 'Costas', seriesDeTrabalho: 2, sessoes: 1 },
      { grupo: 'Peito', seriesDeTrabalho: 1, sessoes: 1 },
      { grupo: SEM_GRUPO, seriesDeTrabalho: 4, sessoes: 2 },
    ]);
    expect(resumoDoTreino(s, null, grupoDe).porGrupoMuscular.map((g) => g.grupo)).toEqual(['Costas', 'Peito', 'Sem grupo']);
    // Texto só de espaços também é "sem grupo".
    expect(resumoDoTreino([sessao('c', [exercicio('x', { series: [trabalho('8')] })])], null, () => '  ').porGrupoMuscular[0].grupo).toBe(SEM_GRUPO);
  });

  it('plano vazio: tudo zero, listas vazias, sem cardio', () => {
    expect(resumoDoTreino([], null, grupoDe, 'volume')).toEqual({
      sessoes: 0, sessoesDeTreino: 0, semDiaFixo: false, exercicios: 0, series: 0, seriesDeTrabalho: 0, porTipo: [], porGrupoMuscular: [],
      cardio: { segundos: 0, sessoes: 0, semDuracao: 0, porTipo: [] },
    });
    expect(textoDoSeloDeCardio({ segundos: 0 })).toBeNull();
  });

  it('empate de volume na semana fica em ordem alfabética do português', () => {
    const r = resumoDoTreino([sessao('a', [exercicio('remada-a', { series: [trabalho('1')] }), exercicio('agachamento-a', { series: [trabalho('2')] })])], null, grupoDe, 'volume');
    expect(r.porGrupoMuscular.map((g) => g.grupo)).toEqual(['Costas', 'Quadríceps']);
  });
});
