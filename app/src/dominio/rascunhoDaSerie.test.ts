import { aplicarRascunho, chaveDoRascunhoDaSerie, podarRascunhos, rascunhoDaSerie, referenciaDaChave, semRascunhosDaSerie, type ReferenciaDaSerie } from './rascunhoDaSerie';

const ref: ReferenciaDaSerie = { planoVersaoId: 'v1', exercicioUid: 'e1', exercicioId: 'x1', serieUid: 's1', data: '2026-11-25' };
const chave = chaveDoRascunhoDaSerie(ref);

describe('chave do rascunho', () => {
  it('muda com data, versão, exercício do dia e série', () => {
    const outras = [{ data: '2026-11-24' }, { planoVersaoId: 'v2' }, { exercicioUid: 'e2' }, { exercicioId: 'x2' }, { exercicioId: null }, { serieUid: 's2' }];
    for (const o of outras) expect(chaveDoRascunhoDaSerie({ ...ref, ...o })).not.toBe(chave);
  });
});

describe('aplicarRascunho', () => {
  it('guarda o que foi digitado e junta com o que já havia', () => {
    const a = aplicarRascunho({}, chave, { carga: 90 }, '2026-11-25');
    expect(a[chave]).toEqual({ carga: 90, repeticoes: null, em: '2026-11-25' });
    const b = aplicarRascunho(a, chave, { repeticoes: 7 }, '2026-11-25');
    expect(b[chave]).toEqual({ carga: 90, repeticoes: 7, em: '2026-11-25' });
    expect(a[chave]!.repeticoes).toBeNull();
  });
  it('apaga quando os dois campos ficam vazios ou quando a mudança é nula', () => {
    const a = aplicarRascunho({}, chave, { carga: 90, repeticoes: 7 }, '2026-11-25');
    expect(aplicarRascunho(a, chave, { carga: null, repeticoes: null }, '2026-11-25')).toEqual({});
    expect(aplicarRascunho(aplicarRascunho(a, chave, { carga: null }, '2026-11-25'), chave, { repeticoes: null }, '2026-11-25')).toEqual({});
    expect(aplicarRascunho(a, chave, null, '2026-11-25')).toEqual({});
  });
  it('não mexe nas outras séries', () => {
    const outra = chaveDoRascunhoDaSerie({ ...ref, serieUid: 's2' });
    const a = aplicarRascunho(aplicarRascunho({}, outra, { carga: 50 }, '2026-11-25'), chave, { carga: 90 }, '2026-11-25');
    expect(Object.keys(a).sort()).toEqual([chave, outra].sort());
    expect(Object.keys(aplicarRascunho(a, chave, null, '2026-11-25'))).toEqual([outra]);
  });
  it('atualiza o instante da digitação', () => {
    const a = aplicarRascunho({ [chave]: { carga: 90, repeticoes: null, em: '2026-11-24' } }, chave, { repeticoes: 7 }, '2026-11-25');
    expect(a[chave]!.em).toBe('2026-11-25');
  });
});

describe('podarRascunhos', () => {
  it('o digitado de outro dia fica (28/12); só sai o de treino anterior à data que o servidor aceita', () => {
    const vencido = chaveDoRascunhoDaSerie({ ...ref, data: '2026-09-25' });
    const mapa = {
      [chave]: { carga: 90, repeticoes: 7, em: '2026-11-25T10:00:00.000Z' },
      [vencido]: { carga: 50, repeticoes: 8, em: '2026-12-01T10:00:00.000Z' },
    };
    expect(Object.keys(podarRascunhos(mapa, '2026-09-26'))).toEqual([chave]);
    expect(Object.keys(podarRascunhos(mapa, '2026-09-25')).sort()).toEqual([vencido, chave].sort());
  });
  it('o guardado pela versão anterior (só com o dia) continua valendo, desde o começo do dia', () => {
    expect(podarRascunhos({ [chave]: { carga: 90, repeticoes: 7, dia: '2026-11-25' } }, '2026-09-26')).toEqual({ [chave]: { carga: 90, repeticoes: 7, em: '2026-11-25T03:00:00.000Z' } });
  });
  it('descarta entrada ilegível ou vazia sem quebrar', () => {
    expect(podarRascunhos(null, '2026-11-25')).toEqual({});
    expect(podarRascunhos('x', '2026-11-25')).toEqual({});
    const mapa = { a: null, b: { carga: 'x', repeticoes: 1, em: '2026-11-25' }, c: { carga: null, repeticoes: null, em: '2026-11-25' }, d: { carga: -1, repeticoes: 1, em: '2026-11-25' }, e: { carga: 10, repeticoes: 2 } };
    expect(podarRascunhos(mapa, '2026-11-25')).toEqual({});
  });
});

