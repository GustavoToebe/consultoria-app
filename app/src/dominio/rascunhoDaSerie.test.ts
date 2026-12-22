import { aplicarRascunho, chaveDoRascunhoDaSerie, podarRascunhos, rascunhoDaSerie, type ReferenciaDaSerie } from './rascunhoDaSerie';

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
    expect(a[chave]).toEqual({ carga: 90, repeticoes: null, dia: '2026-11-25' });
    const b = aplicarRascunho(a, chave, { repeticoes: 7 }, '2026-11-25');
    expect(b[chave]).toEqual({ carga: 90, repeticoes: 7, dia: '2026-11-25' });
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
  it('atualiza o dia da digitação', () => {
    const a = aplicarRascunho({ [chave]: { carga: 90, repeticoes: null, dia: '2026-11-24' } }, chave, { repeticoes: 7 }, '2026-11-25');
    expect(a[chave]!.dia).toBe('2026-11-25');
  });
});

describe('podarRascunhos', () => {
  it('tira o digitado em dia anterior e fica com o de hoje, mesmo de treino em data passada', () => {
    const antigo = chaveDoRascunhoDaSerie({ ...ref, serieUid: 's2' });
    const deOntemDigitadoHoje = chaveDoRascunhoDaSerie({ ...ref, data: '2026-11-24', serieUid: 's3' });
    const mapa = {
      [chave]: { carga: 90, repeticoes: 7, dia: '2026-11-25' },
      [antigo]: { carga: 50, repeticoes: 8, dia: '2026-11-24' },
      [deOntemDigitadoHoje]: { carga: 60, repeticoes: null, dia: '2026-11-25' },
    };
    expect(Object.keys(podarRascunhos(mapa, '2026-11-25')).sort()).toEqual([chave, deOntemDigitadoHoje].sort());
  });
  it('descarta entrada ilegível ou vazia sem quebrar', () => {
    expect(podarRascunhos(null, '2026-11-25')).toEqual({});
    expect(podarRascunhos('x', '2026-11-25')).toEqual({});
    const mapa = { a: null, b: { carga: 'x', repeticoes: 1, dia: '2026-11-25' }, c: { carga: null, repeticoes: null, dia: '2026-11-25' }, d: { carga: -1, repeticoes: 1, dia: '2026-11-25' }, e: { carga: 10, repeticoes: 2 } };
    expect(podarRascunhos(mapa, '2026-11-25')).toEqual({});
  });
});

describe('rascunhoDaSerie', () => {
  it('devolve só carga e repetições, ou nulo sem nada digitado', () => {
    const mapa = aplicarRascunho({}, chave, { carga: 90, repeticoes: 7 }, '2026-11-25');
    expect(rascunhoDaSerie(mapa, ref)).toEqual({ carga: 90, repeticoes: 7 });
    expect(rascunhoDaSerie(mapa, { ...ref, serieUid: 's9' })).toBeNull();
  });
});

describe('rascunho em placas', () => {
  it('guarda as placas com a conta em kg; voltar a kg (placas nulas) tira as placas; tudo nulo apaga', () => {
    let mapa = aplicarRascunho({}, 'k', { placas: 6, carga: 30 }, '2026-12-01');
    expect(mapa.k).toEqual({ carga: 30, repeticoes: null, placas: 6, dia: '2026-12-01' });
    mapa = aplicarRascunho(mapa, 'k', { carga: 40, placas: null }, '2026-12-01');
    expect(mapa.k).toEqual({ carga: 40, repeticoes: null, dia: '2026-12-01' });
    expect(aplicarRascunho({}, 'k', { placas: 60, carga: null }, '2026-12-01').k).toEqual({ carga: null, repeticoes: null, placas: 60, dia: '2026-12-01' });
    expect(aplicarRascunho(mapa, 'k', { carga: null, placas: null }, '2026-12-01')).toEqual({});
  });
  it('a leitura do aparelho mantém as placas e descarta as ilegíveis', () => {
    expect(podarRascunhos({ a: { carga: 30, repeticoes: 8, placas: 6, dia: '2026-12-01' }, b: { carga: 30, repeticoes: null, placas: 'x', dia: '2026-12-01' } }, '2026-12-01'))
      .toEqual({ a: { carga: 30, repeticoes: 8, placas: 6, dia: '2026-12-01' }, b: { carga: 30, repeticoes: null, dia: '2026-12-01' } });
  });
});

describe('carga extra no rascunho', () => {
  const extra = { base: { valor: 100, unidade: 'kg' as const }, adicional: { valor: 1.25, unidade: 'kg' as const } };

  it('guarda a composição com a soma, mantém nas repetições e sai ao trocar a carga', () => {
    const com = aplicarRascunho({}, chave, { carga: 101.25, cargaExtra: extra }, '2026-11-25');
    expect(rascunhoDaSerie(com, ref)).toEqual({ carga: 101.25, repeticoes: null, cargaExtra: extra });
    const comReps = aplicarRascunho(com, chave, { repeticoes: 8 }, '2026-11-25');
    expect(rascunhoDaSerie(comReps, ref)?.cargaExtra).toEqual(extra);
    const semExtra = aplicarRascunho(comReps, chave, { carga: 100 }, '2026-11-25');
    expect(rascunhoDaSerie(semExtra, ref)).toEqual({ carga: 100, repeticoes: 8 });
  });

  it('ao ler do aparelho, composição ilegível sai e o resto fica', () => {
    const lido = podarRascunhos({ [chave]: { carga: 101.25, repeticoes: 8, cargaExtra: { base: { valor: -1, unidade: 'kg' } }, dia: '2026-11-25' } }, '2026-11-25');
    expect(lido[chave]).toEqual({ carga: 101.25, repeticoes: 8, dia: '2026-11-25' });
    const valido = podarRascunhos({ [chave]: { carga: 101.25, repeticoes: null, cargaExtra: extra, dia: '2026-11-25' } }, '2026-11-25');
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
    expect(rascunhoDaSerie(aplicarRascunho(com, chave, { montagem: null }, '2026-10-19'), ref)).toEqual({ carga: 40, repeticoes: null });
  });
});
