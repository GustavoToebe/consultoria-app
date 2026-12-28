import type { ExercicioPlano } from '../api/tipos';
import { imagemDoCardio, linhasDoHoje, recorteDoHoje, tituloDoHoje, type RegistroDaImagem, type TreinoDaImagem } from './cartaoDoCardio';
import { tempoDoCardio } from './registroDeCardio';

const DATA = '2026-12-21';

// Com os três campos de saúde preenchidos: nenhum pode aparecer na saída.
const registro = (extra: Partial<RegistroDaImagem> = {}): RegistroDaImagem => ({
  data: DATA, tipo: 'ESTEIRA', duracaoSeg: 1800, distanciaM: 5230, removido: false,
  batimentoMedio: 157, calorias: 4321, esforco: 9, inclinacao: 7,
  ...extra,
} as RegistroDaImagem);

const exercicio = (uid: string, nome: string, modalidade: string, series = 1) =>
  ({ uid, exercicioId: `ex-${uid}`, nome, modalidade, unidade: 'kg', series: Array.from({ length: series }, (_, i) => ({ uid: `${uid}-${i + 1}` })) }) as unknown as ExercicioPlano;

const treino = (exercicios: ExercicioPlano[], feitas: string[]): TreinoDaImagem => ({
  planoVersaoId: 'v',
  nome: 'Treino A',
  duracaoSegundos: 3120,
  exercicios,
  registroDe: (uid) => (feitas.includes(uid) ? { carga: 100, repeticoes: 10, concluida: true, etapas: null } : undefined),
  metodologia: null,
});

const linhas = (p: Partial<Parameters<typeof linhasDoHoje>[0]>) => linhasDoHoje({ data: DATA, treinos: [], cardios: [], unidade: 'kg', ...p });

it('mostra horas a partir de 60 minutos', () => {
  expect([tempoDoCardio(0), tempoDoCardio(2400.9), tempoDoCardio(3599), tempoDoCardio(3905)]).toEqual(['0:00', '40:00', '59:59', '1:05:05']);
});

it('cardio: distância grande, tempo e ritmo embaixo', () => {
  expect(imagemDoCardio(registro())).toEqual({
    tipo: 'ESTEIRA',
    nome: 'Esteira',
    linhaDoDia: 'Segunda · 21/12',
    destaque: { rotulo: 'Distância', valor: '5,23 km' },
    detalhes: [{ rotulo: 'Tempo', valor: '30:00' }, { rotulo: 'Ritmo', valor: '5:44 min/km' }],
  });
});

it('cardio: sem distância o tempo é o número grande; escada ignora distância', () => {
  for (const r of [registro({ distanciaM: null, duracaoSeg: 3900 }), registro({ tipo: 'ESCADA', duracaoSeg: 3900 })]) {
    expect(imagemDoCardio(r)).toMatchObject({ destaque: { rotulo: 'Tempo', valor: '1:05:00' }, detalhes: [] });
  }
});

it('cardio: unidade por tipo (elíptico sem ritmo, bike em km/h, remo em metros) e "Outro" vira "Cardio"', () => {
  expect(imagemDoCardio(registro({ tipo: 'ELIPTICO' }))!.detalhes).toEqual([{ rotulo: 'Tempo', valor: '30:00' }]);
  expect(imagemDoCardio(registro({ tipo: 'BIKE', distanciaM: 12000 }))!.detalhes[1]).toEqual({ rotulo: 'Velocidade', valor: '24 km/h' });
  const remo = imagemDoCardio(registro({ tipo: 'REMO', distanciaM: 1500, duracaoSeg: 375 }))!;
  expect([remo.destaque.valor, remo.detalhes[1]!.valor]).toEqual(['1500 m', '2:05 /500 m']);
  expect(imagemDoCardio(registro({ tipo: 'OUTRO' }))!.nome).toBe('Cardio');
});

it('cardio: removido ou ausente não gera imagem', () => {
  expect(imagemDoCardio(registro({ removido: true }))).toBeNull();
  expect(imagemDoCardio(undefined)).toBeNull();
});

it('batimento, calorias, esforço e inclinação não entram em nenhum dos dois layouts', () => {
  const saida = JSON.stringify([imagemDoCardio(registro()), linhas({ cardios: [registro()] })]);
  expect(saida).not.toMatch(/157|4321|batimento|caloria|esfor|inclina/i);
});

it('hoje teve: força primeiro (sem contar o cardio), cada registro do dia e o ✓ sem registro como "feito"', () => {
  const t = treino(
    [exercicio('a', 'Agachamento', 'MAQUINA', 2), exercicio('c', 'Esteira da academia', 'CARDIO'), exercicio('d', 'Escada', 'CARDIO', 2), exercicio('e', 'Remo', 'CARDIO')],
    ['a-1', 'a-2', 'c-1', 'd-1', 'd-2'],
  );
  const resultado = linhas({
    treinos: [t],
    tiposDeCardio: { 'ex-d': 'ESCADA' },
    cardios: [
      registro({ planoVersaoId: 'v', serieUid: 'c-1' }),
      registro({ tipo: 'CAMINHADA', distanciaM: null }),
      registro({ tipo: 'CAMINHADA', distanciaM: null }),
      registro({ removido: true }),
      registro({ data: '2026-12-20' }),
    ],
  });
  expect(resultado).toEqual([
    { tipo: 'FORCA', nome: 'Treino A', texto: '52 min · 2.000 kg · 2 séries' },
    { tipo: 'ESTEIRA', nome: 'Esteira', texto: '5,23 km · 30:00 · 5:44 min/km' },
    { tipo: 'CAMINHADA', nome: 'Caminhada', texto: '30:00' },
    { tipo: 'CAMINHADA', nome: 'Caminhada', texto: '30:00' },
    { tipo: 'ESCADA', nome: 'Escada', texto: 'feito' },
  ]);
});

it('hoje teve: sessão só de cardio não vira treino de força; registro removido deixa o ✓ valer', () => {
  const t = treino([exercicio('a', 'Agachamento', 'MAQUINA'), exercicio('c', 'Bike', 'CARDIO')], ['c-1']);
  expect(linhas({ treinos: [t], cardios: [registro({ planoVersaoId: 'v', serieUid: 'c-1', removido: true })] })).toEqual([
    { tipo: 'OUTRO', nome: 'Bike', texto: 'feito' },
  ]);
  expect(linhas({ treinos: [treino([exercicio('a', 'Agachamento', 'MAQUINA')], [])] })).toEqual([]);
});

it('o que não cabe vira "+ N"; dia passado não diz "Hoje"', () => {
  const oito = linhas({ cardios: Array.from({ length: 8 }, () => registro()) });
  expect(recorteDoHoje(oito).linhas).toHaveLength(6);
  expect(recorteDoHoje(oito).mais).toBe('+ 2 atividades');
  expect(recorteDoHoje(oito, 7).mais).toBe('+ 1 atividade');
  expect(recorteDoHoje(oito, 8).mais).toBeNull();
  expect(tituloDoHoje(DATA, DATA)).toBe('Hoje teve');
  expect(tituloDoHoje(DATA, '2026-12-22')).toBe('Neste dia teve');
});