describe('"Repetir" não é digitação', () => {
  it('a marca fica ao validar e ao ler do aparelho, e sai quando o aluno muda um número', () => {
    const a = aplicarRascunho({}, chave, { repetido: true, carga: 60, repeticoes: 3 }, '2026-11-25');
    expect(aplicarRascunho(a, chave, { invalido: false }, '2026-11-25')[chave]?.repetido).toBe(true);
    expect(podarRascunhos(JSON.parse(JSON.stringify(a)), '2026-11-25')).toEqual(a);
    expect(aplicarRascunho(a, chave, { repeticoes: 4 }, '2026-11-25')[chave]?.repetido).toBeUndefined();
  });
});

describe('chave e série', () => {
  it('a chave volta a ser a referência, com e sem exercício da biblioteca', () => {
    expect(referenciaDaChave(chave)).toEqual(ref);
    expect(referenciaDaChave(chaveDoRascunhoDaSerie({ ...ref, exercicioId: null }))).toEqual({ ...ref, exercicioId: null });
    expect(referenciaDaChave('k')).toBeNull();
  });
  it('sem os rascunhos da série no dia, inclusive o do exercício trocado só hoje', () => {
    const trocado = chaveDoRascunhoDaSerie({ ...ref, exercicioId: 'x9' });
    const outroDia = chaveDoRascunhoDaSerie({ ...ref, data: '2026-11-24' });
    expect(Object.keys(semRascunhosDaSerie({ [chave]: 1, [trocado]: 1, [outroDia]: 1 }, ref))).toEqual([outroDia]);
  });
});

describe('rascunhoDaSerie', () => {
  it('devolve o digitado da série, ou nulo sem nada digitado', () => {
    const mapa = aplicarRascunho({}, chave, { carga: 90, repeticoes: 7 }, '2026-11-25');
    expect(rascunhoDaSerie(mapa, ref)).toMatchObject({ carga: 90, repeticoes: 7 });
    expect(rascunhoDaSerie(mapa, { ...ref, serieUid: 's9' })).toBeNull();
  });
});

describe('rascunho em placas', () => {
  const A = '2026-12-01|v1|e1|x1|a';
  const B = '2026-12-01|v1|e1|x1|b';
  it('guarda as placas com a conta em kg; voltar a kg (placas nulas) tira as placas; tudo nulo apaga', () => {
    let mapa = aplicarRascunho({}, 'k', { placas: 6, carga: 30 }, '2026-12-01');
    expect(mapa.k).toEqual({ carga: 30, repeticoes: null, placas: 6, em: '2026-12-01' });
    mapa = aplicarRascunho(mapa, 'k', { carga: 40, placas: null }, '2026-12-01');
    expect(mapa.k).toEqual({ carga: 40, repeticoes: null, em: '2026-12-01' });
    expect(aplicarRascunho({}, 'k', { placas: 60, carga: null }, '2026-12-01').k).toEqual({ carga: null, repeticoes: null, placas: 60, em: '2026-12-01' });
    expect(aplicarRascunho(mapa, 'k', { carga: null, placas: null }, '2026-12-01')).toEqual({});
  });
  it('a leitura do aparelho mantém as placas e descarta as ilegíveis', () => {
    expect(podarRascunhos({ [A]: { carga: 30, repeticoes: 8, placas: 6, em: '2026-12-01' }, [B]: { carga: 30, repeticoes: null, placas: 'x', em: '2026-12-01' } }, '2026-12-01'))
      .toEqual({ [A]: { carga: 30, repeticoes: 8, placas: 6, em: '2026-12-01' }, [B]: { carga: 30, repeticoes: null, em: '2026-12-01' } });
  });
});

