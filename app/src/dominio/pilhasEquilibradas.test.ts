import { assentarBloco, blocosDasPilhas, distribuirNasPilhas, iniciarPilhas, pecasDaPilha, todosNasPilhas, type EstadoDasPilhas } from './pilhasEquilibradas';

type B = 'peso' | 'avaliacaoFisica' | 'progresso' | 'fotos';
const TODOS: B[] = ['peso', 'avaliacaoFisica', 'progresso', 'fotos'];
const VAO = 24;
const L = 1100;

const assentar = (e: EstadoDasPilhas<B>, medidas: [B, number, number?][]) =>
  medidas.reduce((atual, [b, altura, largura = L]) => assentarBloco(atual, b, { largura, altura }), e);

describe('distribuirNasPilhas', () => {
  it('1º à esquerda, 2º à direita, os demais na pilha mais baixa, empate à esquerda', () => {
    expect(distribuirNasPilhas([], VAO)).toEqual([]);
    expect(distribuirNasPilhas([500], VAO)).toEqual(['esquerda']);
    // O 2º vai à direita mesmo se a esquerda for a mais baixa.
    expect(distribuirNasPilhas([10, 900], VAO)).toEqual(['esquerda', 'direita']);
    expect(distribuirNasPilhas([400, 900, 300, 200], VAO)).toEqual(['esquerda', 'direita', 'esquerda', 'esquerda']);
    // Esquerda 400+24+600 = 1024 > direita 900: as fotos vão à direita.
    expect(distribuirNasPilhas([400, 900, 600, 200], VAO)).toEqual(['esquerda', 'direita', 'esquerda', 'direita']);
    expect(distribuirNasPilhas([900, 400, 100, 100], VAO)).toEqual(['esquerda', 'direita', 'direita', 'direita']);
    expect(distribuirNasPilhas([500, 500, 100], VAO)).toEqual(['esquerda', 'direita', 'esquerda']);
  });

  it('o vão conta: com o mesmo total de alturas, a pilha com mais cartões é a mais alta', () => {
    // Esquerda 300+24+300 = 624 contra a direita 610: o 4º vai à direita.
    expect(distribuirNasPilhas([300, 610, 300, 50], VAO)).toEqual(['esquerda', 'direita', 'esquerda', 'direita']);
  });

  it('o lado de um bloco não depende da própria altura', () => {
    expect(distribuirNasPilhas([400, 900, 1], VAO)[2]).toBe(distribuirNasPilhas([400, 900, 5000], VAO)[2]);
  });
});

