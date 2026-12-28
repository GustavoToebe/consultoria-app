import { useLayoutEffect, type ReactElement } from 'react';
import { Dimensions } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useRelogioDaCena } from './relogio';
import { useAVista } from './useAVista';

const mockAtivar = jest.fn();
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useSharedValue: <T,>(inicial: T) => {
    const { useState } = jest.requireActual<typeof import('react')>('react');
    const [valor] = useState(() => { let v = inicial; return { get: () => v, set: (n: T) => { v = n; } }; });
    return valor;
  },
  useFrameCallback: () => ({ setActive: mockAtivar }),
}));

let raiz: ReactTestRenderer | undefined;
const desenhar = (no: ReactElement) => act(() => { if (raiz) raiz.update(no); else raiz = create(no); });
afterEach(() => { act(() => raiz?.unmount()); raiz = undefined; jest.useRealTimers(); });

describe('relógio da comemoração', () => {
  it('"Reduzir animações" ligado no meio da cena leva tudo ao fim e avisa uma vez só', () => {
    const [aoMarcar, aoAcabar] = [jest.fn(), jest.fn()];
    let relogio!: ReturnType<typeof useRelogioDaCena>;
    function Cena({ parado }: { parado: boolean }) {
      relogio = useRelogioDaCena({ fim: 3.2, marca: 1.1, parado, aoMarcar, aoAcabar });
      return null;
    }
    desenhar(<Cena parado={false} />);
    expect([relogio.cena.get(), aoMarcar.mock.calls.length]).toEqual([0, 0]);

    desenhar(<Cena parado />);
    expect([relogio.cena.get(), relogio.vida.get()]).toEqual([3.2, 3.2]);
    expect(mockAtivar).toHaveBeenLastCalledWith(false);
    desenhar(<Cena parado={false} />);
    desenhar(<Cena parado />);
    expect(aoMarcar).toHaveBeenCalledTimes(1);
    expect(aoAcabar).toHaveBeenCalledTimes(1);
  });
});

describe('bloco à vista', () => {
  it('só avisa quando está inteiro na janela, e para de medir quando não precisa mais', () => {
    jest.useFakeTimers();
    const altura = Dimensions.get('window').height;
    let y = altura + 200;
    const medir = jest.fn((aoMedir: (x: number, y: number, l: number, a: number) => void) => aoMedir(0, y, 300, 80));
    const aoVer = jest.fn();
    function Bloco({ ativo }: { ativo: boolean }) {
      const no = useAVista(ativo, aoVer);
      // A `View` do jest não mede: no lugar dela, um nó que responde a posição do teste.
      useLayoutEffect(() => { Object.assign(no, { current: { measureInWindow: medir } }); }, [no]);
      return null;
    }
    desenhar(<Bloco ativo />);
    act(() => { jest.advanceTimersByTime(900); });
    y = altura - 100; // aparece só um pedaço, atrás da barra de baixo
    act(() => { jest.advanceTimersByTime(300); });
    expect(aoVer).not.toHaveBeenCalled();
    y = altura - 300;
    act(() => { jest.advanceTimersByTime(300); });
    expect(aoVer).toHaveBeenCalledTimes(1);
    desenhar(<Bloco ativo={false} />);
    medir.mockClear();
    act(() => { jest.advanceTimersByTime(900); });
    expect(medir).not.toHaveBeenCalled();
  });
});
