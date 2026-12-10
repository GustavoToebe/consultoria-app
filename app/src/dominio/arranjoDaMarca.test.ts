import {
  arranjoDaMarca, colunasDaMarca, colunasDoContato, escalaParaCaber, FORMULARIO_E_PREVIA, FORMULARIO_EM_DUAS_COLUNAS, GRADE_DAS_MINIATURAS_EM_DUAS,
  LARGURA_DO_FORMULARIO_DA_MARCA, MINIATURAS_AO_LADO, PAR_DE_CELULARES, PREVIA_MINIMA_AO_LADO, RECUO_DO_CARTAO_DA_PREVIA, VAO_DA_PREVIA,
} from './arranjoDaMarca';

describe('arranjoDaMarca', () => {
  it('sem medida não decide (nenhuma prévia pisca)', () => {
    expect(arranjoDaMarca(null)).toBeNull();
    expect(arranjoDaMarca(undefined)).toBeNull();
    expect(arranjoDaMarca(0)).toBeNull();
    expect(arranjoDaMarca(Number.NaN)).toBeNull();
  });

  it('abaixo do formulário + vão + prévia mínima (celular e 1280 dentro de Configurações): a prévia embaixo do formulário', () => {
    expect(FORMULARIO_E_PREVIA).toBe(720 + 24 + 564);
    expect(arranjoDaMarca(358)).toBe('empilhado');
    // 1280 de janela dentro de Configurações: 1280 - 240 (menu) - 300 (coluna) - 32 (recuo da Tela).
    expect(arranjoDaMarca(708)).toBe('empilhado');
    expect(arranjoDaMarca(FORMULARIO_E_PREVIA - 1)).toBe('empilhado');
  });

  it('a partir dele (1920 e 2560 dentro de Configurações): o formulário e a prévia ao lado', () => {
    expect(arranjoDaMarca(FORMULARIO_E_PREVIA)).toBe('larga');
    // 1920 de janela dentro de Configurações: 1920 - 240 - 300 - 32, com 40 de folga para a barra de rolagem.
    expect(arranjoDaMarca(1348)).toBe('larga');
    expect(arranjoDaMarca(2868)).toBe('larga');
  });

  it('a prévia mínima comporta a grade das miniaturas em duas colunas', () => {
    // Recuo de 20 do `Cartao` dos dois lados e a borda.
    expect(PREVIA_MINIMA_AO_LADO - 2 * 20 - 2 * 2).toBe(GRADE_DAS_MINIATURAS_EM_DUAS);
    expect(RECUO_DO_CARTAO_DA_PREVIA).toBe(44);
  });
});

describe('escalaParaCaber', () => {
  const base = { largura: 776, altura: 668 };
  it('sem medida, 0; nunca maior que o desenho', () => {
    expect(escalaParaCaber(base, { largura: 0 })).toBe(0);
    expect(escalaParaCaber(base, { largura: 2000 })).toBe(1);
  });
  it('pela largura no celular e pela menor das duas na prévia fixa', () => {
    expect(escalaParaCaber(base, { largura: 388 })).toBeCloseTo(0.5);
    expect(escalaParaCaber(base, { largura: 776, altura: 334 })).toBeCloseTo(0.5);
    expect(escalaParaCaber(base, { largura: 388, altura: 2000 })).toBeCloseTo(0.5);
  });
});

