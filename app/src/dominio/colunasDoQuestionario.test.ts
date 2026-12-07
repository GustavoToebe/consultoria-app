import { arranjoDoEditor } from './indiceDoQuestionario';
import { colunasDoQuestionario, larguraDoConjunto } from './colunasDoQuestionario';

describe('colunasDoQuestionario', () => {
  // 07/12 (Gustavo, 2ª decisão): índice 240, formulário flexível até 1000, prévia de 520 a 720; o que sobra é respiro à direita.
  it('três colunas: o formulário cresce até 1000 e depois a prévia até 720; o resto é sobra à direita', () => {
    // 1920 com o menu aberto (~1633 de área): prévia no mínimo, formulário com o resto, sem sobra.
    expect(colunasDoQuestionario(1633, 'tres')).toEqual({ indice: 240, editor: 825, previa: 520, vao: 24, sobra: 0 });
    // 2560 com o menu aberto (~2273): formulário no teto, prévia no máximo e 265 de respiro.
    expect(colunasDoQuestionario(2273, 'tres')).toEqual({ indice: 240, editor: 1000, previa: 720, vao: 24, sobra: 265 });
    // 3440: o conjunto não passa disso, o resto fica à direita.
    expect(colunasDoQuestionario(3089, 'tres')).toMatchObject({ editor: 1000, previa: 720, sobra: 1081 });
    // Logo no limiar: a prévia no mínimo.
    expect(colunasDoQuestionario(1280, 'tres')).toMatchObject({ editor: 472, previa: 520 });
    // Entre o mínimo e o teto: a prévia cresce só depois de o formulário chegar a 1000.
    expect(colunasDoQuestionario(1900, 'tres')).toMatchObject({ editor: 1000, previa: 612, sobra: 0 });
  });

  it('editor + prévia (sem a coluna do índice): um vão só; fração vai para a sobra', () => {
    expect(colunasDoQuestionario(1024, 'previa')).toEqual({ indice: 0, editor: 480, previa: 520, vao: 24, sobra: 0 });
    expect(colunasDoQuestionario(1249.5, 'previa')).toMatchObject({ editor: 705, previa: 520, sobra: 0.5 });
  });

  it('colunas + vãos + sobra = área; formulário até 1000, prévia de 520 a 720; sem sobra enquanto cabe', () => {
    for (let area = 1024; area <= 5200; area += 7.25) {
      const arranjo = arranjoDoEditor(area, true);
      if (arranjo === 'simples') continue;
      const c = colunasDoQuestionario(area, arranjo);
      const vaos = (arranjo === 'tres' ? 2 : 1) * c.vao;
      expect(c.indice + c.editor + c.previa + vaos + c.sobra).toBeCloseTo(area, 6);
      expect(c.previa).toBeGreaterThanOrEqual(520);
      expect(c.previa).toBeLessThanOrEqual(720);
      expect(c.editor).toBeGreaterThan(0);
      expect(c.editor).toBeLessThanOrEqual(1000);
      if (c.editor < 1000 || c.previa < 720) expect(c.sobra).toBeLessThan(1);
      expect(larguraDoConjunto(c)).toBe(area - c.sobra);
    }
  });

  it('fora da linha (área menor que a prévia): nada negativo', () => {
    const c = colunasDoQuestionario(300, 'previa');
    expect(c.editor).toBe(0);
    expect(c.previa).toBe(276);
  });
});
