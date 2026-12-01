import type { NotaDoExercicioParaTreinador } from '../api/tipos';
import { linhaDoMarcador, marcadoresDoExercicio, textoCurto } from './treinoConcluidoMarcadoresDeNota';

// Dados fictícios.
const nota = (parcial: Partial<NotaDoExercicioParaTreinador>): NotaDoExercicioParaTreinador => ({
  id: 'n1', sessaoUid: 'sa', exercicioUid: 'e1', exercicioId: 'x1', exercicioNome: 'Supino', data: '2026-11-29', texto: 'Doeu o ombro.', ...parcial,
});

describe('marcadores de nota no progresso', () => {
  it('casa por exercicioId e data; várias notas no dia ficam juntas', () => {
    const m = marcadoresDoExercicio([
      nota({}), nota({ id: 'n2', sessaoUid: 'sb', texto: 'Pegada aberta.' }), nota({ id: 'n3', exercicioId: 'x2' }), nota({ id: 'n4', exercicioId: null }),
      nota({ id: 'n5', data: '2026-11-20', texto: null }),
    ], 'x1');
    expect([...m.keys()].sort()).toEqual(['2026-11-20', '2026-11-29']);
    expect(m.get('2026-11-29')).toEqual({ data: '2026-11-29', textos: ['Doeu o ombro.', 'Pegada aberta.'], semTexto: false });
    expect(m.get('2026-11-20')?.semTexto).toBe(true);
    expect(linhaDoMarcador(m.get('2026-11-29')!)).toBe('Nota do aluno: Doeu o ombro. · Pegada aberta.');
    expect(linhaDoMarcador(m.get('2026-11-20')!)).toBe('Com nota · Conteúdo restrito à sua permissão');
  });

  it('o balão corta o texto longo; o inteiro fica na tabela', () => {
    const longo = 'a'.repeat(200);
    expect(textoCurto(longo, 20)).toBe(`${'a'.repeat(19)}…`);
    expect(textoCurto('  curto \n texto ')).toBe('curto texto');
  });
});
