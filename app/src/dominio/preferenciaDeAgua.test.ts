import { metaQueVale, motivoParaNaoAdicionar, moverRecipiente, PREFERENCIA_DE_FABRICA, rotuloDoRecipiente, validarMeta, validarRecipiente } from './preferenciaDeAgua';

describe('preferência da água (18/12)', () => {
  it('padrão de fábrica igual ao do servidor: Copo 250 e Garrafa 500, sem meta', () => {
    expect(PREFERENCIA_DE_FABRICA).toEqual({
      recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }, { id: 'padrao-garrafa', nome: 'Garrafa', ml: 500 }],
      metaMl: null,
    });
    expect(PREFERENCIA_DE_FABRICA.recipientes.map(rotuloDoRecipiente)).toEqual(['Copo · 250 ml', 'Garrafa · 500 ml']);
    expect(rotuloDoRecipiente({ id: 'x', nome: 'Squeeze', ml: 1500 })).toBe('Squeeze · 1,50 L');
  });

  it('valida o recipiente: nome de 1 a 30 aparado e tamanho de 1 a 5000 ml', () => {
    expect(validarRecipiente({ nome: '  Copo   grande ', tamanho: '300' })).toEqual({ erros: {}, valor: { nome: 'Copo grande', ml: 300 } });
    expect(validarRecipiente({ nome: 'Garrafa', tamanho: '0,75 L' }).valor).toEqual({ nome: 'Garrafa', ml: 750 });
    expect(validarRecipiente({ nome: '   ', tamanho: '' }).erros).toEqual({ nome: 'Dê um nome, como Copo ou Garrafa.', tamanho: 'Digite o tamanho em ml, como 250.' });
    expect(validarRecipiente({ nome: 'x'.repeat(31), tamanho: '250' }).erros.nome).toBe('Use até 30 caracteres.');
    expect(validarRecipiente({ nome: 'x'.repeat(30), tamanho: '250' }).valor?.nome).toHaveLength(30);
    expect(validarRecipiente({ nome: 'Copo', tamanho: '0' }).erros.tamanho).toBe('Digite um tamanho maior que zero.');
    expect(validarRecipiente({ nome: 'Copo', tamanho: '5001' }).erros.tamanho).toBe('Vai até 5.000 ml (5 L).');
    expect(validarRecipiente({ nome: 'Copo', tamanho: '5000' }).valor?.ml).toBe(5000);
    expect(validarRecipiente({ nome: 'Copo', tamanho: 'muito' }).erros.tamanho).toBe('Use só números, como 250 ou 0,5 L.');
    expect(validarRecipiente({ nome: 'Co\u0007po', tamanho: '250' }).valor?.nome).toBe('Copo');
  });

  it('até 3 recipientes', () => {
    const r = (id: string) => ({ id, nome: id, ml: 100 });
    expect(motivoParaNaoAdicionar([r('a'), r('b')])).toBeNull();
    expect(motivoParaNaoAdicionar([r('a'), r('b'), r('c')])).toBe('Limite de 3 recipientes.');
  });

  it('reordena para cima e para baixo; fora da lista não muda nada', () => {
    expect(moverRecipiente(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b']);
    expect(moverRecipiente(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moverRecipiente(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moverRecipiente(['a', 'b'], 1, 2)).toEqual(['a', 'b']);
  });

  it('a meta do treinador ganha da do aluno; sem nenhuma, nula', () => {
    expect(metaQueVale(3, 2000)).toEqual({ ml: 3000, origem: 'TREINADOR' });
    expect(metaQueVale(null, 2000)).toEqual({ ml: 2000, origem: 'ALUNO' });
    expect(metaQueVale(undefined, null)).toBeNull();
    expect(metaQueVale(0, null)).toBeNull();
  });

  it('meta do aluno em litros (ou ml acima de 100), de 0,5 L a 10 L', () => {
    expect(validarMeta('2,5')).toEqual({ ml: 2500 });
    expect(validarMeta('3 L')).toEqual({ ml: 3000 });
    expect(validarMeta('2500')).toEqual({ ml: 2500 });
    expect(validarMeta('2500 ml')).toEqual({ ml: 2500 });
    expect(validarMeta('0,4')).toEqual({ erro: 'A meta vai de 0,5 L a 10 L.' });
    expect(validarMeta('11')).toEqual({ erro: 'A meta vai de 0,5 L a 10 L.' });
    expect(validarMeta('')).toEqual({ erro: 'Digite a meta em litros, como 2,5.' });
    expect(validarMeta('muita')).toEqual({ erro: 'Use só números, como 2 ou 2,5.' });
  });
});
