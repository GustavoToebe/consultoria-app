import type { AvisoDeNotaNoTreino } from '../api/avisosDeNota';
import {
  agruparAvisosPorAluno, gruposDoCartao, LIMITE_DOS_AVISOS, ordenarAvisos, resumoDosAvisos, textoDoAviso, VAZIO_DOS_AVISOS,
} from './avisosDeNota';

const HOJE = '2026-11-30';

function aviso(id: string, alunoId: string, alunoNome: string, exercicioNome: string | null, data: string, criadoEm: string): AvisoDeNotaNoTreino {
  return { id, alunoId, alunoNome, exercicioNome, data, criadoEm, vistoEm: null };
}

const ANA_1 = aviso('a1', 'ana', 'Ana', 'Agachamento livre', '2026-11-30', '2026-11-30T12:00:00Z');
const ANA_2 = aviso('a2', 'ana', 'Ana', 'Supino reto', '2026-11-28', '2026-11-28T09:00:00Z');
const ANA_3 = aviso('a3', 'ana', 'Ana', 'Agachamento livre', '2026-11-27', '2026-11-27T09:00:00Z');
const BRUNO = aviso('b1', 'bruno', 'Bruno', null, '2026-11-29', '2026-11-29T18:00:00Z');

describe('avisos de nota no treino', () => {
  test('ordena do mais novo ao mais antigo, empate pelo id, sem mexer na lista recebida', () => {
    const empate = aviso('a0', 'ana', 'Ana', 'Remada', '2026-11-30', ANA_1.criadoEm);
    const entrada = [ANA_2, ANA_1, BRUNO, empate];
    expect(ordenarAvisos(entrada).map((a) => a.id)).toEqual(['a0', 'a1', 'b1', 'a2']);
    expect(entrada.map((a) => a.id)).toEqual(['a2', 'a1', 'b1', 'a0']);
  });

  test('texto do item, com e sem o exercício na versão do plano', () => {
    expect(textoDoAviso(ANA_1)).toBe('Ana escreveu uma nota em Agachamento livre');
    expect(textoDoAviso(BRUNO)).toBe('Bruno escreveu uma nota num exercício');
    expect(textoDoAviso({ alunoNome: 'Bruno', exercicioNome: '   ' })).toBe('Bruno escreveu uma nota num exercício');
  });

  test('agrupa por aluno na ordem do aviso mais recente; várias notas viram "Ana · 3 notas" com os exercícios sem repetir', () => {
    const grupos = agruparAvisosPorAluno([BRUNO, ANA_3, ANA_1, ANA_2], HOJE);
    expect(grupos.map((g) => g.alunoId)).toEqual(['ana', 'bruno']);
    expect(grupos[0]).toEqual({
      alunoId: 'ana', alunoNome: 'Ana', quantidade: 3, titulo: 'Ana · 3 notas', exercicios: 'Agachamento livre, Supino reto',
      quando: 'Última hoje', href: '/treinador/alunos/ana?aba=acompanhamento',
      falado: 'Ana · 3 notas, Agachamento livre, Supino reto, última hoje. Abrir a ficha',
    });
    expect(grupos[1]).toMatchObject({ quantidade: 1, titulo: 'Bruno escreveu uma nota num exercício', exercicios: null, quando: 'Ontem' });
  });

  test('data relativa pelo dia do treino, no dia de Brasília que a tela passa', () => {
    const velho = aviso('v', 'caio', 'Caio', 'Remada', '2026-11-17', '2026-11-17T10:00:00Z');
    const velho2 = aviso('v2', 'caio', 'Caio', 'Remada', '2026-11-16', '2026-11-16T10:00:00Z');
    expect(agruparAvisosPorAluno([ANA_2], HOJE)[0].quando).toBe('Há 2 dias');
    expect(agruparAvisosPorAluno([velho], HOJE)[0].quando).toBe('17/11');
    expect(agruparAvisosPorAluno([velho, velho2], HOJE)[0]).toMatchObject({ quando: 'Última em 17/11', exercicios: 'Remada' });
  });

  test('vazio: sem grupos, sem resumo e a frase dos 14 dias', () => {
    expect(agruparAvisosPorAluno([], HOJE)).toEqual([]);
    expect(resumoDosAvisos([])).toBeNull();
    expect(VAZIO_DOS_AVISOS).toBe('Nenhuma nota no treino nos últimos 14 dias.');
  });

  test('resumo conta notas e alunos; com o teto da API cheio não finge total', () => {
    expect(resumoDosAvisos([ANA_1])).toBe('1 nota de 1 aluno nos últimos 14 dias.');
    expect(resumoDosAvisos([ANA_1, ANA_2, BRUNO])).toBe('3 notas de 2 alunos nos últimos 14 dias.');
    const cheio = Array.from({ length: LIMITE_DOS_AVISOS }, (_, i) => ({ alunoId: `al${i % 12}` }));
    expect(resumoDosAvisos(cheio)).toBe('As 50 notas mais recentes, de 12 alunos.');
  });

  test('cartão mostra até 5 alunos e diz quantos sobraram', () => {
    const grupos = agruparAvisosPorAluno(Array.from({ length: 7 }, (_, i) => aviso(`x${i}`, `al${i}`, `Aluno ${i}`, 'Remada', HOJE, `2026-11-30T0${i}:00:00Z`)), HOJE);
    expect(gruposDoCartao(grupos)).toMatchObject({ resto: 'E mais 2 alunos com notas.' });
    expect(gruposDoCartao(grupos).mostrados).toHaveLength(5);
    expect(gruposDoCartao(grupos.slice(0, 6)).resto).toBe('E mais 1 aluno com notas.');
    expect(gruposDoCartao(grupos.slice(0, 5)).resto).toBeNull();
  });
});
