import { LARGURA_EDITOR, LARGURA_FORMULARIO, LARGURA_LISTA, LARGURA_MAXIMA } from '../tema/tokens';
import { larguraMaximaDoConteudo, respiroLateralDaTela } from './larguraDoConteudo';

describe('larguraMaximaDoConteudo', () => {
  it('remove o teto de 1800 px quando a preferência é AUTOMATICA', () => {
    expect(larguraMaximaDoConteudo(undefined, 'AUTOMATICA')).toBeUndefined();
    expect(larguraMaximaDoConteudo(LARGURA_MAXIMA, 'AUTOMATICA')).toBeUndefined();
    expect(larguraMaximaDoConteudo(LARGURA_LISTA, 'AUTOMATICA')).toBeUndefined();
  });

  it('mantém o teto de 1800 px quando a preferência é LIMITADA', () => {
    expect(larguraMaximaDoConteudo(undefined, 'LIMITADA')).toBe(LARGURA_MAXIMA);
    expect(larguraMaximaDoConteudo(LARGURA_MAXIMA, 'LIMITADA')).toBe(LARGURA_MAXIMA);
    expect(larguraMaximaDoConteudo(LARGURA_LISTA, 'LIMITADA')).toBe(LARGURA_MAXIMA);
  });

  it('preserva tetos menores (formulários curtos, aluno e editor de 1 coluna) nos dois modos', () => {
    for (const modo of ['AUTOMATICA', 'LIMITADA'] as const) {
      expect(larguraMaximaDoConteudo(LARGURA_FORMULARIO, modo)).toBe(LARGURA_FORMULARIO);
      expect(larguraMaximaDoConteudo(720, modo)).toBe(720);
      expect(larguraMaximaDoConteudo(LARGURA_EDITOR, modo)).toBe(LARGURA_EDITOR);
    }
  });

  it('teto acima de 1800 (soma dos máximos do editor com prévia): vale ele em AUTOMATICA e 1800 em LIMITADA', () => {
    expect(larguraMaximaDoConteudo(2428, 'AUTOMATICA')).toBe(2428);
    expect(larguraMaximaDoConteudo(2428, 'LIMITADA')).toBe(LARGURA_MAXIMA);
  });
});

describe('larguraMaximaDoConteudo no painel do treinador (regra "sem faixa vazia", 07/12)', () => {
  it('ignora qualquer teto declarado em AUTOMATICA: o conteúdo ocupa a área toda', () => {
    for (const largura of [undefined, 640, 720, LARGURA_FORMULARIO, LARGURA_EDITOR, LARGURA_LISTA, LARGURA_MAXIMA, 2428]) {
      expect(larguraMaximaDoConteudo(largura, 'AUTOMATICA', true)).toBeUndefined();
    }
  });

  it('só quem escolheu "Limitada" tem teto, sempre o de 1800 px, também sobre os tetos menores', () => {
    for (const largura of [undefined, 640, LARGURA_EDITOR, LARGURA_MAXIMA, 2428]) {
      expect(larguraMaximaDoConteudo(largura, 'LIMITADA', true)).toBe(LARGURA_MAXIMA);
    }
  });
});

describe('respiroLateralDaTela', () => {
  it('sobe o respiro lateral para 48 px na faixa ultralarga e preserva nas demais', () => {
    expect(respiroLateralDaTela('compacta')).toBeUndefined();
    expect(respiroLateralDaTela('normal', 28)).toBe(28);
    expect(respiroLateralDaTela('larga', 16)).toBe(16);
    expect(respiroLateralDaTela('ultralarga')).toBe(48);
    expect(respiroLateralDaTela('ultralarga', 28)).toBe(48);
    expect(respiroLateralDaTela('ultralarga', 64)).toBe(64);
  });
});
