import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ESQUEMA, MODELOS_PDF, normalizar } from './configuracaoPdf';

/**
 * A mesma fixture de `OpcoesPdfTest` (Java): opção, seção ou limite mudado num lado só quebra o outro. A API recusa o pedido
 * inteiro e diz os campos; o app, que só lê o que está gravado, aproveita o que é válido (`limpo`).
 */
interface Caso { nome: string; entrada: unknown; campos: string[]; limpo: unknown }
const fixture: { modelos: string[]; esquema: unknown; casos: Caso[] } = JSON.parse(
  readFileSync(resolve(__dirname, '../../../api/src/test/resources/paridade-opcoes-pdf/casos.json'), 'utf8'),
);

test('os modelos e o esquema são os que a API valida', () => {
  expect(MODELOS_PDF.map((m) => m.id)).toEqual(fixture.modelos);
  expect(ESQUEMA).toEqual(fixture.esquema);
});

test.each(fixture.casos)('$nome', ({ entrada, campos, limpo }) => {
  expect(normalizar(entrada)).toEqual(limpo);
  if (campos.length === 0) expect(normalizar(limpo)).toEqual(limpo);
});
