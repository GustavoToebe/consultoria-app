import {
  ALTURA_DO_SIMBOLO,
  BARRAS,
  BLOCO,
  blocosDeCanto,
  lerIndiceGuardado,
  posicoesDaGrade,
  retangulosDoConteudo,
  sortearSemRepetir,
  VARIACOES_DE_ABERTURA,
  VARIACOES_DE_CARREGAMENTO,
} from './medidas';

describe('sortearSemRepetir', () => {
  it('nunca devolve o anterior, para qualquer valor do sorteio', () => {
    for (const total of [2, 5]) {
      for (let anterior = 0; anterior < total; anterior++) {
        const vistos = new Set<number>();
        for (let passo = 0; passo <= 100; passo++) {
          const r = sortearSemRepetir(total, anterior, () => passo / 100 - (passo === 100 ? 1e-9 : 0));
          expect(r).not.toBe(anterior);
          expect(r).toBeGreaterThanOrEqual(0);
          expect(r).toBeLessThan(total);
          vistos.add(r);
        }
        expect(vistos.size).toBe(total - 1);
      }
    }
  });

  it('sem anterior, alcança todas as variações', () => {
    const vistos = new Set<number>();
    for (let passo = 0; passo < 100; passo++) vistos.add(sortearSemRepetir(5, null, () => passo / 100));
    expect(vistos.size).toBe(5);
  });

  it('anterior inválido é ignorado e uma só variação devolve 0', () => {
    expect(sortearSemRepetir(5, 9, () => 0.99)).toBe(4);
    expect(sortearSemRepetir(1, 0)).toBe(0);
  });

  it('as duas famílias têm 5 variações', () => {
    expect(VARIACOES_DE_ABERTURA).toHaveLength(5);
    expect(VARIACOES_DE_CARREGAMENTO).toHaveLength(5);
  });
});

describe('lerIndiceGuardado', () => {
  it('aceita só inteiro dentro do intervalo', () => {
    expect(lerIndiceGuardado('3', 5)).toBe(3);
    expect(lerIndiceGuardado('5', 5)).toBeNull();
    expect(lerIndiceGuardado('-1', 5)).toBeNull();
    expect(lerIndiceGuardado('x', 5)).toBeNull();
    expect(lerIndiceGuardado(null, 5)).toBeNull();
  });
});

describe('medidas da abertura nativa', () => {
  it('três barras 126×24 com espaço 17 somam 106 de altura', () => {
    expect(BARRAS).toMatchObject({ largura: 126, altura: 24, espaco: 17, raio: 5 });
    expect(ALTURA_DO_SIMBOLO).toBe(106);
  });
});

describe('posicoesDaGrade', () => {
  it('no 390×844 as linhas ficam em x = 3 + 96k e y = 38 + 96k, como na prévia', () => {
    const { xs, ys } = posicoesDaGrade(390, 844);
    expect(xs).toEqual([3, 99, 195, 291, 387]);
    expect(ys[0]).toBe(38);
    expect(ys).toContain(422);
    expect(ys).toHaveLength(9);
  });

  it('a grade passa pelo centro em qualquer janela', () => {
    for (const [l, a] of [[1280, 720], [1920, 1080], [3440, 1440]]) {
      const { xs, ys } = posicoesDaGrade(l, a);
      expect(xs).toContain(l / 2);
      expect(ys).toContain(a / 2);
    }
  });
});

describe('blocosDeCanto', () => {
  const tamanhos: [number, number][] = [
    [360, 800], [390, 844], [430, 932], [1280, 720], [1920, 1080], [2560, 1440], [3440, 1440],
  ];

  it.each(tamanhos)('em %i×%i os seis blocos aparecem, presos às laterais e sem encostar no conteúdo', (l, a) => {
    const blocos = blocosDeCanto(l, a);
    expect(blocos).toHaveLength(6);
    expect(blocos.filter((b) => b.x === l - BLOCO.margemLateral - BLOCO.largura)).toHaveLength(3);
    expect(blocos.filter((b) => b.x === BLOCO.margemLateral)).toHaveLength(3);
    for (const b of blocos) {
      for (const c of retangulosDoConteudo(l, a)) {
        const separados = b.x + b.largura <= c.x || c.x + c.largura <= b.x || b.y + b.altura <= c.y || c.y + c.altura <= b.y;
        expect(separados).toBe(true);
      }
    }
  });

  it('o 390×844 repete a prévia: direita em y 150, 214, 278; esquerda em 560, 624, 688', () => {
    const blocos = blocosDeCanto(390, 844);
    expect(blocos.slice(0, 3).map((b) => b.y)).toEqual([150, 214, 278]);
    expect(blocos.slice(3).map((b) => b.y)).toEqual([560, 624, 688]);
    expect(blocos.map((b) => b.tom)).toEqual(['cinza', 'vermelho', 'cinza', 'cinza', 'vermelho', 'cinza']);
  });

  it('janela baixa não encosta: bloco que não cabe some', () => {
    const blocos = blocosDeCanto(360, 480);
    for (const b of blocos) {
      for (const c of retangulosDoConteudo(360, 480)) {
        const separados = b.x + b.largura <= c.x || c.x + c.largura <= b.x || b.y + b.altura <= c.y || c.y + c.altura <= b.y;
        expect(separados).toBe(true);
      }
    }
  });
});
