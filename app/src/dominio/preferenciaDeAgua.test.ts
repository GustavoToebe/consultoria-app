import { metaQueVale, PREFERENCIA_DE_FABRICA, recipienteDaAgua, RECIPIENTE_PADRAO, rotuloDoRecipiente, textoDaOrigemDaMeta, validarMeta, validarRecipiente } from './preferenciaDeAgua';

describe('preferência da água (18/12)', () => {
  it('padrão de fábrica: um só recipiente, Copo 250 ml, sem meta', () => {
    expect(PREFERENCIA_DE_FABRICA).toEqual({ recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }], metaMl: null });
    expect(PREFERENCIA_DE_FABRICA.recipientes.map(rotuloDoRecipiente)).toEqual(['Copo · 250 ml']);
    expect(rotuloDoRecipiente({ id: 'x', nome: 'Squeeze', ml: 1500 })).toBe('Squeeze · 1,50 L');
  });

  it('a água usa o primeiro recipiente; dado antigo com vários vale pelo primeiro; lista vazia, o de fábrica', () => {
    const r = (id: string) => ({ id, nome: id, ml: 100 });
    expect(recipienteDaAgua({ recipientes: [r('a'), r('b')], metaMl: null })).toEqual(r('a'));
    expect(recipienteDaAgua({ recipientes: [], metaMl: null })).toEqual(RECIPIENTE_PADRAO);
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

  it('a dieta ganha da meta do cadastro do treinador, que ganha da do aluno; sem nenhuma, nula', () => {
    expect(metaQueVale(3, 2500, 2000)).toEqual({ ml: 3000, origem: 'TREINADOR', fonte: 'DIETA' });
    expect(metaQueVale(null, 2500, 2000)).toEqual({ ml: 2500, origem: 'TREINADOR', fonte: 'CADASTRO' });
    expect(metaQueVale(undefined, 2500, null)).toEqual({ ml: 2500, origem: 'TREINADOR', fonte: 'CADASTRO' });
    expect(metaQueVale(null, null, 2000)).toEqual({ ml: 2000, origem: 'ALUNO', fonte: 'ALUNO' });
    expect(metaQueVale(undefined, undefined, undefined)).toBeNull();
    expect(metaQueVale(null, null, null)).toBeNull();
  });

  it('zero, negativo e valor que não é número são ignorados em cada degrau', () => {
    expect(metaQueVale(0, 2500, 2000)).toEqual({ ml: 2500, origem: 'TREINADOR', fonte: 'CADASTRO' });
    expect(metaQueVale(Number.NaN, 0, 2000)).toEqual({ ml: 2000, origem: 'ALUNO', fonte: 'ALUNO' });
    expect(metaQueVale(-1, -500, Number.NaN)).toBeNull();
    expect(metaQueVale(0, 0, 0)).toBeNull();
    expect(metaQueVale(null, Number.POSITIVE_INFINITY, null)).toBeNull();
  });

  it('o texto da origem: do treinador (dieta ou cadastro), do aluno ou sem meta', () => {
    expect(textoDaOrigemDaMeta(metaQueVale(3, null, null))).toBe('Meta definida pelo seu treinador');
    expect(textoDaOrigemDaMeta(metaQueVale(null, 2500, 2000))).toBe('Meta definida pelo seu treinador');
    expect(textoDaOrigemDaMeta(metaQueVale(null, null, 2000))).toBe('Sua meta');
    expect(textoDaOrigemDaMeta(null)).toBe('Sem meta de água');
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
