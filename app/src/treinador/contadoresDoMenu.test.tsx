import { AppState, Platform, type AppStateStatus } from 'react-native';

import { contadoresDoMenu } from '../api/contadoresDoMenu';
import { lerDaSessao, limparCacheDaSessao } from '../ui/cacheDaSessao';
import { atualizarContadoresDoMenu, useContadoresDoMenu } from './contadoresDoMenu';

/** Os contadores do menu: chave da conta, piso de 15 s na volta ao app e busca na hora depois de uma ação. Dados fictícios. */
jest.mock('../api/contadoresDoMenu', () => ({
  contadoresDoMenu: jest.fn(async () => ({ atualizacoesParaRevisar: 2, inscricoesNovas: 1 })),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

let aoMudar: ((estado: AppStateStatus) => void) | null = null;
let agora = 1_000_000;
const proximaTarefa = () => new Promise((r) => setTimeout(r, 0));

function Menu({ usuarioId }: { usuarioId: string }) {
  useContadoresDoMenu(true, usuarioId);
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  limparCacheDaSessao();
  aoMudar = null;
  agora = 1_000_000;
  Platform.OS = 'android';
  jest.spyOn(Date, 'now').mockImplementation(() => agora);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, ouvinte) => {
    aoMudar = ouvinte as (estado: AppStateStatus) => void;
    return { remove: jest.fn() } as never;
  });
});

afterEach(() => jest.restoreAllMocks());

async function montar(usuarioId: string) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    raiz = Renderer.create(<Menu usuarioId={usuarioId} />);
    await proximaTarefa();
  });
  return raiz;
}

async function emSeguida(fazer: () => void) {
  await Renderer.act(async () => {
    fazer();
    await proximaTarefa();
  });
}

it('guarda na chave da conta e, na volta ao app, só busca de novo depois do piso de 15 s', async () => {
  const raiz = await montar('u1');
  expect(contadoresDoMenu).toHaveBeenCalledTimes(1);
  expect(lerDaSessao('contadoresDoMenu:u1:todos:7')).toEqual({ atualizacoesParaRevisar: 2, inscricoesNovas: 1 });

  agora += 10_000;
  await emSeguida(() => aoMudar?.('active'));
  expect(contadoresDoMenu).toHaveBeenCalledTimes(1);

  agora += 6_000;
  await emSeguida(() => aoMudar?.('active'));
  expect(contadoresDoMenu).toHaveBeenCalledTimes(2);
  await Renderer.act(async () => raiz.unmount());
});

it('depois de uma ação busca na hora; sem menu montado não pergunta à API', async () => {
  const raiz = await montar('u1');
  await emSeguida(atualizarContadoresDoMenu);
  expect(contadoresDoMenu).toHaveBeenCalledTimes(2);

  await Renderer.act(async () => raiz.unmount());
  await emSeguida(atualizarContadoresDoMenu);
  expect(contadoresDoMenu).toHaveBeenCalledTimes(2);
});
