import type { Alimento, ConteudoDieta, ItemDieta, Refeicao } from '../api/tipos';
import { normalizarDieta } from './dieta';
import { resumoDaDietaLida, textoDoResumoDaDietaLida, trazerDietaDePdf } from './dietaDePdf';

const ARROZ: Alimento = {
  id: 'al-arroz', nome: 'Arroz fictício', baseQuantidade: 100, baseUnidade: 'g', kcal: 130, proteina: 2.5, carboidrato: 28, gordura: 0.3,
  fibra: 1.5, gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null,
};

const item = (uid: string, nome: string, extra: Partial<ItemDieta> = {}): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 150, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, manual: true, ...extra,
});
const refeicao = (uid: string, itens: ItemDieta[]): Refeicao => ({
  uid, nome: `Refeição ${uid}`, horario: null, observacao: null, modoDePreparo: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }],
});
const conteudo = (parcial: Partial<ConteudoDieta>): ConteudoDieta => ({ ...normalizarDieta(null), ...parcial });

const LIDA = conteudo({
  objetivo: 'Plano do PDF',
  aguaLitros: 3,
  refeicoes: [refeicao('r1', [item('i1', 'Arroz fictício', { alimentoId: 'al-arroz', manual: false }), item('i2', 'Prato do PDF')])],
});

describe('trazerDietaDePdf', () => {
  it('troca as refeições, calcula os valores dos itens da biblioteca e deixa o manual sem kcal', () => {
    const atual = conteudo({ objetivo: 'Meu objetivo', aguaLitros: null, refeicoes: [refeicao('antiga', [])], observacoes: 'Fica' });
    const novo = trazerDietaDePdf(atual, LIDA, [ARROZ]);
    expect(novo.refeicoes).toHaveLength(1);
    expect(novo.refeicoes[0].uid).not.toBe('r1');
    const [arroz, prato] = novo.refeicoes[0].opcoes[0].itens;
    expect(arroz.kcal).toBe(195); // 150 g × 130 kcal por 100 g
    expect(arroz.proteina).toBe(3.75);
    expect(arroz.fibra).toBe(2.25);
    expect(prato.kcal).toBeNull(); // nunca inventado
    expect(prato.manual).toBe(true);
    expect(novo.observacoes).toBe('Fica');
    expect(novo.objetivo).toBe('Meu objetivo'); // o do plano vale
    expect(novo.aguaLitros).toBe(3); // o plano não tinha
  });

  it('com o objetivo do plano em branco, usa o do PDF; alimento que não está mais na lista não quebra', () => {
    const novo = trazerDietaDePdf(conteudo({ objetivo: '  ' }), LIDA, []);
    expect(novo.objetivo).toBe('Plano do PDF');
    expect(novo.refeicoes[0].opcoes[0].itens[0].kcal).toBeNull();
  });

  it('leva as variações por dia com uids novos e deixa a raiz vazia', () => {
    const comVariacao = conteudo({ variacoes: [{ uid: 'v1', rotulo: 'Dieta A', dias: [1, 3], refeicoes: [refeicao('r2', [item('i3', 'Arroz fictício', { alimentoId: 'al-arroz', manual: false })])] }] });
    const novo = trazerDietaDePdf(conteudo({ refeicoes: [refeicao('antiga', [])] }), comVariacao, [ARROZ]);
    expect(novo.refeicoes).toEqual([]);
    expect(novo.variacoes).toHaveLength(1);
    expect(novo.variacoes[0].uid).not.toBe('v1');
    expect(novo.variacoes[0].dias).toEqual([1, 3]);
    expect(novo.variacoes[0].refeicoes[0].opcoes[0].itens[0].kcal).toBe(195);
  });
});

describe('resumo da dieta lida', () => {
  it('conta refeições, itens, variações e o que ficou sem biblioteca', () => {
    const r = resumoDaDietaLida(LIDA);
    expect(r).toEqual({ refeicoes: 1, variacoes: 0, itens: 2, semBiblioteca: 1 });
    expect(textoDoResumoDaDietaLida(r)).toEqual([
      'Lemos 1 refeição e 2 alimentos.',
      '1 alimento não está na sua biblioteca e fica sem kcal: troque pelo da biblioteca ou informe os valores no editor.',
    ]);
  });

  it('sem pendência, só a primeira linha; com variações, diz quantas', () => {
    const r = resumoDaDietaLida(conteudo({ variacoes: [
      { uid: 'a', rotulo: 'A', dias: [1], refeicoes: [refeicao('x', [item('i', 'Arroz fictício', { alimentoId: 'al-arroz', manual: false })])] },
      { uid: 'b', rotulo: 'B', dias: [2], refeicoes: [refeicao('y', [item('j', 'Arroz fictício', { alimentoId: 'al-arroz', manual: false })])] },
    ] }));
    expect(textoDoResumoDaDietaLida(r)).toEqual(['Lemos 2 refeições e 2 alimentos, em 2 variações por dia.']);
  });
});
