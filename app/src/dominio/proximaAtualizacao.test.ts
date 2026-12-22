import type { Atualizacao, FaseAtualizacao } from '../api/tipos';
import { hojeEmBrasilia } from './financeiro';
import { proximaAtualizacao } from './proximaAtualizacao';

const HOJE = '2026-10-19';
const atualizacao = (dataAtualizacao: string | null, fase: FaseAtualizacao = 'NENHUMA', atrasoAte: string | null = null) =>
  ({ id: null, pastaId: dataAtualizacao ? 'p1' : null, alunoId: 'a1', dataAtualizacao, fase, atrasoAte, diasParaData: 0, diasDeAtraso: 0 }) as Atualizacao;

describe('data da próxima atualização no Início do aluno', () => {
  it('sem dados ou sem pasta ativa (data nula), nada', () => {
    expect(proximaAtualizacao(null, HOJE)).toBeNull();
    expect(proximaAtualizacao(undefined, HOJE)).toBeNull();
    expect(proximaAtualizacao(atualizacao(null), HOJE)).toBeNull();
  });

  it('antes do dia: a data e quanto falta', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-26'), HOJE)).toEqual({
      situacao: 'FUTURA', texto: 'Próxima atualização:\u00A026/10 · em 7 dias', destino: '/aluno/atualizacao',
    });
    expect(proximaAtualizacao(atualizacao('2026-10-22', 'AVISO'), HOJE)?.texto).toBe('Próxima atualização:\u00A022/10 · em 3 dias');
    expect(proximaAtualizacao(atualizacao('2026-10-20', 'ABERTA'), HOJE)?.texto).toBe('Próxima atualização:\u00A020/10 · amanhã');
  });

  it('no dia: "Sua atualização é hoje"', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-19', 'ABERTA'), HOJE)).toMatchObject({ situacao: 'HOJE', texto: 'Sua atualização é hoje' });
  });

  it('enviada ou revisada: a próxima ainda não existe, nada', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ENVIADA'), HOJE)).toBeNull();
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'REVISADA'), HOJE)).toBeNull();
  });

  it('com atraso avisado vale o novo prazo', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ABERTA', '2026-10-24'), HOJE)?.texto).toBe('Próxima atualização:\u00A024/10 · em 5 dias');
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ABERTA', '2026-10-19'), HOJE)?.situacao).toBe('HOJE');
  });

  it('passou sem envio: "Sua atualização era para dd/mm", com a data presa à palavra de antes', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ATRASADA'), HOJE)).toMatchObject({ situacao: 'ATRASADA', texto: 'Sua atualização era para\u00A017/10' });
    // O caso do Gustavo: mais de um mês atrás (a não enviada mais antiga continua na frente).
    expect(proximaAtualizacao(atualizacao('2026-11-14', 'ATRASADA'), '2026-12-22')?.texto).toBe('Sua atualização era para\u00A014/11');
  });

  it('a fase salva no aparelho pode estar velha (sem internet): vale a recalculada para hoje', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'NENHUMA'), HOJE)?.situacao).toBe('ATRASADA');
  });

  it('a virada é a da meia-noite de São Paulo, não a do aparelho nem a de UTC', () => {
    const em = (instante: string) => proximaAtualizacao(atualizacao('2026-11-14'), hojeEmBrasilia(new Date(instante)))?.situacao;
    expect(em('2026-11-14T02:59:59Z')).toBe('FUTURA'); // 23:59:59 do dia 13
    expect(em('2026-11-14T03:00:00Z')).toBe('HOJE');
    expect(em('2026-11-15T02:59:59Z')).toBe('HOJE'); // 23:59:59 do dia 14
    expect(em('2026-11-15T03:00:00Z')).toBe('ATRASADA');
  });

  it('data de outro ano leva o ano', () => {
    expect(proximaAtualizacao(atualizacao('2027-01-05'), '2026-12-20')?.texto).toBe('Próxima atualização:\u00A005/01/2027 · em 16 dias');
  });
});
