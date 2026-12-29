import type { Atualizacao, FaseAtualizacao } from '../api/tipos';
import { hojeEmBrasilia } from './financeiro';
import { proximaAtualizacao, semProximaAtualizacao } from './proximaAtualizacao';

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
      situacao: 'FUTURA', titulo: 'Próxima atualização', detalhe: '26/10, em 7 dias', destino: '/aluno/atualizacao',
    });
    expect(proximaAtualizacao(atualizacao('2026-10-22', 'AVISO'), HOJE)?.detalhe).toBe('22/10, em 3 dias');
    expect(proximaAtualizacao(atualizacao('2026-10-20', 'ABERTA'), HOJE)?.detalhe).toBe('20/10, amanhã');
  });

  it('no dia: "Enviar atualização", sem detalhe', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-19', 'ABERTA'), HOJE)).toEqual({ situacao: 'HOJE', titulo: 'Enviar atualização', destino: '/aluno/atualizacao' });
  });

  it('enviada ou revisada: a próxima ainda não existe, nada', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ENVIADA'), HOJE)).toBeNull();
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'REVISADA'), HOJE)).toBeNull();
  });

  it('com atraso avisado vale o novo prazo', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ABERTA', '2026-10-24'), HOJE)?.detalhe).toBe('24/10, em 5 dias');
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ABERTA', '2026-10-19'), HOJE)?.situacao).toBe('HOJE');
  });

  it('passou sem envio: "Enviar atualização" e "Era para dd/mm"', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ATRASADA'), HOJE)).toMatchObject({ situacao: 'ATRASADA', titulo: 'Enviar atualização', detalhe: 'Era para 17/10' });
    // O caso do Gustavo: mais de um mês atrás (a não enviada mais antiga continua na frente).
    expect(proximaAtualizacao(atualizacao('2026-11-14', 'ATRASADA'), '2026-12-22')?.detalhe).toBe('Era para 14/11');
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
    expect(proximaAtualizacao(atualizacao('2027-01-05'), '2026-12-20')?.detalhe).toBe('05/01/2027, em 16 dias');
  });
});

describe('principal já enviada ou revisada: a próxima não enviada de `outras` (hotfix de 28/12)', () => {
  const outra = (id: string, data: string, atrasoAte: string | null = null) => ({ id, data, atrasoAte, fase: 'NENHUMA' as const, tipo: 'FIM' as const, semanas: null });
  const feedback = (naoLido: boolean) => ({ texto: 'Fictício', em: '2026-10-18T12:00:00Z', editadoEm: null, naoLido });
  const com = (fase: FaseAtualizacao, outras: ReturnType<typeof outra>[], naoLido = false) =>
    ({ ...atualizacao('2026-10-17', fase), outras, feedback: fase === 'REVISADA' ? feedback(naoLido) : null });

  it.each([['ENVIADA', false], ['REVISADA', false], ['REVISADA', true]] as const)('%s (não lida: %s): mostra a próxima e leva a ela', (fase, naoLido) => {
    expect(proximaAtualizacao(com(fase, [outra('n2', '2026-11-30'), outra('n1', '2026-10-26')], naoLido), HOJE)).toEqual({
      situacao: 'FUTURA', titulo: 'Próxima atualização', detalhe: '26/10, em 7 dias', destino: '/aluno/atualizacao?id=n1',
    });
    expect(proximaAtualizacao(com(fase, [], naoLido), HOJE)).toBeNull();
  });

  it('a principal não enviada (atrasada inclusive) continua na frente das outras', () => {
    expect(proximaAtualizacao(com('ATRASADA', [outra('n1', '2026-10-26')]), HOJE)).toMatchObject({
      situacao: 'ATRASADA', detalhe: 'Era para 17/10', destino: '/aluno/atualizacao',
    });
  });

  it('"Sem próxima atualização": só na pasta em uso que ainda não acabou e sem nada a enviar', () => {
    expect(semProximaAtualizacao(com('REVISADA', []), '2026-10-30', HOJE)).toBe(true);
    expect(semProximaAtualizacao(atualizacao(null), '2026-10-19', HOJE)).toBe(true);
    expect(semProximaAtualizacao(com('REVISADA', [outra('n1', '2026-10-26')]), '2026-10-30', HOJE)).toBe(false);
    expect(semProximaAtualizacao(atualizacao('2026-10-26'), '2026-10-30', HOJE)).toBe(false);
    expect(semProximaAtualizacao(com('REVISADA', []), '2026-10-18', HOJE)).toBe(false);
    expect(semProximaAtualizacao(com('REVISADA', []), null, HOJE)).toBe(false);
  });
});
