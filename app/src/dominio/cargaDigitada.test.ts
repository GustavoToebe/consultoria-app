import { cargaDigitada, cargaParaRepetir, leituraDaCarga, semAdicional, textoDaComposicao } from './cargaDigitada';
import type { CargaExtra } from './unidadeDeCarga';

const kg = (valor: number | null) => ({ valor, unidade: 'kg' as const });
const extra: CargaExtra = { base: kg(100) as never, adicional: kg(1.25) as never };
const emPlacas: CargaExtra = { base: kg(30) as never, adicional: kg(2.5) as never, anilhas: [{ kg: 1.25, quantidade: 2 }] };

describe('carga digitada (base + adicional)', () => {
  it('sem composição a carga é a base; só ela grava a carga simples', () => {
    const c = cargaDigitada(80, null, 'kg');
    expect(c).toEqual({ placas: null, base: kg(80), adicional: kg(null), anilhas: null });
    expect(leituraDaCarga(c)).toMatchObject({ erro: null, faltaABase: false, mudanca: { carga: 80, cargaExtra: null, placas: null } });
    expect(leituraDaCarga(cargaDigitada(null, null, 'kg'))).toMatchObject({ erro: null, faltaABase: false, mudanca: null });
  });

  it('com o adicional grava a soma; sem a base não grava nada e diz o que falta', () => {
    expect(leituraDaCarga({ ...cargaDigitada(100, null, 'kg'), adicional: kg(1.25) }).mudanca).toEqual({ carga: 101.25, cargaExtra: extra, placas: null });
    expect(leituraDaCarga({ ...cargaDigitada(null, null, 'kg'), adicional: kg(1.25) })).toMatchObject({ erro: null, faltaABase: true, mudanca: null });
    expect(leituraDaCarga({ ...cargaDigitada(1999, null, 'kg'), adicional: kg(2) })).toMatchObject({ erro: 'A soma passa de 2000 kg.', mudanca: null });
  });

  it('em placas a base são elas; as anilhas somam o adicional', () => {
    const c = cargaDigitada(6, emPlacas, 'kg', 5);
    expect(leituraDaCarga(c, 5)).toMatchObject({ adicional: kg(2.5), mudanca: { carga: 32.5, placas: 6, cargaExtra: emPlacas } });
    expect(leituraDaCarga({ ...c, placas: null }, 5)).toMatchObject({ faltaABase: true, mudanca: null });
    expect(leituraDaCarga({ ...c, placas: 51 }, 5)).toMatchObject({ erro: 'Use de 1 a 50 placas.', mudanca: null });
  });

  it('tirar o adicional volta à base, em kg e em placas', () => {
    expect(leituraDaCarga(semAdicional(cargaDigitada(101.25, extra, 'kg'))).mudanca).toEqual({ carga: 100, cargaExtra: null, placas: null });
    expect(leituraDaCarga(semAdicional(cargaDigitada(6, emPlacas, 'kg', 5)), 5).mudanca).toEqual({ carga: 30, cargaExtra: null, placas: 6 });
  });

  it('repetir em placas só quando a base fecha num número inteiro delas', () => {
    expect(textoDaComposicao(extra)).toBe('100 kg + 1,25 kg');
    expect(textoDaComposicao(emPlacas, 5)).toBe('6 placas + 2,5 kg');
    expect(textoDaComposicao(emPlacas, 7)).toBeNull();
    expect(leituraDaCarga(cargaParaRepetir(emPlacas, 5), 5).mudanca).toEqual({ carga: 32.5, placas: 6, cargaExtra: emPlacas });
  });
});