describe('pilhas congeladas', () => {
  it('ao abrir, só os dois primeiros têm lado; com um só, ele fica à esquerda', () => {
    expect(blocosDasPilhas(iniciarPilhas(TODOS, VAO))).toEqual({ esquerda: ['peso'], direita: ['avaliacaoFisica'] });
    expect(blocosDasPilhas(iniciarPilhas<B>(['progresso'], VAO))).toEqual({ esquerda: ['progresso'], direita: [] });
  });

  it('cada bloco só é posto quando os anteriores já disseram a altura na mesma largura', () => {
    let e = iniciarPilhas(TODOS, VAO);
    e = assentar(e, [['peso', 500]]);
    expect(e.lados.progresso).toBeUndefined();
    // Avaliação medida em outra largura (no meio de um redimensionamento): ainda espera.
    e = assentar(e, [['avaliacaoFisica', 1400, 900]]);
    expect(e.lados.progresso).toBeUndefined();
    e = assentar(e, [['avaliacaoFisica', 1400]]);
    expect(e.lados.progresso).toBe('esquerda');
    expect(e.lados.fotos).toBeUndefined();
    e = assentar(e, [['progresso', 120]]);
    expect(blocosDasPilhas(e)).toEqual({ esquerda: ['peso', 'progresso', 'fotos'], direita: ['avaliacaoFisica'] });
  });

  it('aluno sem avaliação (cartão baixo): o progresso vai à direita e as fotos à mais baixa', () => {
    const e = assentar(iniciarPilhas(TODOS, VAO), [['peso', 700], ['avaliacaoFisica', 110], ['progresso', 120], ['fotos', 600]]);
    expect(blocosDasPilhas(e)).toEqual({ esquerda: ['peso'], direita: ['avaliacaoFisica', 'progresso', 'fotos'] });
  });

  it('aluno sem fotos e sem o progresso: só peso e avaliação, um de cada lado', () => {
    const e = assentar(iniciarPilhas<B>(['peso', 'avaliacaoFisica'], VAO), [['peso', 700], ['avaliacaoFisica', 110]]);
    expect(blocosDasPilhas(e)).toEqual({ esquerda: ['peso'], direita: ['avaliacaoFisica'] });
  });

  it('expandir, trocar Lista/Gráfico ou carregar mais (a mesma largura) não muda lado nenhum', () => {
    const pronto = assentar(iniciarPilhas(TODOS, VAO), [['peso', 500], ['avaliacaoFisica', 1400], ['progresso', 120], ['fotos', 300]]);
    const depois = assentar(pronto, [['progresso', 2600], ['peso', 900], ['avaliacaoFisica', 200], ['fotos', 50]]);
    expect(blocosDasPilhas(depois)).toEqual(blocosDasPilhas(pronto));
    expect(depois.medidas.progresso).toEqual({ largura: L, altura: 2600 });
  });

  it('largura nova (todos medidos nela) redistribui com as alturas daquele momento; largura 0 é ignorada', () => {
    const pronto = assentar(iniciarPilhas(TODOS, VAO), [['peso', 500], ['avaliacaoFisica', 1400], ['progresso', 120], ['fotos', 300]]);
    expect(blocosDasPilhas(pronto).esquerda).toEqual(['peso', 'progresso', 'fotos']);
    // Impressão: o bloco some (largura 0) e nada muda.
    expect(assentar(pronto, [['peso', 0, 0], ['avaliacaoFisica', 0, 0]])).toBe(pronto);
    // Parte medida na largura nova: ainda não redistribui.
    const meio = assentar(pronto, [['peso', 300, 1500], ['avaliacaoFisica', 1600, 1500]]);
    expect(blocosDasPilhas(meio)).toEqual(blocosDasPilhas(pronto));
    // O progresso cresceu (expandido) antes de a largura mudar: a conta nova o leva em conta.
    const nova = assentar(meio, [['progresso', 1700, 1500], ['fotos', 300, 1500]]);
    expect(blocosDasPilhas(nova)).toEqual({ esquerda: ['peso', 'progresso'], direita: ['avaliacaoFisica', 'fotos'] });
    expect(nova.larguraDaDecisao).toBe(1500);
    // De volta à mesma largura da decisão, com outras alturas: nada muda.
    expect(blocosDasPilhas(assentar(nova, [['progresso', 100, 1500]]))).toEqual(blocosDasPilhas(nova));
  });

  it('medida de bloco ainda sem lado é ignorada (ele nem montou)', () => {
    const e = iniciarPilhas(TODOS, VAO);
    expect(assentarBloco(e, 'fotos', { largura: L, altura: 300 })).toBe(e);
  });

  it('o último de cada pilha estica só com todos os blocos já numa pilha', () => {
    let e = iniciarPilhas(TODOS, VAO);
    expect(todosNasPilhas(e)).toBe(false);
    e = assentar(e, [['peso', 500], ['avaliacaoFisica', 1400]]);
    expect(todosNasPilhas(e)).toBe(false);
    e = assentar(e, [['progresso', 120]]);
    // As fotos têm lado e ainda não disseram a altura (que nunca decide lado): já pode esticar.
    expect(todosNasPilhas(e)).toBe(true);
    // Largura nova no meio da redistribuição: os lados continuam lá.
    expect(todosNasPilhas(assentar(e, [['fotos', 300], ['peso', 300, 1500]]))).toBe(true);
    expect(todosNasPilhas(iniciarPilhas(['peso'] as B[], VAO))).toBe(true);
  });

  it('bloco de altura 0 (cartão que não desenha nada) não ocupa a pilha nem soma o vão', () => {
    // Sem o 0, a esquerda (400+24+0) ainda seria 424; com ele fora, 400 < 410: o 4º vai à esquerda.
    expect(distribuirNasPilhas([400, 410, 0, 50], VAO)).toEqual(['esquerda', 'direita', 'esquerda', 'esquerda']);
    expect(distribuirNasPilhas([400, 410, 30, 50], VAO)).toEqual(['esquerda', 'direita', 'esquerda', 'direita']);
  });
});

describe('pecasDaPilha', () => {
  it('vão só entre os que aparecem; estica o último que aparece, e só com todos postos', () => {
    let e = iniciarPilhas(TODOS, VAO);
    // Ainda sem todos postos: ninguém estica; o vão já vale entre os que aparecem.
    expect(pecasDaPilha(e, 'esquerda')).toEqual([{ bloco: 'peso', vaoAntes: false, esticar: false }]);
    e = assentar(e, [['peso', 300], ['avaliacaoFisica', 900], ['progresso', 200]]);
    expect(blocosDasPilhas(e).esquerda).toEqual(['peso', 'progresso', 'fotos']);
    // As fotos ainda sem medida contam como aparecendo: são elas que esticam.
    expect(pecasDaPilha(e, 'esquerda')).toEqual([
      { bloco: 'peso', vaoAntes: false, esticar: false }, { bloco: 'progresso', vaoAntes: true, esticar: false }, { bloco: 'fotos', vaoAntes: true, esticar: true },
    ]);
    // As fotos não desenham nada (altura 0): ficam sem vão e sem esticar; estica o progresso.
    e = assentar(e, [['fotos', 0]]);
    expect(pecasDaPilha(e, 'esquerda')).toEqual([
      { bloco: 'peso', vaoAntes: false, esticar: false }, { bloco: 'progresso', vaoAntes: true, esticar: true }, { bloco: 'fotos', vaoAntes: false, esticar: false },
    ]);
    expect(pecasDaPilha(e, 'direita')).toEqual([{ bloco: 'avaliacaoFisica', vaoAntes: false, esticar: true }]);
  });

  it('o primeiro da pilha sem desenho: o vão não sobra em cima do seguinte', () => {
    let e = iniciarPilhas(TODOS, VAO);
    e = assentar(e, [['peso', 0], ['avaliacaoFisica', 900], ['progresso', 200], ['fotos', 100]]);
    expect(blocosDasPilhas(e).esquerda).toEqual(['peso', 'progresso', 'fotos']);
    expect(pecasDaPilha(e, 'esquerda').map((p) => p.vaoAntes)).toEqual([false, false, true]);
  });
});

