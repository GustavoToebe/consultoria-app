import AsyncStorage from '@react-native-async-storage/async-storage';

import { useNomesDaTrocaLivre } from './nomesDaTrocaLivre';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ usuario: { id: 'u1' } }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

/** Os nomes da troca livre: lidos do aparelho ao montar, e guardar não apaga os que já estavam gravados. */
it('carrega o gravado, guarda o novo na hora e grava sem perder os antigos', async () => {
  await AsyncStorage.setItem('treinos:nomes-da-troca-livre:u1', JSON.stringify({ antigo: 'Remada fictícia' }));
  let atual!: ReturnType<typeof useNomesDaTrocaLivre>;
  function Sonda() {
    atual = useNomesDaTrocaLivre();
    return null;
  }
  let arvore!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => { arvore = Renderer.create(<Sonda />); });
  expect(atual.nomes).toEqual({ antigo: 'Remada fictícia' });
  await Renderer.act(async () => atual.guardar({ exercicioId: 'novo', nome: 'Hack fictício' }));
  expect(atual.nomes).toEqual({ novo: 'Hack fictício', antigo: 'Remada fictícia' });
  expect(JSON.parse((await AsyncStorage.getItem('treinos:nomes-da-troca-livre:u1'))!)).toEqual({ novo: 'Hack fictício', antigo: 'Remada fictícia' });
  Renderer.act(() => arvore.unmount());
});
