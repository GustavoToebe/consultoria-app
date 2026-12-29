import { DIGITADO_AGORA_MS, digitadas, registroDaPreenchida, situacaoDaPreenchida, textoDaSituacao, textoDasSalvas, treinosSemSalvar } from './preenchidas';
import { chaveDoRascunhoDaSerie, type ContextoDoRascunho, type RascunhoDaSerie } from './rascunhoDaSerie';

const contexto: ContextoDoRascunho = { sessaoUid: 's', sessaoNome: 'Peito', exercicioNome: 'Supino', numero: 1, semCarga: false, preparacao: false, trabalho: true };
const EM = '2026-12-26T15:00:00.000Z';
const r = (m: Partial<RascunhoDaSerie>): RascunhoDaSerie => ({ carga: null, repeticoes: null, em: EM, contexto, ...m });
const chaveDe = (serieUid: string, data = '2026-12-26', planoVersaoId = 'v1') => chaveDoRascunhoDaSerie({ planoVersaoId, exercicioUid: 'e1', exercicioId: 'x1', serieUid, data });
const emKg = () => ({ emPlacas: false, pesoDaPlacaKg: null });
const nenhuma = () => false;

describe('quando o digitado vale como série feita', () => {
  it.each([
    ['peso e repetições', r({ carga: 40, repeticoes: 8 }), 'COMPLETA'],
    ['só o peso', r({ carga: 40 }), 'SO_PESO'],
    ['só as repetições num exercício com carga', r({ repeticoes: 8 }), 'SEM_PESO'],
    ['zero repetição não conta como repetição', r({ carga: 40, repeticoes: 0 }), 'SO_PESO'],
    ['exercício sem carga: bastam as repetições', r({ repeticoes: 8, contexto: { ...contexto, semCarga: true } }), 'COMPLETA'],
    ['aquecimento só com as repetições', r({ repeticoes: 12, contexto: { ...contexto, preparacao: true } }), 'COMPLETA'],
    ['aquecimento só com o peso ajustado: anotar é opcional', r({ carga: 20, contexto: { ...contexto, preparacao: true } }), 'NADA'],
    ['preenchida pelo "Repetir", sem digitar nada', r({ carga: 40, repeticoes: 8, repetido: true }), 'REPETIDA'],
    ['texto que não é número', r({ carga: 40, repeticoes: 8, invalido: true }), 'INVALIDA'],
    ['carga que o servidor recusa', r({ carga: 2000.5, repeticoes: 8 }), 'INVALIDA'],
    ['repetições que o servidor recusa', r({ carga: 40, repeticoes: 501 }), 'INVALIDA'],
    ['placas fora da faixa', r({ placas: 60, repeticoes: 8 }), 'INVALIDA'],
    ['etapa completa', r({ etapas: [{ posicao: 1, repeticoes: 5 }], gravacao: { carga: 40, repeticoes: 5, concluida: false, etapas: [], referenciaCarga: null, referenciaOrigem: null } }), 'COMPLETA'],
    ['etapa desfeita', r({ etapas: [{ posicao: 1, repeticoes: 5, desfeita: true }] }), 'NADA'],
  ] as const)('%s', (_nome, rascunho, situacao) => expect(situacaoDaPreenchida(rascunho)).toBe(situacao));
});

