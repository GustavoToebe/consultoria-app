import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';
import { AppState } from 'react-native';

import { useAtualizacaoOtaDoAluno, type AtualizacaoOtaDoAluno } from './useAtualizacaoOtaDoAluno';

const mockUpdates = {
  isEnabled: true,
  pendente: false,
  checkForUpdateAsync: jest.fn(async () => ({ isAvailable: true })),
  fetchUpdateAsync: jest.fn(async () => ({ isNew: true })),
  reloadAsync: jest.fn(async () => undefined),
};
jest.mock('expo-updates', () => ({
  get isEnabled() { return mockUpdates.isEnabled; },
  useUpdates: () => ({ isUpdatePending: mockUpdates.pendente }),
  checkForUpdateAsync: () => mockUpdates.checkForUpdateAsync(),
  fetchUpdateAsync: () => mockUpdates.fetchUpdateAsync(),
  reloadAsync: () => mockUpdates.reloadAsync(),
}));

const mockOrdem: string[] = [];
const mockAluno = {
  descanso: null as null | { terminaEm: number },
  repositorio: { fechar: jest.fn(async () => { mockOrdem.push('fechar'); }) },
};
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => mockAluno }));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
});

let atual!: AtualizacaoOtaDoAluno;
function Sonda({ emTreino }: { emTreino: boolean }) {
  const valor = useAtualizacaoOtaDoAluno(emTreino);
  useEffect(() => { atual = valor; });
  return null;
}

beforeEach(() => {
  mockUpdates.isEnabled = true;
  mockUpdates.pendente = false;
  mockAluno.descanso = null;
  mockOrdem.length = 0;
  jest.clearAllMocks();
  mockUpdates.reloadAsync.mockImplementation(async () => { mockOrdem.push('reload'); });
});

describe('useAtualizacaoOtaDoAluno', () => {
  it('mostra só com a atualização baixada, fora de treino e sem descanso', () => {
    act(() => { create(<Sonda emTreino={false} />); });
    expect(atual.mostrar).toBe(false);

    mockUpdates.pendente = true;
    act(() => { create(<Sonda emTreino={false} />); });
    expect(atual.mostrar).toBe(true);

    act(() => { create(<Sonda emTreino />); });
    expect(atual.mostrar).toBe(false);

    mockAluno.descanso = { terminaEm: Date.now() + 60_000 };
    act(() => { create(<Sonda emTreino={false} />); });
    expect(atual.mostrar).toBe(false);
  });

  it('build sem updates nunca mostra', () => {
    mockUpdates.isEnabled = false;
    mockUpdates.pendente = true;
    act(() => { create(<Sonda emTreino={false} />); });
    expect(atual.mostrar).toBe(false);
  });

  it('fecha o banco (fila gravada) antes de reiniciar', async () => {
    mockUpdates.pendente = true;
    act(() => { create(<Sonda emTreino={false} />); });
    await act(async () => { await atual.reiniciar(); });
    expect(mockOrdem).toEqual(['fechar', 'reload']);
  });

  it('reinício que falha volta ao normal, sem perder nada', async () => {
    mockUpdates.pendente = true;
    mockUpdates.reloadAsync.mockRejectedValueOnce(new Error('sem runtime'));
    act(() => { create(<Sonda emTreino={false} />); });
    await act(async () => { await atual.reiniciar(); });
    expect(mockAluno.repositorio.fechar).toHaveBeenCalledTimes(1);
    expect(atual.reiniciando).toBe(false);
  });

  it('confere e baixa quando o app volta para a frente', async () => {
    const espiao = jest.spyOn(AppState, 'addEventListener');
    act(() => { create(<Sonda emTreino={false} />); });
    const aoMudar = espiao.mock.calls.at(-1)![1] as (estado: string) => void;
    await act(async () => { aoMudar('active'); await Promise.resolve(); await Promise.resolve(); });
    expect(mockUpdates.checkForUpdateAsync).toHaveBeenCalledTimes(1);
    expect(mockUpdates.fetchUpdateAsync).toHaveBeenCalledTimes(1);
  });
});
