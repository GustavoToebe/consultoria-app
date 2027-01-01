import { useRef } from 'react';
import { Platform, type View } from 'react-native';
import { act, create } from 'react-test-renderer';

import { useColunasEquilibradas } from './useColunasEquilibradas';

/** Uma coluna só (`arranjo` nulo): no celular, no Android e na web estreita. Quem rola até um bloco espera o "assentado". */
async function ultimoAviso(medido: boolean) {
  const aoAssentar = jest.fn();
  function Peca() {
    const raiz = useRef<View>(null);
    useColunasEquilibradas(raiz, null, { alunoId: 'a', largura: 390, vao: 12, parado: false, medido, aoAssentar });
    return null;
  }
  await act(async () => { create(<Peca />); });
  return aoAssentar.mock.lastCall?.[0];
}

for (const sistema of ['android', 'web'] as const) {
  describe(`uma coluna só (${sistema})`, () => {
    beforeEach(() => { jest.replaceProperty(Platform, 'OS', sistema); });
    afterEach(() => { jest.restoreAllMocks(); });

    it('com a aba medida, já está assentado', async () => expect(await ultimoAviso(true)).toBe(true));
    it('antes de medir, ainda não', async () => expect(await ultimoAviso(false)).toBe(false));
  });
}
