import { arranjoPrincipalComApoio } from './arranjoPrincipalComApoio';
import { abaDaRevisao, alturaMinimaDoFeedback, apoioDaRevisao, verAoLadoDisponivel } from './revisaoDaAtualizacao';

describe('revisão da atualização: medidas', () => {
  it('apoio pela faixa da tela (sem teto na composição: a principal ocupa o resto)', () => {
    expect(['compacta', 'normal', 'larga', 'ultralarga'].map((f) => apoioDaRevisao(f as never))).toEqual([360, 360, 400, 440]);
  });
  it('1280 com o menu aberto (área ~970 dentro da folga) já abre lado a lado; 390 empilha', () => {
    expect(arranjoPrincipalComApoio(968, true, apoioDaRevisao('compacta'))).toBe('lado');
    expect(arranjoPrincipalComApoio(358, true, apoioDaRevisao('compacta'))).toBe('empilhado');
  });
  it('feedback até a base só na janela alta, sem passar do fim da principal; sem medida, a altura do conteúdo', () => {
    expect(alturaMinimaDoFeedback(1440, 1180, 2400)).toBe(1180);
    expect(alturaMinimaDoFeedback(1440, 1180, 700)).toBe(700);
    expect(alturaMinimaDoFeedback(1440, undefined, 2400)).toBeUndefined();
    expect(alturaMinimaDoFeedback(1080, 820, 2400)).toBeUndefined();
  });
  it('aba da URL: Evolução só se a pessoa vê algum cartão dela', () => {
    const so = { evolucao: true, prescricao: false, aoLado: false };
    expect(abaDaRevisao('evolucao', so)).toEqual({ ativa: 'evolucao', abas: ['respostas', 'evolucao'] });
    expect(abaDaRevisao('evolucao', { ...so, evolucao: false })).toEqual({ ativa: 'respostas', abas: ['respostas'] });
    expect(abaDaRevisao(['qualquer'], so).ativa).toBe('respostas');
    expect(abaDaRevisao(undefined, so).ativa).toBe('respostas');
  });
  it('aba "Prescrição no envio": só com algum tipo do prescrito visível e some com a prescrição ao lado', () => {
    const todas = { evolucao: true, prescricao: true, aoLado: false };
    expect(abaDaRevisao('prescricao', todas)).toEqual({ ativa: 'prescricao', abas: ['respostas', 'evolucao', 'prescricao'] });
    expect(abaDaRevisao(['prescricao'], { ...todas, evolucao: false })).toEqual({ ativa: 'prescricao', abas: ['respostas', 'prescricao'] });
    expect(abaDaRevisao('prescricao', { ...todas, prescricao: false })).toEqual({ ativa: 'respostas', abas: ['respostas', 'evolucao'] });
    // Ao lado: o endereço da aba abre as Respostas (a prescrição já está à vista) e a Evolução continua.
    expect(abaDaRevisao('prescricao', { ...todas, aoLado: true })).toEqual({ ativa: 'respostas', abas: ['respostas', 'evolucao'] });
    expect(abaDaRevisao('evolucao', { ...todas, aoLado: true }).ativa).toBe('evolucao');
  });
  it('"Ver ao lado" só lado a lado e com a janela de 1600 ou mais', () => {
    expect(verAoLadoDisponivel(1600, true)).toBe(true);
    expect(verAoLadoDisponivel(3440, true)).toBe(true);
    expect(verAoLadoDisponivel(1599, true)).toBe(false);
    expect(verAoLadoDisponivel(1920, false)).toBe(false);
    expect(verAoLadoDisponivel(Number.NaN, true)).toBe(false);
  });
});
