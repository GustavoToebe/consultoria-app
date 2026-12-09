import { colunasDosTermos, CONJUNTO_MAXIMO, larguraMinimaDoLado, LIMITE_DA_LATERAL, LIMITE_DO_INDICE, LIMITE_DO_LADO } from './colunasDosTermos';

// Larguras úteis reais da coluna do item em Configurações (janela − menu 240 − lista 301 − folgas da `Tela`).
test('aluno (720 − folga), celular e 1280: só o texto', () => {
  for (const largura of [0, 358, 688, 700]) expect(colunasDosTermos(largura)).toEqual({ arranjo: 'texto' });
});

test('limiares: índice a partir de 924, coluna lateral a partir de 1208', () => {
  expect(LIMITE_DO_INDICE).toBe(924);
  expect(LIMITE_DA_LATERAL).toBe(1208);
  expect(colunasDosTermos(LIMITE_DO_INDICE - 1)).toEqual({ arranjo: 'texto' });
  expect(colunasDosTermos(LIMITE_DO_INDICE)).toEqual({ arranjo: 'indice' });
  expect(colunasDosTermos(LIMITE_DA_LATERAL - 1)).toEqual({ arranjo: 'indice' });
  expect(colunasDosTermos(LIMITE_DA_LATERAL)).toEqual({ arranjo: 'tres', texto: 540, lateral: 360, conjunto: 1208 });
});

test('rota inteira com o menu recolhido: 1280 (1192 medidos) índice e texto; 1366 (1278) as três colunas', () => {
  expect(colunasDosTermos(1192)).toEqual({ arranjo: 'indice' });
  expect(colunasDosTermos(1278)).toEqual({ arranjo: 'tres', texto: 610, lateral: 360, conjunto: 1278 });
});

test('1920 em Configurações (~1330): três colunas, o texto cresce antes da coluna', () => {
  expect(colunasDosTermos(1330)).toEqual({ arranjo: 'tres', texto: 662, lateral: 360, conjunto: 1330 });
});

test('três colunas: o texto para em 760 e a coluna "Versão e aceite" fica com a sobra, até 600', () => {
  expect(colunasDosTermos(1308 + 120)).toEqual({ arranjo: 'tres', texto: 760, lateral: 360, conjunto: 1428 });
  expect(colunasDosTermos(1458)).toEqual({ arranjo: 'tres', texto: 760, lateral: 390, conjunto: 1458 });
  // 1920 na rota inteira (menu aberto): 1632 de área, nenhuma sobra.
  expect(colunasDosTermos(1632)).toEqual({ arranjo: 'tres', texto: 760, lateral: 564, conjunto: 1632 });
  // A coluna para em 600: daí em diante, os dois documentos lado a lado.
  expect(CONJUNTO_MAXIMO).toBe(1668);
  expect(colunasDosTermos(1664)).toEqual({ arranjo: 'tres', texto: 760, lateral: 596, conjunto: 1664 });
  expect(colunasDosTermos(1667)).toEqual({ arranjo: 'tres', texto: 760, lateral: 599, conjunto: 1667 });
});

test('lado a lado de onde as três colunas param: os dois documentos em colunas de leitura, sem abas nem coluna à direita', () => {
  expect(LIMITE_DO_LADO).toBe(CONJUNTO_MAXIMO);
  expect(colunasDosTermos(1668)).toEqual({ arranjo: 'lado', colunasDeTexto: 2, texto: 680, indice: 260, conjunto: 1668 });
  // 1920 na rota inteira com o menu recolhido (1832): as duas colunas no teto de 760 e o resto na coluna dos índices.
  expect(colunasDosTermos(1832)).toEqual({ arranjo: 'lado', colunasDeTexto: 2, texto: 760, indice: 264, conjunto: 1832 });
});

test('cabendo mais uma coluna de 540, o aviso ganha outra coluna (até três dele, quatro de texto)', () => {
  expect(larguraMinimaDoLado(2)).toBe(1388);
  expect(larguraMinimaDoLado(3)).toBe(1952);
  expect(larguraMinimaDoLado(4)).toBe(2516);
  // 2560 em Configurações (2004) e na rota inteira (2304 e 2472): três colunas.
  expect(colunasDosTermos(2004)).toEqual({ arranjo: 'lado', colunasDeTexto: 3, texto: 557, indice: 261, conjunto: 2004 });
  expect(colunasDosTermos(2304)).toEqual({ arranjo: 'lado', colunasDeTexto: 3, texto: 657, indice: 261, conjunto: 2304 });
  expect(colunasDosTermos(2472)).toEqual({ arranjo: 'lado', colunasDeTexto: 3, texto: 713, indice: 261, conjunto: 2472 });
  // 3440 em Configurações (2884) e na rota inteira (3184 e 3352): quatro.
  expect(colunasDosTermos(2884)).toEqual({ arranjo: 'lado', colunasDeTexto: 4, texto: 632, indice: 260, conjunto: 2884 });
  expect(colunasDosTermos(3184)).toEqual({ arranjo: 'lado', colunasDeTexto: 4, texto: 707, indice: 260, conjunto: 3184 });
  expect(colunasDosTermos(3352)).toEqual({ arranjo: 'lado', colunasDeTexto: 4, texto: 749, indice: 260, conjunto: 3352 });
  expect(colunasDosTermos(5000)).toEqual({ arranjo: 'lado', colunasDeTexto: 4, texto: 760, indice: 400, conjunto: 3536 });
});

test('a soma das colunas nunca passa da largura medida, e o texto fica entre 540 e 760', () => {
  for (let largura = LIMITE_DA_LATERAL; largura <= 4200; largura += 37) {
    const c = colunasDosTermos(largura);
    if (c.arranjo !== 'lado' && c.arranjo !== 'tres') throw new Error('arranjo inesperado');
    expect(c.conjunto).toBeLessThanOrEqual(largura);
    expect(c.texto).toBeGreaterThanOrEqual(540);
    expect(c.texto).toBeLessThanOrEqual(760);
    if (c.arranjo === 'tres') {
      expect(c.lateral).toBeGreaterThanOrEqual(360);
      expect(c.lateral).toBeLessThanOrEqual(600);
    }
  }
});

test('de 1208 até 3536 nenhuma largura deixa sobra à direita (até 1951 os índices crescem até caber a 3ª coluna)', () => {
  for (let largura = LIMITE_DA_LATERAL; largura <= 3536; largura += 1) {
    const c = colunasDosTermos(largura);
    if (c.arranjo !== 'lado' && c.arranjo !== 'tres') throw new Error('arranjo inesperado');
    expect(largura - c.conjunto).toBeLessThanOrEqual(3);
    if (c.arranjo === 'lado') expect(c.indice).toBeLessThanOrEqual(400);
  }
});