describe('o registro que ela vira', () => {
  it('na data do treino e com o que foi digitado; só o peso fica sem repetições, nunca inventadas', () => {
    expect(registroDaPreenchida(chaveDe('a'), r({ carga: 40, repeticoes: 8 }), emKg)).toMatchObject({ planoVersaoId: 'v1', sessaoUid: 's', serieUid: 'a', data: '2026-12-26', carga: 40, repeticoes: 8, concluida: true, trabalho: true });
    expect(registroDaPreenchida(chaveDe('a'), r({ carga: 40 }), emKg)).toMatchObject({ carga: 40, repeticoes: null, concluida: true });
  });
  it('sem contexto, sem número ou fora do limite não vira registro', () => {
    expect(registroDaPreenchida(chaveDe('a'), { carga: 40, repeticoes: 8, em: EM }, emKg)).toBeNull();
    expect(registroDaPreenchida(chaveDe('a'), r({}), emKg)).toBeNull();
    expect(registroDaPreenchida(chaveDe('a'), r({ carga: 3000, repeticoes: 8 }), emKg)).toBeNull();
  });
  it('em placas grava as placas digitadas com a conta em kg', () => {
    expect(registroDaPreenchida(chaveDe('a'), r({ placas: 6, carga: 30, repeticoes: 8 }), () => ({ emPlacas: true, pesoDaPlacaKg: 5 }))).toMatchObject({ carga: 30, placas: 6, pesoDaPlacaKg: 5 });
  });
});

describe('treino de outro dia sem salvar', () => {
  const segunda = new Date('2026-12-28T15:00:00.000Z');
  it('junta por treino, vale para a versão antiga do plano e deixa de fora o de hoje e o já feito', () => {
    const mapa = {
      [chaveDe('a')]: r({ carga: 40, repeticoes: 8 }), [chaveDe('b')]: r({ carga: 40 }),
      [chaveDe('c', '2026-12-24', 'v0')]: r({ repeticoes: 5, em: '2026-12-24T15:00:00.000Z' }),
      [chaveDe('d', '2026-12-28')]: r({ carga: 10, em: segunda.toISOString() }),
    };
    const t = treinosSemSalvar(mapa, (ref) => ref.serieUid === 'b', '2026-12-28', segunda);
    expect(t.map((x) => [x.data, x.planoVersaoId, x.series.length])).toEqual([['2026-12-24', 'v0', 1], ['2026-12-26', 'v1', 1]]);
  });
  it('passou da meia-noite treinando: ainda é o treino de agora por 3 horas', () => {
    const mapa = { [chaveDe('a')]: r({ carga: 40, repeticoes: 8 }) };
    const em = (ms: number) => treinosSemSalvar(mapa, nenhuma, '2026-12-27', new Date(Date.parse(EM) + ms));
    expect(em(DIGITADO_AGORA_MS - 1)).toEqual([]);
    expect(em(DIGITADO_AGORA_MS)).toHaveLength(1);
  });
  it('só texto inválido, sem número, não vira pergunta', () => expect(digitadas({ [chaveDe('a')]: r({ invalido: true }) }, nenhuma)).toEqual([]));
});

it('a situação de cada série', () => {
  const de = (registro: { concluida: boolean; situacao: string } | null, rascunho: RascunhoDaSerie | null, online = true, repsSugeridas = false) => textoDaSituacao({ registro, rascunho, pronta: false, repsSugeridas, online });
  expect(de({ concluida: true, situacao: 'ENVIADO' }, null)).toBe('Salva');
  expect(de({ concluida: true, situacao: 'LOCAL' }, null, false)).toBe('Salva, aguardando internet');
  expect(de(null, r({ carga: 40 }))).toBe('Faltam as repetições. Se não quiser anotar, toque no ✓');
  // Com sugestão na tela o ✓ grava a repetição sugerida; a do "Repetir" também só espera o toque.
  expect(de(null, r({ carga: 40 }), true, true)).toBe('Falta tocar no ✓');
  expect(de(null, r({ carga: 40, repeticoes: 8, repetido: true }))).toBe('Falta tocar no ✓');
  expect(de(null, null)).toBeNull();
});

it('o aviso do que foi salvo', () => {
  const s = (concluida: boolean) => ({ chave: chaveDe('a'), rascunho: r({ carga: 40, repeticoes: 8 }), registro: { concluida } });
  expect(textoDasSalvas([s(true)])).toBe('Série 1 salva');
  expect(textoDasSalvas([s(true), s(true)])).toBe('2 séries salvas');
  expect(textoDasSalvas([s(false)])).toBe('Etapas da série 1 salvas');
});
