import type { AvisoDeNotaNoTreino } from '../api/avisosDeNota';
import {
  contagemDasNotas, EXERCICIO_SEM_NOME, temMaisNotas, textoDaContagem, LIMITE_DOS_AVISOS, limiteDeNotasNoBloco, linhaDaNota, notasParaVer, ordenarAvisos, sessaoDaNota,
  TAMANHO_DO_TRECHO, trechoCurto, VAZIO_DAS_NOTAS,
} from './avisosDeNota';

const HOJE = '2026-11-30';

function aviso(id: string, alunoNome: string, data: string, criadoEm: string, extra: Partial<AvisoDeNotaNoTreino> = {}): AvisoDeNotaNoTreino {
  return {
    id, alunoId: `al-${alunoNome}`, alunoNome, exercicioNome: 'Agachamento livre', exercicioUid: `ex-${id}`, sessaoUid: 'sessao-a',
    data, criadoEm, vistoEm: null, trecho: 'Senti o joelho na última série.', ...extra,
  };
}

const ANA = aviso('a1', 'Ana', '2026-11-30', '2026-11-30T12:00:00Z');
const ANA_VISTA = aviso('a2', 'Ana', '2026-11-28', '2026-11-28T09:00:00Z', { vistoEm: '2026-11-28T10:00:00Z' });
const BRUNO = aviso('b1', 'Bruno', '2026-11-29', '2026-11-29T18:00:00Z', { exercicioNome: null, trecho: null });

describe('notas para ver', () => {
  test('ordena do mais novo ao mais antigo, empate pelo id, sem mexer na lista recebida', () => {
    const empate = aviso('a0', 'Ana', '2026-11-30', ANA.criadoEm);
    const entrada = [ANA_VISTA, ANA, BRUNO, empate];
    expect(ordenarAvisos(entrada).map((a) => a.id)).toEqual(['a0', 'a1', 'b1', 'a2']);
    expect(entrada.map((a) => a.id)).toEqual(['a2', 'a1', 'b1', 'a0']);
  });

  test('só as notas sem "Visto", da mais nova à mais antiga', () => {
    expect(notasParaVer([ANA_VISTA, BRUNO, ANA]).map((a) => a.id)).toEqual(['a1', 'b1']);
    expect(notasParaVer([ANA_VISTA])).toEqual([]);
    expect(VAZIO_DAS_NOTAS).toBe('Nenhuma nota para ver nos últimos 14 dias.');
  });

  test('contagem conta só as não vistas; no teto da API ganha "+"', () => {
    expect(contagemDasNotas([ANA, ANA_VISTA, BRUNO])).toBe('2');
    expect(contagemDasNotas([])).toBe('0');
    const cheio = Array.from({ length: LIMITE_DOS_AVISOS }, (_, i) => ({ vistoEm: i < 20 ? null : '2026-11-30T10:00:00Z' }));
    expect(contagemDasNotas(cheio)).toBe('20+');
    expect(contagemDasNotas(cheio.map(() => ({ vistoEm: null })))).toBe('50+');
    expect(contagemDasNotas(cheio.map(() => ({ vistoEm: '2026-11-30T10:00:00Z' })))).toBe('0');
    expect(contagemDasNotas(cheio.slice(1).map(() => ({ vistoEm: null })))).toBe('49');
  });

  test('texto da contagem e quando aparece o "Ver todas"', () => {
    expect([textoDaContagem('1'), textoDaContagem('3'), textoDaContagem('50+')]).toEqual(['1 nota para ver', '3 notas para ver', '50+ notas para ver']);
    expect(temMaisNotas(5, 5, '5')).toBe(false);
    expect(temMaisNotas(6, 5, '6')).toBe(true);
    // No teto da API pode haver mais fora da resposta, mesmo cabendo todas no bloco.
    expect(temMaisNotas(3, 5, '3+')).toBe(true);
  });

  test('trecho curto: junta espaços e quebras, corta na palavra com reticências, vazio vira nulo', () => {
    expect(trechoCurto('  Doeu   o\nombro  ')).toBe('Doeu o ombro');
    expect(trechoCurto(null)).toBeNull();
    expect(trechoCurto('   \n ')).toBeNull();
    const longo = 'Senti uma fisgada no joelho esquerdo na terceira série e preferi parar antes, amanhã conto como ficou depois do gelo';
    const t = trechoCurto(longo)!;
    expect(t.length).toBeLessThanOrEqual(TAMANHO_DO_TRECHO + 1);
    expect(t).toBe('Senti uma fisgada no joelho esquerdo na terceira série e preferi parar antes, amanhã…');
    // Pontuação no fim do corte sai antes das reticências.
    expect(trechoCurto('Uma frase, outra frase', 11)).toBe('Uma frase…');
    // Palavra enorme sem espaço: corta no limite.
    expect(trechoCurto('a'.repeat(30), 10)).toBe(`${'a'.repeat(10)}…`);
    expect(trechoCurto('a'.repeat(10), 10)).toBe('a'.repeat(10));
  });

  test('linha: aluno, exercício, trecho e o dia do treino; sem exercício na versão, o texto fixo', () => {
    expect(linhaDaNota(ANA, HOJE)).toEqual({
      chave: 'a1', alunoId: 'al-Ana', alunoNome: 'Ana', exercicio: 'Agachamento livre', trecho: 'Senti o joelho na última série.', quando: 'Hoje',
      falado: 'Ana, Agachamento livre, hoje: Senti o joelho na última série.. Ver treino',
    });
    expect(linhaDaNota(BRUNO, HOJE)).toMatchObject({ exercicio: EXERCICIO_SEM_NOME, trecho: null, quando: 'Ontem', falado: `Bruno, ${EXERCICIO_SEM_NOME}, ontem. Ver treino` });
    expect(linhaDaNota(aviso('v', 'Caio', '2026-11-17', '2026-11-17T10:00:00Z'), HOJE).quando).toBe('17/11');
    expect(linhaDaNota(aviso('v', 'Caio', '2026-11-27', '2026-11-27T10:00:00Z', { exercicioNome: '  ' }), HOJE)).toMatchObject({ quando: 'Há 3 dias', exercicio: EXERCICIO_SEM_NOME });
  });

  test('linhas no bloco pelo tamanho', () => {
    expect([limiteDeNotasNoBloco(1), limiteDeNotasNoBloco(2), limiteDeNotasNoBloco(3)]).toEqual([3, 5, 10]);
  });

  test('o treino da nota: mesma sessão e mesmo dia, só com id do servidor', () => {
    const sessoes = [
      { id: undefined, sessaoUid: 'sessao-a', data: '2026-11-30' },
      { id: 's2', sessaoUid: 'sessao-b', data: '2026-11-30' },
      { id: 's3', sessaoUid: 'sessao-a', data: '2026-11-29' },
      { id: 's4', sessaoUid: 'sessao-a', data: '2026-11-30' },
    ];
    expect(sessaoDaNota(sessoes, ANA)?.id).toBe('s4');
    expect(sessaoDaNota(sessoes.slice(0, 3), ANA)).toBeNull();
    expect(sessaoDaNota([], ANA)).toBeNull();
  });
});
