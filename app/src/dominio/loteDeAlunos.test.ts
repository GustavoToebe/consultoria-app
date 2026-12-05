import { LIMITE_LOTE, textoDaSelecao } from './loteDeAlunos';

describe('loteDeAlunos', () => {
  it('conta os marcados no singular e no plural, sem teto (o app fatia em chamadas de 100)', () => {
    expect(LIMITE_LOTE).toBe(100);
    expect(textoDaSelecao(0)).toBe('Nenhum aluno marcado.');
    expect(textoDaSelecao(1)).toBe('1 aluno marcado');
    expect(textoDaSelecao(7)).toBe('7 alunos marcados');
    expect(textoDaSelecao(340)).toBe('340 alunos marcados');
  });
});
