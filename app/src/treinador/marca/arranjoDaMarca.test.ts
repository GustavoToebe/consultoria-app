import {
  alturaDaPreviaFixa, arranjoDaMarca, escalaParaCaber, FORMULARIO_E_PREVIA, GRADE_DAS_MINIATURAS_EM_DUAS, LARGURA_DO_FORMULARIO_DO_CONTATO,
  PREVIA_MINIMA_AO_LADO, VAO_DA_PREVIA,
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

  it('a prévia mínima comporta a grade das miniaturas em duas colunas e, no Contato, o celular e o e-mail lado a lado', () => {
    // Recuo de 20 do `Cartao` dos dois lados e a borda.
    expect(PREVIA_MINIMA_AO_LADO - 2 * 20 - 2 * 2).toBe(GRADE_DAS_MINIATURAS_EM_DUAS);
    const previaDoContato = FORMULARIO_E_PREVIA - LARGURA_DO_FORMULARIO_DO_CONTATO - VAO_DA_PREVIA;
    expect(previaDoContato - 2 * 20 - 2 * 2).toBeGreaterThanOrEqual(280 + 16 + 300);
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

describe('alturaDaPreviaFixa', () => {
  it('a da coluna do formulário, sem passar da janela', () => {
    expect(alturaDaPreviaFixa(null, 1080)).toBeUndefined();
    expect(alturaDaPreviaFixa(900, 1080)).toBe(900);
    // O recuo de cima (16) e a folga do botão de voltar ao topo (68) no fim da rolagem.
    expect(alturaDaPreviaFixa(1500, 1080)).toBe(1080 - 16 - 68);
  });
});
