import { colunasDosTermos, CONJUNTO_MAXIMO, LIMITE_DA_LATERAL, LIMITE_DO_INDICE } from './colunasDosTermos';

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

test('1920 (~1330): três colunas, o texto cresce antes da coluna', () => {
  expect(colunasDosTermos(1330)).toEqual({ arranjo: 'tres', texto: 662, lateral: 360, conjunto: 1330 });
});

test('o texto para em 760, depois a coluna cresce até 420', () => {
  expect(colunasDosTermos(1308 + 120)).toEqual({ arranjo: 'tres', texto: 760, lateral: 360, conjunto: 1428 });
  expect(colunasDosTermos(1458)).toEqual({ arranjo: 'tres', texto: 760, lateral: 390, conjunto: 1458 });
});

test('2560, 1800 (Limitada) e 3440 (Automática): o bloco para no máximo e a sobra vira margem', () => {
  expect(CONJUNTO_MAXIMO).toBe(1488);
  for (const largura of [1488, 1800, 1970, 2804]) {
    expect(colunasDosTermos(largura)).toEqual({ arranjo: 'tres', texto: 760, lateral: 420, conjunto: 1488 });
  }
});
