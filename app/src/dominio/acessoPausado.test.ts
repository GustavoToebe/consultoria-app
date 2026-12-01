import { ErroApi } from '@plataforma/web';

import { CODIGO_ACESSO_PAUSADO, ehAcessoPausado, ordenarCobrancasParaRegularizacao, textoDoAvisoDePausa } from './acessoPausado';

describe('ehAcessoPausado', () => {
  it('reconhece 403 ACESSO_PAUSADO_POR_ATRASO', () => {
    expect(ehAcessoPausado(new ErroApi(403, CODIGO_ACESSO_PAUSADO, 'Acesso pausado'))).toBe(true);
  });

  it('ignora outros status, outros códigos e erros comuns', () => {
    expect(ehAcessoPausado(new ErroApi(403, 'ACESSO_NEGADO', 'Sem permissão'))).toBe(false);
    expect(ehAcessoPausado(new ErroApi(409, CODIGO_ACESSO_PAUSADO, 'Outro status'))).toBe(false);
    expect(ehAcessoPausado(new Error('falha de rede'))).toBe(false);
    expect(ehAcessoPausado(null)).toBe(false);
  });
});

describe('ordenarCobrancasParaRegularizacao', () => {
  it('coloca cobranças vencidas primeiro e ordena pelo vencimento mais antigo', () => {
    const entrada = [
      { id: 'futura-2', vencida: false, vencimento: '2026-12-05' },
      { id: 'vencida-recente', vencida: true, vencimento: '2026-10-05' },
      { id: 'futura-1', vencida: false, vencimento: '2026-11-05' },
      { id: 'vencida-antiga', vencida: true, vencimento: '2026-09-05' },
    ];
    expect(ordenarCobrancasParaRegularizacao(entrada).map((c) => c.id)).toEqual([
      'vencida-antiga',
      'vencida-recente',
      'futura-1',
      'futura-2',
    ]);
  });
});

describe('textoDoAvisoDePausa', () => {
  it('N dias, 1 dia (singular) e hoje, com o valor no formato de moeda', () => {
    expect(textoDoAvisoDePausa({ diasRestantes: 3, valorCentavos: 25_000 })).toBe('Seu acesso será pausado em 3 dias se a mensalidade de R$ 250,00 não for paga');
    expect(textoDoAvisoDePausa({ diasRestantes: 1, valorCentavos: 123_456 })).toBe('Seu acesso será pausado em 1 dia se a mensalidade de R$ 1.234,56 não for paga');
    expect(textoDoAvisoDePausa({ diasRestantes: 0, valorCentavos: 9_990 })).toBe('Seu acesso será pausado hoje se a mensalidade de R$ 99,90 não for paga');
    expect(textoDoAvisoDePausa({ diasRestantes: -1, valorCentavos: 9_990 })).toMatch(/pausado hoje/);
  });

  it('só informa: sem chamada de pagamento nem outro meio (regra das lojas, a mesma de `informacaoDaCobranca`)', () => {
    for (const diasRestantes of [0, 1, 3]) {
      expect(textoDoAvisoDePausa({ diasRestantes, valorCentavos: 25_000 })).not.toMatch(/treinador|pagar|pague|pagu|link|site/i);
    }
  });
});
