import { colunasDaGrade, empilharEmColunas, larguraDoTitulo, linhasDaGrade, type SegmentoDoInicio } from './grade';

const pilhas = (s: SegmentoDoInicio[]) => s.map((x) => (x.tipo === 'largo' ? x.id : x.colunas.map((c) => c.join('+')).join(' | ')));

describe('Início em colunas independentes (sem vão vertical)', () => {
  const um = { atualizacoes: 1, interessados: 1, treinos: 1, pastas: 1, agenda: 1, financeiro: 1, recebido: 1, alunos: 1, aniversarios: 1 } as const;

  it('sem medidas, os primeiros blocos abrem as colunas da esquerda para a direita, na ordem', () => {
    expect(pilhas(empilharEmColunas(['atualizacoes', 'interessados', 'treinos', 'pastas', 'agenda'], 3, um)))
      .toEqual(['atualizacoes+pastas | interessados+agenda | treinos']);
  });

  it('o próximo bloco vai para a coluna mais baixa: o baixo (Aniversários) deixa o de baixo subir', () => {
    // Coluna 1 tem Aniversários (100); a 2 tem Alunos (400): o seguinte sobe para a 1, não espera a linha acabar.
    const seg = empilharEmColunas(['aniversarios', 'alunos', 'pastas', 'agenda'], 2, um, { aniversarios: 100, alunos: 400, pastas: 200, agenda: 150 });
    expect(pilhas(seg)).toEqual(['aniversarios+pastas+agenda | alunos']);
  });

  it('a diferença entre a coluna mais alta e a mais baixa nunca passa do maior bloco (guloso)', () => {
    const ids = ['atualizacoes', 'interessados', 'treinos', 'pastas', 'agenda', 'financeiro', 'recebido', 'alunos', 'aniversarios'] as const;
    const alturas: Record<string, number> = { atualizacoes: 220, interessados: 180, treinos: 340, pastas: 260, agenda: 420, financeiro: 300, recebido: 380, alunos: 440, aniversarios: 90 };
    for (const n of [2, 3, 4, 5, 6]) {
      const [seg] = empilharEmColunas(ids, n, um, alturas);
      if (seg.tipo !== 'colunas') throw new Error('esperava colunas');
      const soma = seg.colunas.map((c) => c.reduce((s, id) => s + alturas[id] + 16, 0));
      expect(Math.max(...soma) - Math.min(...soma)).toBeLessThanOrEqual(Math.max(...Object.values(alturas)) + 16);
    }
  });

  it('o bloco que pede a grade inteira quebra a lista e as colunas recomeçam depois dele', () => {
    const seg = empilharEmColunas(['atualizacoes', 'interessados', 'recebido', 'alunos', 'pastas'], 3, { ...um, recebido: 3 });
    expect(pilhas(seg)).toEqual(['atualizacoes | interessados', 'recebido', 'alunos | pastas']);
  });

  it('tamanho menor que a grade vale uma coluna; com 1 coluna sai uma pilha só, na ordem', () => {
    expect(pilhas(empilharEmColunas(['agenda', 'alunos'], 4, { agenda: 2 }))).toEqual(['agenda | alunos']);
    expect(pilhas(empilharEmColunas(['recebido', 'agenda', 'alunos'], 1, { recebido: 3 }))).toEqual(['recebido+agenda+alunos']);
  });

  it('nunca perde nem repete bloco', () => {
    const ids = ['atualizacoes', 'interessados', 'treinos', 'pastas', 'agenda', 'financeiro', 'recebido', 'alunos'] as const;
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const todos = empilharEmColunas(ids, n).flatMap((s) => (s.tipo === 'largo' ? [s.id] : s.colunas.flat()));
      expect([...todos].sort()).toEqual([...ids].sort());
    }
  });
});

