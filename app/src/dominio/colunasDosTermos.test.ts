import { colunasDosTermos, CONJUNTO_MAXIMO, LARGURA_DO_INDICE_DOS_TERMOS, NOTAS_MINIMA, TEXTO_MAXIMO, VAO_DOS_TERMOS } from './colunasDosTermos';

const COM_TUDO = { indice: true, notas: true };
const SEM_NOTAS = { indice: true, notas: false };

// Larguras úteis reais: o item de Configurações (janela − menu − lista − folgas da `Tela`) e o celular.
test('celular, Configurações em 1280 e 1366: só o texto, até 720', () => {
  expect(colunasDosTermos(0, COM_TUDO)).toEqual({ arranjo: 'texto', texto: 0, conjunto: 0 });
  expect(colunasDosTermos(358, COM_TUDO)).toEqual({ arranjo: 'texto', texto: 358, conjunto: 358 });
  expect(colunasDosTermos(700, COM_TUDO)).toEqual({ arranjo: 'texto', texto: 700, conjunto: 700 });
  expect(colunasDosTermos(776, SEM_NOTAS)).toEqual({ arranjo: 'texto', texto: 720, conjunto: 720 });
});

test('índice ao lado a partir de 932 (texto de 640); as notas, se houver, ficam no topo até caberem à direita', () => {
  expect(colunasDosTermos(931, COM_TUDO).arranjo).toBe('texto');
  expect(colunasDosTermos(932, COM_TUDO)).toEqual({ arranjo: 'indice', texto: 640, conjunto: 932 });
  expect(colunasDosTermos(1008, SEM_NOTAS)).toEqual({ arranjo: 'indice', texto: 716, conjunto: 1008 });
  // Sem notas o conjunto para em índice + vão + 720 (1012) e fica centralizado.
  expect(colunasDosTermos(3000, SEM_NOTAS)).toEqual({ arranjo: 'indice', texto: 720, conjunto: 1012 });
  expect(colunasDosTermos(1303, COM_TUDO).arranjo).toBe('indice');
});

test('notas à direita a partir de 1304 (texto de 680 e notas de 300); o texto cresce primeiro, o conjunto para em 1400', () => {
  expect(colunasDosTermos(1304, COM_TUDO)).toEqual({ arranjo: 'notas', texto: 680, notas: 300, conjunto: 1304 });
  // 1920 em Configurações (~1330).
  expect(colunasDosTermos(1330, COM_TUDO)).toEqual({ arranjo: 'notas', texto: 706, notas: 300, conjunto: 1330 });
  expect(colunasDosTermos(1344, COM_TUDO)).toEqual({ arranjo: 'notas', texto: 720, notas: 300, conjunto: 1344 });
  expect(colunasDosTermos(1400, COM_TUDO)).toEqual({ arranjo: 'notas', texto: 720, notas: 356, conjunto: 1400 });
  // 2560 e 3440: o conjunto no teto, centralizado.
  expect(colunasDosTermos(2004, COM_TUDO)).toEqual({ arranjo: 'notas', texto: 720, notas: 356, conjunto: CONJUNTO_MAXIMO });
  expect(colunasDosTermos(3352, COM_TUDO)).toEqual({ arranjo: 'notas', texto: 720, notas: 356, conjunto: CONJUNTO_MAXIMO });
});

test('documento sem seções: nunca reserva o lugar do índice nem põe as notas ao lado', () => {
  expect(colunasDosTermos(2004, { indice: false, notas: true })).toEqual({ arranjo: 'texto', texto: 720, conjunto: 720 });
});

test('em qualquer largura: uma coluna de texto só, até 720, e o conjunto cabe na área e para em 1400', () => {
  for (let largura = 0; largura <= 4000; largura += 7) {
    for (const casos of [COM_TUDO, SEM_NOTAS]) {
      const c = colunasDosTermos(largura, casos);
      expect(c.texto).toBeLessThanOrEqual(TEXTO_MAXIMO);
      expect(c.conjunto).toBeLessThanOrEqual(Math.min(largura, CONJUNTO_MAXIMO));
      if (c.arranjo === 'notas') {
        expect(c.notas).toBeGreaterThanOrEqual(NOTAS_MINIMA);
        expect(c.conjunto).toBe(LARGURA_DO_INDICE_DOS_TERMOS + 2 * VAO_DOS_TERMOS + c.texto + c.notas);
      }
    }
  }
});
