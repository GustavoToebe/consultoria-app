import { LARGURA_DA_TELA_DAS_TAGS, LARGURA_DO_PAINEL_DA_TAG, painelDaTagAoLado } from './arranjoDasTags';
import { LARGURA_MAXIMA } from '../tema/tokens';

describe('arranjo da tela Tags dos alunos (15/12)', () => {
  it('painel ao lado fora da faixa compacta; em cima nela', () => {
    expect(painelDaTagAoLado('compacta')).toBe(false);
    for (const faixa of ['normal', 'larga', 'ultralarga'] as const) expect(painelDaTagAoLado(faixa)).toBe(true);
  });
  it('painel de ~420 px e a tela sem teto próprio', () => {
    expect(LARGURA_DO_PAINEL_DA_TAG).toBe(420);
    expect(LARGURA_DA_TELA_DAS_TAGS).toBe(LARGURA_MAXIMA);
  });
});
