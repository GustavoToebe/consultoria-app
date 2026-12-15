import { nomeDoContratoEhGenerico, subtituloDoContrato, subtituloDoPlanoNovo } from './avisosDoInicio';

const HOJE = '2026-10-19';

describe('avisos do Início do aluno', () => {
  it('plano novo: dia relativo de Brasília', () => {
    expect(subtituloDoPlanoNovo('2026-10-19T12:00:00Z', HOJE)).toBe('Publicado pelo seu treinador · hoje');
    // 01:00 UTC do dia 20 ainda é dia 19 em Brasília.
    expect(subtituloDoPlanoNovo('2026-10-20T01:00:00Z', HOJE)).toBe('Publicado pelo seu treinador · hoje');
    expect(subtituloDoPlanoNovo('2026-10-17T12:00:00Z', HOJE)).toBe('Publicado pelo seu treinador · há 2 dias');
    expect(subtituloDoPlanoNovo(null, HOJE)).toBe('Publicado pelo seu treinador');
  });

  it('contrato: nome próprio fica; genérico ou vazio cai no "Enviado por"', () => {
    expect(subtituloDoContrato('Plano trimestral', 'Equipe Teste', '2026-10-17T15:00:00Z', HOJE)).toBe('Plano trimestral');
    for (const generico of ['contrato', ' Contrato ', 'CONTRATO', '', null, 'Sem título']) {
      expect(nomeDoContratoEhGenerico(generico)).toBe(true);
      expect(subtituloDoContrato(generico, 'Equipe Teste', '2026-10-17T15:00:00Z', HOJE)).toBe('Enviado por Equipe Teste · há 2 dias');
    }
    expect(subtituloDoContrato('contrato', null, null, HOJE)).toBe('Enviado pelo seu treinador');
  });
});