describe('colunasDaMarca', () => {
  it('a prévia tem a largura dos celulares na escala em que cabe na janela; o resto é do formulário', () => {
    expect(PAR_DE_CELULARES).toEqual({ largura: 776, altura: 668 });
    // No limite (1308): o formulário nos 720 dele e a prévia mínima.
    expect(colunasDaMarca(1308, 1080)).toEqual({ formulario: 720, previa: 564, colunasDoFormulario: 1, deitada: false, celulares: 520 });
    // 1920 de janela: ~1332 dentro de Configurações e ~1600 na rota inteira. Em 1080 de altura os celulares cabem a ~87%.
    expect(colunasDaMarca(1332, 1080)).toEqual({ formulario: 720, previa: 588, colunasDoFormulario: 1, deitada: false, celulares: 544 });
    expect(colunasDaMarca(1600, 1080)).toEqual({ formulario: 854, previa: 722, colunasDoFormulario: 1, deitada: false, celulares: 678 });
    // Janela mais alta: os celulares no tamanho do desenho (776 + o recuo do cartão).
    expect(colunasDaMarca(1600, 1440)).toEqual({ formulario: 756, previa: 820, colunasDoFormulario: 1, deitada: false, celulares: 776 });
  });

  it('com a prévia no tamanho dela, o formulário ganha a segunda coluna de cartões a partir de 856 (09/12; era 1096)', () => {
    expect(FORMULARIO_EM_DUAS_COLUNAS).toBe(856);
    // 1920 de janela na rota inteira com o menu aberto (~1630 de área): 884 de formulário, já em duas colunas; 2 px abaixo, uma.
    expect(colunasDaMarca(1630, 1080)).toEqual({ formulario: 884, previa: 722, colunasDoFormulario: 2, deitada: false, celulares: 678 });
    expect(colunasDaMarca(1601, 1080)).toEqual({ formulario: 855, previa: 722, colunasDoFormulario: 1, deitada: false, celulares: 678 });
    // 2560 de janela: ~1940 dentro de Configurações e ~2240 na rota inteira.
    expect(colunasDaMarca(1940, 1080)).toEqual({ formulario: 1194, previa: 722, colunasDoFormulario: 2, deitada: false, celulares: 678 });
    expect(colunasDaMarca(2240, 1080)).toEqual({ formulario: 1494, previa: 722, colunasDoFormulario: 2, deitada: false, celulares: 678 });
  });

  it('sobrando os 1096 do formulário, as miniaturas vão para o lado dos celulares (prévia deitada, de 420 a 640 de miniaturas)', () => {
    expect(colunasDaMarca(2424, 1080)).toEqual({ formulario: 1096, previa: 1304, colunasDoFormulario: 2, deitada: true, celulares: 776 });
    // 3440 × 1440: ~2788 dentro de Configurações e ~3088 na rota inteira; passado o máximo das miniaturas, cresce o formulário.
    expect(colunasDaMarca(2788, 1440)).toEqual({ formulario: 1288, previa: 1476, colunasDoFormulario: 2, deitada: true, celulares: 776 });
    expect(colunasDaMarca(3088, 1440)).toEqual({ formulario: 1588, previa: 1476, colunasDoFormulario: 2, deitada: true, celulares: 776 });
  });

  it('varredura: as duas colunas e o vão fecham na largura; o formulário nunca abaixo de 720 nem a prévia mais larga que o conteúdo dela', () => {
    for (const altura of [720, 900, 1080, 1440]) {
      for (let l = FORMULARIO_E_PREVIA; l <= 3600; l += 13) {
        const c = colunasDaMarca(l, altura);
        expect(c.formulario + VAO_DA_PREVIA + c.previa).toBe(l);
        expect(c.formulario).toBeGreaterThanOrEqual(LARGURA_DO_FORMULARIO_DA_MARCA);
        expect(c.previa).toBeGreaterThanOrEqual(PREVIA_MINIMA_AO_LADO);
        expect(c.celulares).toBeLessThanOrEqual(PAR_DE_CELULARES.largura);
        const conteudo = c.deitada ? c.celulares + 16 + MINIATURAS_AO_LADO.maximo : Math.max(PAR_DE_CELULARES.largura, GRADE_DAS_MINIATURAS_EM_DUAS);
        expect(c.previa).toBeLessThanOrEqual(conteudo + RECUO_DO_CARTAO_DA_PREVIA);
        if (c.deitada) expect(c.colunasDoFormulario).toBe(2);
      }
    }
  });
});

describe('colunasDoContato', () => {
  it('a prévia é uma coluna da largura de um celular (85% a 100% do desenho pela altura da janela) e o formulário fica com o resto', () => {
    expect(colunasDoContato(1332, 1080)).toEqual({ formulario: 941, previa: 367, colunasDoFormulario: 1, deitada: false, celulares: 323 });
    expect(colunasDoContato(1940, 1080)).toEqual({ formulario: 1549, previa: 367, colunasDoFormulario: 1, deitada: false, celulares: 323 });
    expect(colunasDoContato(2788, 1440)).toEqual({ formulario: 2340, previa: 424, colunasDoFormulario: 1, deitada: false, celulares: 380 });
  });
});
