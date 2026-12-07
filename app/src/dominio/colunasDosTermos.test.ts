import { colunasDosTermos, LIMITE_DA_LATERAL, LIMITE_DO_INDICE } from './colunasDosTermos';

// Larguras úteis reais da coluna do item em Configurações (janela − menu 240 − lista 301 − folgas da `Tela`).
test('aluno (720 − folga), celular e 1280: só o texto', () => {
  for (const largura of [0, 358, 688, 700]) expect(colunasDosTermos(largura)).toEqual({ arranjo: 'texto' });
});

test('limiares: índice a partir de 924, coluna lateral a partir de 1268', () => {
  expect(LIMITE_DO_INDICE).toBe(924);
  expect(LIMITE_DA_LATERAL).toBe(1268);
  expect(colunasDosTermos(LIMITE_DO_INDICE - 1)).toEqual({ arranjo: 'texto' });
  expect(colunasDosTermos(LIMITE_DO_INDICE)).toEqual({ arranjo: 'indice' });
  expect(colunasDosTermos(LIMITE_DA_LATERAL - 1)).toEqual({ arranjo: 'indice' });
  expect(colunasDosTermos(LIMITE_DA_LATERAL)).toEqual({ arranjo: 'tres', texto: 600, lateral: 360, conjunto: 1268 });
});

test('1920 (~1330): três colunas, a lateral no mínimo de 360 e nada sobra', () => {
  expect(colunasDosTermos(1330)).toEqual({ arranjo: 'tres', texto: 662, lateral: 360, conjunto: 1330 });
});

test('1920 com o menu aberto (~1633), 2560 e 3440: texto 2,2 e lateral 1 do que resta, o bloco é a largura toda', () => {
  for (const largura of [1633, 2273, 3089]) {
    const c = colunasDosTermos(largura);
    expect(c).toMatchObject({ arranjo: 'tres', conjunto: largura });
    if (c.arranjo === 'tres') {
      expect(c.texto + c.lateral + 260 + 48).toBe(largura);
      expect(Math.abs(c.texto / c.lateral - 2.2)).toBeLessThan(0.05);
    }
  }
});