describe('carga extra no rascunho', () => {
  const extra = { base: { valor: 100, unidade: 'kg' as const }, adicional: { valor: 1.25, unidade: 'kg' as const } };

  it('guarda a composição com a soma, mantém nas repetições e sai ao trocar a carga', () => {
    const com = aplicarRascunho({}, chave, { carga: 101.25, cargaExtra: extra }, '2026-11-25');
    expect(rascunhoDaSerie(com, ref)).toMatchObject({ carga: 101.25, repeticoes: null, cargaExtra: extra });
    const comReps = aplicarRascunho(com, chave, { repeticoes: 8 }, '2026-11-25');
    expect(rascunhoDaSerie(comReps, ref)?.cargaExtra).toEqual(extra);
    const semExtra = aplicarRascunho(comReps, chave, { carga: 100 }, '2026-11-25');
    expect(rascunhoDaSerie(semExtra, ref)).toMatchObject({ carga: 100, repeticoes: 8 });
  });

  it('ao ler do aparelho, composição ilegível sai e o resto fica', () => {
    const lido = podarRascunhos({ [chave]: { carga: 101.25, repeticoes: 8, cargaExtra: { base: { valor: -1, unidade: 'kg' } }, em: '2026-11-25' } }, '2026-11-25');
    expect(lido[chave]).toEqual({ carga: 101.25, repeticoes: 8, em: '2026-11-25' });
    const valido = podarRascunhos({ [chave]: { carga: 101.25, repeticoes: null, cargaExtra: extra, em: '2026-11-25' } }, '2026-11-25');
    expect(valido[chave]?.cargaExtra).toEqual(extra);
  });
});

describe('aparelho no rascunho', () => {
  const ref: ReferenciaDaSerie = { planoVersaoId: 'v1', exercicioUid: 'e1', exercicioId: 'x1', serieUid: 's1', data: '2026-10-19' };
  const chave = chaveDoRascunhoDaSerie(ref);
  const lado = [{ nome: 'Superior', anilhas: [{ kg: 20, quantidade: 1 }] }];
  const montagem = { aparelhoId: 'a1', apelido: 'Inclinado A', ajustes: [], esquerdo: lado, direito: lado };

  it('só o aparelho já guarda; carga digitada por cima tira as anilhas; `null` tira o aparelho', () => {
    const pino = { ...montagem, esquerdo: [], direito: [] };
    expect(rascunhoDaSerie(aplicarRascunho({}, chave, { montagem: pino }, '2026-10-19'), ref)?.montagem).toEqual(pino);
    const com = aplicarRascunho({}, chave, { montagem, carga: 40 }, '2026-10-19');
    expect(podarRascunhos(JSON.parse(JSON.stringify(com)), '2026-10-19')).toEqual(com);
    expect(rascunhoDaSerie(aplicarRascunho(com, chave, { repeticoes: 8 }, '2026-10-19'), ref)?.montagem).toEqual(montagem);
    expect(rascunhoDaSerie(aplicarRascunho(com, chave, { carga: 45 }, '2026-10-19'), ref)?.montagem).toEqual(pino);
    expect(rascunhoDaSerie(aplicarRascunho(com, chave, { montagem: null }, '2026-10-19'), ref)).toMatchObject({ carga: 40, repeticoes: null });
  });
});
