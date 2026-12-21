import AsyncStorage from '@react-native-async-storage/async-storage';

import { lerIndice, sortearSemRepetirGuardado } from './armazenamento';
import { CHAVE_ULTIMA_ABERTURA } from './medidas';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe('sortearSemRepetirGuardado', () => {
  it('nunca repete a variação guardada e guarda a nova', async () => {
    for (let anterior = 0; anterior < 5; anterior++) {
      for (const sorte of [0, 0.2, 0.5, 0.99]) {
        await AsyncStorage.setItem(CHAVE_ULTIMA_ABERTURA, String(anterior));
        const nova = await sortearSemRepetirGuardado(CHAVE_ULTIMA_ABERTURA, 5, () => sorte);
        expect(nova).not.toBe(anterior);
        await Promise.resolve();
        expect(await AsyncStorage.getItem(CHAVE_ULTIMA_ABERTURA)).toBe(String(nova));
      }
    }
  });

  it('sem anterior, qualquer uma vale (inclusive a 0)', async () => {
    expect(await sortearSemRepetirGuardado(CHAVE_ULTIMA_ABERTURA, 5, () => 0)).toBe(0);
  });

  it('valor inválido guardado conta como sem anterior', async () => {
    await AsyncStorage.setItem(CHAVE_ULTIMA_ABERTURA, 'abc');
    expect(await lerIndice(CHAVE_ULTIMA_ABERTURA, 5)).toBeNull();
    await AsyncStorage.setItem(CHAVE_ULTIMA_ABERTURA, '7');
    expect(await lerIndice(CHAVE_ULTIMA_ABERTURA, 5)).toBeNull();
  });

  it('falha de leitura e de gravação não lança', async () => {
    getItem.mockRejectedValueOnce(new Error('disco'));
    setItem.mockRejectedValueOnce(new Error('disco'));
    await expect(sortearSemRepetirGuardado(CHAVE_ULTIMA_ABERTURA, 5, () => 0.5)).resolves.toBe(2);
  });

  it('leitura travada segue sem anterior depois do limite', async () => {
    jest.useFakeTimers();
    try {
      getItem.mockReturnValueOnce(new Promise(() => undefined));
      const lido = lerIndice(CHAVE_ULTIMA_ABERTURA, 5);
      jest.advanceTimersByTime(500);
      await expect(lido).resolves.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
