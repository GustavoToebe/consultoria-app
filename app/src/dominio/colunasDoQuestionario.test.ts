import { arranjoDoEditor } from './indiceDoQuestionario';
import { colunasDoQuestionario, larguraDoConjunto } from './colunasDoQuestionario';

describe('colunasDoQuestionario', () => {
  // 07/12 (regra "sem faixa vazia"): índice 240 fixo, formulário 1,2 para a prévia 1 (mínimo 420), sem teto e sem sobra.
  it('três colunas: o resto depois de índice e vãos se divide em 1,2 para 1, sem sobra em 1920, 2560 e 3440', () => {
    // 1920 com o menu aberto (~1633 de área): 1633 - 240 - 48 = 1345 -> prévia 611, formulário 734.
    expect(colunasDoQuestionario(1633, 'tres')).toEqual({ indice: 240, editor: 734, previa: 611, vao: 24, sobra: 0 });
    // 2560 com o menu aberto (~2273): nada fica à direita.
    expect(colunasDoQuestionario(2273, 'tres')).toMatchObject({ editor: 1083, previa: 902, sobra: 0 });
    // 3440 (~3089): o conjunto ocupa a área toda.
    const c = colunasDoQuestionario(3089, 'tres');
    expect(c.sobra).toBe(0);
    expect(c.editor / c.previa).toBeCloseTo(1.2, 1);
    // No limiar a prévia fica no mínimo de 420.
    expect(colunasDoQuestionario(1200, 'tres')).toMatchObject({ editor: 492, previa: 420 });
  });

  it('editor + prévia (sem a coluna do índice): um vão só; fração vai para a sobra', () => {
    expect(colunasDoQuestionario(1024, 'previa')).toEqual({ indice: 0, editor: 546, previa: 454, vao: 24, sobra: 0 });
    expect(colunasDoQuestionario(1249.5, 'previa')).toMatchObject({ editor: 669, previa: 556, sobra: 0.5 });
  });

  it('colunas + vãos + sobra = área; prévia de 420 para cima; nunca sobra mais que a fração', () => {
    for (let area = 1024; area <= 5200; area += 7.25) {
      const arranjo = arranjoDoEditor(area, true);
      if (arranjo === 'simples') continue;
      const c = colunasDoQuestionario(area, arranjo);
      const vaos = (arranjo === 'tres' ? 2 : 1) * c.vao;
      expect(c.indice + c.editor + c.previa + vaos + c.sobra).toBeCloseTo(area, 6);
      expect(c.previa).toBeGreaterThanOrEqual(420);
      expect(c.editor).toBeGreaterThan(0);
      expect(c.sobra).toBeLessThan(1);
      expect(larguraDoConjunto(c)).toBe(area - c.sobra);
    }
  });

  it('fora da linha (área menor que a prévia): nada negativo', () => {
    const c = colunasDoQuestionario(300, 'previa');
    expect(c.editor).toBe(0);
    expect(c.previa).toBe(276);
  });
});