describe('grade do painel', () => {
  it('colunas pela largura e faixa: 1 no celular, 3 em 1280/1440, 4 em normal, 5 em 1920 e 6 em 2560+', () => {
    expect(colunasDaGrade(0)).toBe(1);
    expect(colunasDaGrade(358)).toBe(1);
    expect(colunasDaGrade(640)).toBe(2);
    // Notebook 16:9 (pedido de 07/12): 1280×720 e 1366×768 com o menu aberto (~1000 e ~1090 de área) ou recolhido: nunca uma coluna só.
    for (const largura of [900, 1008, 1094, 1250, 1334]) expect(colunasDaGrade(largura)).toBeGreaterThanOrEqual(2);
    // 1280 com o menu aberto (~980 a 1000 px de painel) e 1440 (~1160).
    expect(colunasDaGrade(980)).toBe(3);
    expect(colunasDaGrade(1160)).toBe(3);
    // 1440 com o menu recolhido (~1320, faixa normal -> 4).
    expect(colunasDaGrade(1320)).toBe(4);
    // 1920 (~1640, faixa larga -> 5) e 2560+ (~2400, faixa ultralarga -> 6).
    expect(colunasDaGrade(1640)).toBe(5);
    expect(colunasDaGrade(2400)).toBe(6);
    expect(colunasDaGrade(3200)).toBe(6);
  });

  // tela larga: revisão (24/11): a faixa larga chega a 6 quando 6 colunas mínimas cabem; abaixo disso a coluna mínima decide.
  it('na faixa larga, 6 colunas a partir de ~1916 px (2560 com o menu aberto) e 5 em 1920', () => {
    expect(colunasDaGrade(1640, 1, 'larga')).toBe(5);
    expect(colunasDaGrade(1915, 1, 'larga')).toBe(5);
    expect(colunasDaGrade(1916, 1, 'larga')).toBe(6);
    expect(colunasDaGrade(2288, 1, 'larga')).toBe(6);
    // Com o texto ampliado a coluna mínima cresce e a 6ª só entra mais tarde.
    expect(colunasDaGrade(2000, 1, 'larga')).toBe(6);
    expect(colunasDaGrade(2000, 1.4, 'larga')).toBe(5);
    // Em 6 colunas a ordem de fábrica fecha as duas linhas inteiras (o mesmo desenho de 3440).
    const linhas = linhasDaGrade(['atualizacoes', 'interessados', 'treinos', 'pastas', 'agenda', 'financeiro', 'recebido', 'alunos'], 6);
    expect(linhas.map((l) => l.reduce((s, c) => s + c.colunas, 0))).toEqual([6, 6]);
  });

  it('cada coluna cabe o título e os três ícones numa linha, também com o texto ampliado', () => {
    for (const fator of [1, 1.12, 1.25, 1.4]) {
      for (let largura = 300; largura <= 3000; largura += 11) {
        const colunas = colunasDaGrade(largura, fator);
        const bloco = (largura - 16 * (colunas - 1)) / colunas;
        if (colunas > 1) expect(bloco - 42).toBeGreaterThanOrEqual(larguraDoTitulo(fator) + 3 * 44 + 4 + 8);
      }
    }
    expect(colunasDaGrade(980, 1.4)).toBe(2);
  });

  it('na ordem padrão, com 4 colunas: 4 blocos, Agenda e Financeiro, barras e rosca', () => {
    const linhas = linhasDaGrade(['atualizacoes', 'interessados', 'treinos', 'pastas', 'agenda', 'financeiro', 'recebido', 'alunos'], 4);
    expect(linhas.map((l) => l.map((c) => `${c.id}:${c.colunas}`))).toEqual([
      ['atualizacoes:1', 'interessados:1', 'treinos:1', 'pastas:1'],
      ['agenda:2', 'financeiro:2'],
      ['recebido:3', 'alunos:1'],
    ]);
  });

  it('com 1 coluna, um bloco por linha, sem passar da grade', () => {
    const linhas = linhasDaGrade(['recebido', 'agenda', 'alunos'], 1);
    expect(linhas).toEqual([[{ id: 'recebido', colunas: 1 }], [{ id: 'agenda', colunas: 1 }], [{ id: 'alunos', colunas: 1 }]]);
  });

  it('o tamanho escolhido muda a largura; ausente vale o de fábrica; nunca passa da grade', () => {
    const ids = ['alunos', 'agenda', 'pastas'] as const;
    const tam = (n: number, t?: Parameters<typeof linhasDaGrade>[2]) => linhasDaGrade(ids, n, t).map((l) => l.map((c) => `${c.id}:${c.colunas}`));
    expect(tam(4, { alunos: 3, agenda: 1 })).toEqual([['alunos:3', 'agenda:1'], ['pastas:1']]);
    expect(tam(2, { alunos: 3 })).toEqual([['alunos:2'], ['agenda:2'], ['pastas:1']]);
    expect(tam(4)).toEqual([['alunos:1', 'agenda:2', 'pastas:1']]);
    // Em 1 coluna o tamanho não tem efeito (continua gravado para a tela larga).
    expect(tam(1, { alunos: 3, pastas: 2 })).toEqual([['alunos:1'], ['agenda:1'], ['pastas:1']]);
  });

  it('o bloco que não cabe começa a linha seguinte', () => {
    const linhas = linhasDaGrade(['alunos', 'pastas', 'recebido'], 4);
    expect(linhas.map((l) => l.map((c) => c.id))).toEqual([['alunos', 'pastas'], ['recebido']]);
  });

  it('evita cartão sozinho na última linha quando a linha anterior tem 3+ blocos', () => {
    const cinco = linhasDaGrade(['atualizacoes', 'interessados', 'treinos', 'pastas', 'alunos'], 4, {
      atualizacoes: 1, interessados: 1, treinos: 1, pastas: 1, alunos: 1,
    });
    expect(cinco.map((l) => l.map((c) => c.id))).toEqual([
      ['atualizacoes', 'interessados', 'treinos'],
      ['pastas', 'alunos'],
    ]);

    const sete = linhasDaGrade(['atualizacoes', 'interessados', 'treinos', 'pastas', 'alunos', 'agenda', 'financeiro'], 6, {
      atualizacoes: 1, interessados: 1, treinos: 1, pastas: 1, alunos: 1, agenda: 1, financeiro: 1,
    });
    expect(sete.map((l) => l.map((c) => c.id))).toEqual([
      ['atualizacoes', 'interessados', 'treinos', 'pastas', 'alunos'],
      ['agenda', 'financeiro'],
    ]);
  });
});
