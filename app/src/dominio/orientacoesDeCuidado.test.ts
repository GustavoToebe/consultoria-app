import { alvosDaOrientacao, corpoDaOrientacao, formDaOrientacao, resumoDaOrientacao } from './orientacoesDeCuidado';

const vazia = formDaOrientacao(undefined);

describe('orientações de cuidado', () => {
  it('tem os alvos de cada aba, sem a região escrita à mão', () => {
    expect(alvosDaOrientacao('ALERGENO').map((a) => a.codigo)).toEqual(expect.arrayContaining(['LACTOSE', 'GLUTEN', 'LEITE']));
    expect(alvosDaOrientacao('REGIAO')).toHaveLength(10);
    expect(alvosDaOrientacao('CONDICAO').map((a) => a.codigo)).toContain('GESTACAO_E_POS_PARTO');
  });

  it('envia vazio como nulo e não manda marca em alérgeno', () => {
    expect(corpoDaOrientacao('ALERGENO', 'LEITE', { ...vazia, texto: '  ', evitarMarcas: ['IMPACTO'], evitarExercicios: ['e1'] }, null))
      .toEqual({ alvoTipo: 'ALERGENO', alvoCodigo: 'LEITE', texto: null, nivelPadrao: null, evitar: null, preferir: null, evitarMarcas: [], versao: null, evitarExercicios: [], preferirExercicios: [] });
  });

  it('resume só o que foi escrito', () => {
    expect(resumoDaOrientacao(undefined)).toBeNull();
    expect(resumoDaOrientacao({ ...corpoDaOrientacao('REGIAO', 'JOELHO', { ...vazia, nivelPadrao: 'NAO_USAR', evitarMarcas: ['IMPACTO'] }, null), versao: 0 }))
      .toBe('Não usar · Marcas: Impacto');
    expect(resumoDaOrientacao({ ...corpoDaOrientacao('REGIAO', 'JOELHO', { ...vazia, evitarExercicios: ['e1', 'e2'], preferirExercicios: ['e3'] }, null), versao: 0 }))
      .toBe('Exercícios a evitar: 2 · Exercícios a preferir: 1');
  });
});
