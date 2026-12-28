import {
  atrasoDoAlunoParaTela, cobrancasEmAbertoParaTela, dataDoLembrete, diasParaTela, lembreteNaColuna, ORDENS_DOS_INADIMPLENTES,
  paginasDosInadimplentes, rotuloDoInadimplente, totaisDosInadimplentes, ultimoLembreteParaTela,
} from './inadimplentesPorAluno';

const HOJE = '2026-10-19';

describe('inadimplentes por aluno', () => {
  it('plural das cobranças em aberto e do atraso', () => {
    expect(cobrancasEmAbertoParaTela(1)).toBe('1 cobrança em aberto');
    expect(cobrancasEmAbertoParaTela(3)).toBe('3 cobranças em aberto');
    expect(atrasoDoAlunoParaTela(1)).toBe('Atraso de 1 dia');
    expect(atrasoDoAlunoParaTela(44)).toBe('Atraso de 44 dias');
    expect(diasParaTela(1234)).toBe('1.234 dias');
  });

  it('o último lembrete é o dia de Brasília do instante: 00:30 UTC ainda é o dia anterior', () => {
    expect(dataDoLembrete('2026-10-13T00:30:00Z', HOJE)).toBe('12/10');
    expect(dataDoLembrete('2025-12-20T15:00:00Z', HOJE)).toBe('20/12/2025');
    expect(dataDoLembrete(null, HOJE)).toBeNull();
    expect(dataDoLembrete('não é data', HOJE)).toBeNull();
    expect(ultimoLembreteParaTela('2026-10-12T15:00:00Z', HOJE)).toBe('Último lembrete em 12/10');
    expect(ultimoLembreteParaTela(null, HOJE)).toBe('Nenhum lembrete enviado');
    expect(lembreteNaColuna(null, HOJE)).toBe('Nenhum enviado');
  });

  it('o rótulo acessível junta quem, quanto, atraso e lembrete', () => {
    expect(rotuloDoInadimplente({
      alunoId: 'a', alunoNome: 'Aluna Ficticia', totalCentavos: 30000, cobrancasEmAberto: 2, maiorAtrasoDias: 44,
      cobrancaMaisAntigaId: 'c', ultimoLembreteEm: null,
    }, HOJE)).toBe('Aluna Ficticia: R$\u00a0300,00, 2 cobranças em aberto, atraso de 44 dias, nenhum lembrete enviado');
  });

  it('totais: contagem com milhar e valor nulo como "—", nunca zero inventado', () => {
    expect(totaisDosInadimplentes({ total: 1200, cobrancas: 3, valorTotalCentavos: 124000 }).map((t) => t.valor))
      .toEqual(['1.200', '3', 'R$\u00a01.240,00']);
    expect(totaisDosInadimplentes({ total: 0, cobrancas: 0, valorTotalCentavos: null })[2].valor).toBe('—');
  });

  it('páginas de 50 alunos, ao menos uma; as duas ordens com DIAS primeiro (o padrão da API)', () => {
    expect(paginasDosInadimplentes(0)).toBe(1);
    expect(paginasDosInadimplentes(50)).toBe(1);
    expect(paginasDosInadimplentes(51)).toBe(2);
    expect(ORDENS_DOS_INADIMPLENTES.map((o) => o.valor)).toEqual(['DIAS', 'VALOR']);
  });
});
