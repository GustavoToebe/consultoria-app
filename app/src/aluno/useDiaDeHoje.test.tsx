import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState } from 'react-native';

import { useHojeEmBrasilia, useHojeIso } from './useDiaDeHoje';

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('um timer e um ouvinte para o app todo, e só redesenha quando o dia muda', () => {
  jest.useFakeTimers({ now: new Date('2026-12-29T15:00:00Z') });
  const ouvintes: ((s: 'active') => void)[] = [];
  const remover = jest.fn();
  const ouvir = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, f: (s: 'active') => void) => {
    ouvintes.push(f);
    return { remove: remover };
  }) as typeof AppState.addEventListener);
  const desenhos: string[] = [];
  function Sonda() {
    desenhos.push(`${useHojeIso()}|${useHojeEmBrasilia()}`);
    return null;
  }
  let tela!: ReactTestRenderer;
  act(() => { tela = create(<><Sonda /><Sonda /><Sonda /></>); });
  expect(ouvir).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(1);
  expect(desenhos).toHaveLength(3);

  // Minutos e voltas no mesmo dia não redesenham.
  act(() => { jest.advanceTimersByTime(5 * 60_000); ouvintes[0]!('active'); });
  expect(desenhos).toHaveLength(3);

  // Dia seguinte, na volta ao app (sem esperar o timer).
  act(() => { jest.setSystemTime(new Date('2026-12-30T15:00:00Z')); ouvintes[0]!('active'); });
  expect(desenhos.slice(3)).toEqual(Array(3).fill('2026-12-30|2026-12-30'));

  act(() => tela.unmount());
  expect(remover).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});
