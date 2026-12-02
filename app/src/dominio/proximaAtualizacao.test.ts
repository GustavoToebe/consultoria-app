import type { Atualizacao, FaseAtualizacao } from '../api/tipos';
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

  it('pasta ativa a mais de 3 dias (fase NENHUMA, o caso do Saraiva): "Sua próxima atualização: 26/10", em 7 dias', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-26'), HOJE)).toEqual({
      rotulo: 'Sua próxima atualização', data: '26/10', texto: 'Sua próxima atualização: 26/10', destaque: true, quando: 'Em 7 dias', destino: '/aluno/atualizacao',
    });
  });

  it.each([
    ['2026-10-22', 'AVISO', 'Em 3 dias'],
    ['2026-10-20', 'ABERTA', 'Amanhã'],
    ['2026-10-19', 'ABERTA', 'Hoje'],
  ] as const)('%s (%s): mesma frase, com "%s"', (data, fase, quando) => {
    const r = proximaAtualizacao(atualizacao(data, fase), HOJE);
    expect(r?.texto).toBe(`Sua próxima atualização: ${data.slice(8, 10)}/10`);
    expect(r?.quando).toBe(quando);
  });

  it('enviada ou revisada: a próxima ainda não existe, nada', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ENVIADA'), HOJE)).toBeNull();
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'REVISADA'), HOJE)).toBeNull();
  });

  it('com atraso avisado vale o novo prazo', () => {
    const r = proximaAtualizacao(atualizacao('2026-10-17', 'ABERTA', '2026-10-24'), HOJE);
    expect(r?.texto).toBe('Sua próxima atualização: 24/10');
    expect(r?.quando).toBe('Em 5 dias');
  });

  it('atrasada: "Atualização marcada para dd/mm" numa linha, neutra, sem "há N dias" (o atraso já está em Suas pendências)', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ATRASADA'), HOJE)).toMatchObject({
      texto: 'Atualização marcada para\u00A017/10', quando: null, destaque: false,
    });
    // O espaço antes da data não quebra: a data nunca fica partida nem sozinha na linha de baixo em 360 ou 390 px.
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'ATRASADA'), HOJE)?.rotulo).toContain('para'+String.fromCharCode(0xa0)+'17/10');
  });

  it('a fase salva no aparelho pode estar velha (sem internet): vale a recalculada para hoje', () => {
    expect(proximaAtualizacao(atualizacao('2026-10-17', 'NENHUMA'), HOJE)?.texto).toBe('Atualização marcada para\u00A017/10');
  });

  it('data de outro ano leva o ano', () => {
    expect(proximaAtualizacao(atualizacao('2027-01-05'), '2026-12-20')?.texto).toBe('Sua próxima atualização: 05/01/2027');
  });
});
