import { configuracaoComecaAberta, dicaDoPeriodo, rotuloDaPasta, subtituloVisivel } from './cabecalhoDoEditor';

const AGORA = new Date('2026-12-10T12:00:00');

describe('rotuloDaPasta', () => {
  it('com o período, as duas datas sem o ano corrente e sem traço solto', () => {
    expect(rotuloDaPasta({ inicio: '2026-12-08', fim: '2026-12-22' }, AGORA)).toBe('Pasta 08/12–22/12');
    expect(rotuloDaPasta({ inicio: '2026-12-20', fim: '2027-01-10' }, AGORA)).toBe('Pasta 20/12–10/01/2027');
  });

  it('com uma data só, "desde" ou "até"', () => {
    expect(rotuloDaPasta({ inicio: '2026-12-08', fim: null }, AGORA)).toBe('Pasta desde 08/12');
    expect(rotuloDaPasta({ inicio: '', fim: '2026-12-22' }, AGORA)).toBe('Pasta até 22/12');
  });

  it('sem período, o nome da pasta ou "Pasta sem período"; nunca "—"', () => {
    expect(rotuloDaPasta({ inicio: null, fim: null, nome: ' Plano 17 ' }, AGORA)).toBe('Plano 17');
    expect(rotuloDaPasta({ inicio: null, fim: null, nome: '  ' }, AGORA)).toBe('Pasta sem período');
    expect(rotuloDaPasta({}, AGORA)).toBe('Pasta sem período');
    for (const p of [{}, { inicio: '2026-12-08' }, { fim: '2026-12-22' }]) expect(rotuloDaPasta(p, AGORA)).not.toMatch(/—/);
  });
});

describe('subtituloVisivel', () => {
  it('some quando é igual ao título (sem acento, caixa nem espaços) ou vazio', () => {
    expect(subtituloVisivel('Treino de Ana', 'Treino de Ana')).toBeUndefined();
    expect(subtituloVisivel('Treino de Ána', '  treino   de ana ')).toBeUndefined();
    expect(subtituloVisivel('Treino de Ana', '')).toBeUndefined();
    expect(subtituloVisivel('Treino de Ana', '   ')).toBeUndefined();
    expect(subtituloVisivel('Treino de Ana', null)).toBeUndefined();
  });

  it('fica quando diz outra coisa, sem os espaços das pontas', () => {
    expect(subtituloVisivel('Treino de Ana', ' Treino de novembro ')).toBe('Treino de novembro');
    expect(subtituloVisivel(undefined, 'Treino de novembro')).toBe('Treino de novembro');
  });
});

describe('dicaDoPeriodo', () => {
  it('diz o período da pasta e onde mudar', () => {
    expect(dicaDoPeriodo('02/11/2026', '29/11/2026', AGORA)).toBe('Período da pasta: 02/11 a 29/11. Para mudar, edite a pasta na ficha do aluno.');
    expect(dicaDoPeriodo('02/11/2026', '', AGORA)).toBe('Período da pasta: desde 02/11. Para mudar, edite a pasta na ficha do aluno.');
    expect(dicaDoPeriodo(null, '29/11/2027', AGORA)).toBe('Período da pasta: até 29/11/2027. Para mudar, edite a pasta na ficha do aluno.');
  });

  it('sem período, diz que a pasta ainda não tem; nunca "Período: —"', () => {
    expect(dicaDoPeriodo('', '', AGORA)).toBe('A pasta ainda não tem período. Para definir, edite a pasta na ficha do aluno.');
    expect(dicaDoPeriodo(null, undefined, AGORA)).not.toMatch(/—/);
  });
});

describe('configuracaoComecaAberta', () => {
  it('recolhida ao abrir ou trocar, com o título preenchido (plano do aluno e modelo)', () => {
    expect(configuracaoComecaAberta({ pendencia: false, modelo: false, titulo: 'Treino de dezembro' })).toBe(false);
    expect(configuracaoComecaAberta({ pendencia: false, modelo: true, titulo: 'Hipertrofia A' })).toBe(false);
  });

  it('abre na pendência de um campo dela', () => {
    expect(configuracaoComecaAberta({ pendencia: true, modelo: false, titulo: 'Treino de dezembro' })).toBe(true);
    expect(configuracaoComecaAberta({ pendencia: true, modelo: true, titulo: '' })).toBe(true);
  });

  it('plano recém-criado sem o título (obrigatório) abre; o modelo, sem campo obrigatório nela, não', () => {
    expect(configuracaoComecaAberta({ pendencia: false, modelo: false, titulo: '  ' })).toBe(true);
    expect(configuracaoComecaAberta({ pendencia: false, modelo: true, titulo: '' })).toBe(false);
  });
});
