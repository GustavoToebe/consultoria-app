import type { Emblema, PatenteDasRegras } from '../api/gamificacaoTipos';
import {
  maisProximos, mesVizinho, nomeDaPatente, numerosDaTemporada, periodoDaTemporada, porFamilia, progressoDaPatente, resumoDoXp, textoDoFimDaTemporada, textoDoXp,
  elosDoAluno, rotuloDaPosicao, textoDoMesSemElo,
} from './gamificacao';

const emblema = (tipo: string, atual: number, alvo: number, extra: Partial<Emblema> = {}): Emblema =>
  ({ tipo, titulo: tipo, descricao: '', familia: 'PRESENCA', grau: 1, raridade: 'COMUM', xp: 15, atual, alvo, ...extra });

describe('gamificação (exibição)', () => {
  it('nomeia a patente com a divisão e sem ela na Lenda', () => {
    expect(nomeDaPatente({ nome: 'Bronze', divisao: 2 })).toBe('Bronze II');
    expect(nomeDaPatente({ nome: 'Lenda', divisao: null })).toBe('Lenda');
  });

  it('desenha a barra até a próxima divisão', () => {
    const ferro = { codigo: 'FERRO' as const, nome: 'Ferro', divisao: 3, inicio: 0, proximo: 80 };
    expect(progressoDaPatente(60, ferro, { ...ferro, divisao: 2, inicio: 80 })).toEqual({ feito: 60, total: 80, texto: 'Faltam 20 XP para Ferro II' });
    expect(progressoDaPatente(13000, { codigo: 'LENDA', nome: 'Lenda', inicio: 12000 }).feito).toBe(1);
    expect(textoDoXp(12000)).toBe('12.000 XP');
  });

  it('escolhe os mais próximos entre os começados e ainda não ganhos', () => {
    const lista = [emblema('a', 1, 10), emblema('b', 4, 5), emblema('c', 0, 1), emblema('d', 5, 5, { conquistadoEm: '2026-01-01' }),
      emblema('e', 0, 0), emblema('f', 3, 4)];
    expect(maisProximos(lista).map((e) => e.tipo)).toEqual(['b', 'f', 'a']);
    expect(porFamilia(lista)).toEqual([expect.objectContaining({ familia: 'PRESENCA', ganhos: 1 })]);
  });

  it('junta os lançamentos iguais', () => {
    const r = resumoDoXp([{ origem: 'RECORDE', pontos: 15, data: '2026-01-01' }, { origem: 'RECORDE', pontos: 15, data: '2026-01-01' }]);
    expect(r).toEqual({ total: 30, linhas: [{ texto: '2 × Recorde de carga', pontos: 30 }] });
  });

  it('diz quanto falta para a temporada terminar com o número da API', () => {
    expect([23, 1, 0].map((diasRestantes) => textoDoFimDaTemporada({ diasRestantes }))).toEqual(['Termina em 23 dias', 'Termina amanhã', 'Termina hoje']);
    expect(periodoDaTemporada({ inicio: '2027-01-04', fim: '2027-04-04' })).toBe('04/01/2027 a 04/04/2027');
    expect(periodoDaTemporada({ inicio: null, fim: '2027-01-03' })).toBe('Até 03/01/2027');
    expect(numerosDaTemporada({ xp: 1170, semanasCumpridas: 1, treinos: 52, recordes: 0 }).map((n) => `${n.valor} ${n.rotulo}`))
      .toEqual(['1.170 XP', '1 Semana cumprida', '52 Treinos', '0 Recordes']);
  });

  it('anda entre os meses virando o ano', () => {
    expect(mesVizinho('2026-01', -1)).toBe('2025-12');
    expect(mesVizinho('2025-12', 1)).toBe('2026-01');
  });
});

describe('tela Elos e ranking', () => {
  const elos: PatenteDasRegras[] = [
    { codigo: 'FERRO', nome: 'Ferro', semanasEstimadas: 0, total: 4, divisoes: [{ divisao: 3, xp: 0 }] },
    { codigo: 'BRONZE', nome: 'Bronze', semanasEstimadas: 3, total: 1, divisoes: [{ divisao: 3, xp: 250 }] },
    { codigo: 'PRATA', nome: 'Prata', semanasEstimadas: 9, total: 0, divisoes: [{ divisao: 3, xp: 750 }] },
  ];

  it('o mais alto em cima, com o atual marcado e o que falta para os de cima', () => {
    expect(elosDoAluno(elos, 'BRONZE', 300).map((e) => [e.codigo, e.atual, e.falta, e.total])).toEqual(
      [['PRATA', false, 450, 0], ['BRONZE', true, 0, 1], ['FERRO', false, 0, 4]]);
  });

  it('a linha do ranking diz posição, nome, elo e XP', () => {
    const p = { posicao: 1, nome: 'Aluno A', xp: 1240, ehVoce: true, patente: { codigo: 'OURO', nome: 'Ouro', divisao: 2 } } as const;
    expect(rotuloDaPosicao(p)).toBe('1º, Aluno A, você, Ouro II, 1.240 XP');
  });

  it('o "Este mês" da temporada diz o mês, sem o ano', () => {
    expect(textoDoMesSemElo('2027-02')).toBe('Conta só fevereiro. O elo está em Temporada.');
  });
});
