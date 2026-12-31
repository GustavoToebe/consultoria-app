/* eslint-disable @typescript-eslint/no-require-imports */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ESTILOS_DO_CARTAO, guardarEstiloDoCartao, JANELA_DA_FOTO, lerEstiloDoCartao } from './estilosDoCartao';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

describe('estilo lembrado', () => {
  it('sem nada guardado abre no Padrão; depois, no último usado, por pessoa', async () => {
    expect(await lerEstiloDoCartao('u1')).toBe('padrao');
    await guardarEstiloDoCartao('u1', 'neo-tribal');
    expect(await lerEstiloDoCartao('u1')).toBe('neo-tribal');
    expect(await lerEstiloDoCartao('u2')).toBe('padrao');
  });
  it('estilo que não existe mais (ou lixo) volta ao Padrão; falha do aparelho não derruba a tela', async () => {
    await AsyncStorage.setItem('treinos:u1:estilo-do-cartao', 'vaporwave');
    expect(await lerEstiloDoCartao('u1')).toBe('padrao');
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('cheio'));
    expect(await lerEstiloDoCartao('u1')).toBe('padrao');
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('cheio'));
    await expect(guardarEstiloDoCartao('u1', 'acido')).resolves.toBeUndefined();
  });
});

it('sete estilos, o Padrão primeiro; a janela da foto de cada um cabe no cartão', () => {
  expect(ESTILOS_DO_CARTAO.map((e) => e.id)).toEqual(['padrao', 'neon-retro', 'fofo-sombrio', 'acido', 'cibersigilismo', 'neo-tribal', 'death-metal']);
  for (const [altura, proporcao] of [[640, '9:16'], [450, '4:5']] as const) {
    for (const j of Object.values(JANELA_DA_FOTO).map((o) => o[proporcao])) {
      expect(j.x + j.largura).toBeLessThanOrEqual(360);
      expect(j.y + j.altura).toBeLessThanOrEqual(altura);
    }
  }
});
