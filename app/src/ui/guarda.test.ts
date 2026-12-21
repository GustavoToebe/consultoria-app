import { criarGuarda, SEM_GUARDA } from './guarda';

describe('guarda de saída', () => {
  it('sem alteração pendente roda a ação na hora', () => {
    const pedir = jest.fn();
    const acao = jest.fn();
    criarGuarda(pedir).confirmar(acao);
    expect(acao).toHaveBeenCalledTimes(1);
    expect(pedir).not.toHaveBeenCalled();
  });

  it('com alteração pendente pergunta e não roda a ação', () => {
    const pedir = jest.fn();
    const acao = jest.fn();
    const guarda = criarGuarda(pedir);
    guarda.registrar('editor');
    guarda.confirmar(acao);
    expect(pedir).toHaveBeenCalledWith(acao);
    expect(acao).not.toHaveBeenCalled();
  });

  it('desmarcar a tela volta a deixar sair sem perguntar', () => {
    const pedir = jest.fn();
    const guarda = criarGuarda(pedir);
    const desmarcar = guarda.registrar('editor');
    desmarcar();
    guarda.confirmar(jest.fn());
    expect(pedir).not.toHaveBeenCalled();
    expect(guarda.pendente()).toBe(false);
  });

  it('liberada, a saída passa sem perguntar até soltar (o Sair da conta não pergunta duas vezes)', () => {
    const pedir = jest.fn();
    const guarda = criarGuarda(pedir);
    guarda.registrar('editor');
    const soltar = guarda.liberar();
    expect(guarda.liberado()).toBe(true);
    const durante = jest.fn();
    guarda.confirmar(durante);
    expect(durante).toHaveBeenCalledTimes(1);
    expect(pedir).not.toHaveBeenCalled();
    soltar();
    expect(guarda.liberado()).toBe(false);
    guarda.confirmar(jest.fn());
    expect(pedir).toHaveBeenCalledTimes(1);
  });

  it('liberações sobrepostas só soltam quando todas soltam; soltar duas vezes não desconta duas', () => {
    const guarda = criarGuarda(jest.fn());
    const a = guarda.liberar();
    const b = guarda.liberar();
    a();
    a();
    expect(guarda.liberado()).toBe(true);
    b();
    expect(guarda.liberado()).toBe(false);
  });

  it('fora do provider tudo passa e liberar não faz nada', () => {
    const acao = jest.fn();
    SEM_GUARDA.confirmar(acao);
    expect(acao).toHaveBeenCalledTimes(1);
    expect(SEM_GUARDA.pendente()).toBe(false);
    expect(() => SEM_GUARDA.liberar()()).not.toThrow();
  });
});

describe('"Salvar e sair" da guarda (R1128-C03, 01/12)', () => {
  it('só oferece salvar quando toda tela pendente sabe salvar, e salva todas', async () => {
    const g = criarGuarda(jest.fn());
    expect(g.salvarPendentes()).toBeNull();
    const salvarA = jest.fn(() => Promise.resolve(true));
    const soltarA = g.registrar('a', salvarA);
    expect(await g.salvarPendentes()!()).toBe(true);
    expect(salvarA).toHaveBeenCalledTimes(1);
    const soltarB = g.registrar('b');
    expect(g.salvarPendentes()).toBeNull();
    soltarB();
    soltarA();
    expect(g.salvarPendentes()).toBeNull();
  });

  it('para no primeiro que falha', async () => {
    const g = criarGuarda(jest.fn());
    const depois = jest.fn(() => Promise.resolve(true));
    g.registrar('a', () => Promise.resolve(false));
    g.registrar('b', depois);
    expect(await g.salvarPendentes()!()).toBe(false);
    expect(depois).not.toHaveBeenCalled();
  });
});

describe('o que a pergunta diz da tela pendente (11/12)', () => {
  it('nome e alterações só com uma tela pendente, lidos na hora', () => {
    const g = criarGuarda(jest.fn());
    expect(g.sobrePendente()).toBeNull();
    let nome = 'Treino A';
    const soltarA = g.registrar('a', undefined, () => ({ nome }));
    nome = 'Treino B';
    expect(g.sobrePendente()).toEqual({ nome: 'Treino B' });
    const soltarB = g.registrar('b', undefined, () => ({ nome: 'Outro' }));
    expect(g.sobrePendente()).toBeNull();
    soltarB();
    soltarA();
    g.registrar('c');
    expect(g.sobrePendente()).toBeNull();
  });

  it('lista os pendentes com o descartar e o item, e o soltar velho não apaga o registro novo do mesmo id', () => {
    const g = criarGuarda(jest.fn());
    const descartar = jest.fn();
    const salvar = () => Promise.resolve(true);
    const velho = g.registrar('pasta:treino:1', salvar, () => ({ nome: 'Treino', item: 'Treino' }), descartar);
    g.registrar('pasta:treino:1', salvar, () => ({ nome: 'Treino', item: 'Treino' }), descartar);
    velho();
    expect(g.pendentes()).toEqual([{ id: 'pasta:treino:1', salvar, descartar, sobre: { nome: 'Treino', item: 'Treino' } }]);
  });
});
