import { arranjoPrincipalComApoio } from './arranjoPrincipalComApoio';
import { abaDaRevisao, apoioDaRevisao } from './revisaoDaAtualizacao';

describe('revisão da atualização: medidas', () => {
  it('apoio pela faixa da tela (sem teto na composição: a principal ocupa o resto)', () => {
    expect(['compacta', 'normal', 'larga', 'ultralarga'].map((f) => apoioDaRevisao(f as never))).toEqual([360, 360, 400, 440]);
  });
  it('1280 com o menu aberto (área ~970 dentro da folga) já abre lado a lado; 390 empilha', () => {
    expect(arranjoPrincipalComApoio(968, true, apoioDaRevisao('compacta'))).toBe('lado');
    expect(arranjoPrincipalComApoio(358, true, apoioDaRevisao('compacta'))).toBe('empilhado');
  });
  it('aba da URL: Evolução só se a pessoa vê algum cartão dela', () => {
    expect(abaDaRevisao('evolucao', true)).toEqual({ ativa: 'evolucao', abas: ['respostas', 'evolucao'] });
    expect(abaDaRevisao('evolucao', false)).toEqual({ ativa: 'respostas', abas: ['respostas'] });
    expect(abaDaRevisao(['qualquer'], true).ativa).toBe('respostas');
    expect(abaDaRevisao(undefined, true).ativa).toBe('respostas');
  });
});
