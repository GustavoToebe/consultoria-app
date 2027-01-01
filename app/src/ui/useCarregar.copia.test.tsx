import { ErroApi } from '@plataforma/web';

import { useCarregar, type CopiaLocal } from './useCarregar';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

let tela!: ReturnType<typeof useCarregar<string>>;
const guardarTela = (valor: typeof tela) => {
  tela = valor;
};
function Sonda({ buscar, copia, aoRender }: { buscar: () => Promise<string>; copia: CopiaLocal; aoRender: typeof guardarTela }) {
  aoRender(useCarregar('chave', buscar, { copia: () => copia }));
  return null;
}

let montado: import('react-test-renderer').ReactTestRenderer | null = null;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  await Renderer.act(async () => montado?.unmount());
  montado = null;
});

const copiaCom = (guardado: { em: number; dados: unknown } | null) =>
  ({ ler: jest.fn(async () => guardado), guardar: jest.fn(), apagar: jest.fn() });

const montar = (buscar: () => Promise<string>, copia: CopiaLocal) =>
  Renderer.act(async () => {
    montado = Renderer.create(<Sonda buscar={buscar} copia={copia} aoRender={guardarTela} />);
  });

it('mostra o guardado, com a data dele, enquanto a resposta não chega; a nova substitui e é guardada', async () => {
  let responder!: (v: string) => void;
  const copia = copiaCom({ em: 1000, dados: 'de ontem' });
  await montar(() => new Promise<string>((ok) => { responder = ok; }), copia);
  expect(tela).toMatchObject({ dados: 'de ontem', em: 1000, carregando: true });

  await Renderer.act(async () => responder('de hoje'));
  expect(tela).toMatchObject({ dados: 'de hoje', carregando: false });
  expect(tela.em).toBeGreaterThan(1000);
  expect(copia.guardar).toHaveBeenCalledWith('chave', 'de hoje', tela.em);
});

it('sem conexão, o guardado fica na tela sem erro', async () => {
  const copia = copiaCom({ em: 1000, dados: 'de ontem' });
  await montar(() => Promise.reject(new ErroApi(0, 'SEM_CONEXAO', 'x')), copia);
  expect(tela).toMatchObject({ dados: 'de ontem', em: 1000, carregando: false });
  expect(tela.erro).toBeUndefined();
});

it('sem cópia, a falha de conexão continua sendo erro', async () => {
  await montar(() => Promise.reject(new ErroApi(0, 'SEM_CONEXAO', 'x')), copiaCom(null));
  expect(tela.erro).toBeDefined();
  expect(tela.dados).toBeUndefined();
});

it('recusa do servidor tira o guardado da tela e do computador', async () => {
  const copia = copiaCom({ em: 1000, dados: 'de ontem' });
  await montar(() => Promise.reject(new ErroApi(403, 'SEM_PERMISSAO', 'x')), copia);
  expect(tela.erro).toBeDefined();
  expect(tela.dados).toBeUndefined();
  expect(copia.apagar).toHaveBeenCalledWith('chave');
});

it('recusa que chega depois de a tela sair ainda apaga o guardado', async () => {
  let recusar!: (erro: unknown) => void;
  const copia = copiaCom({ em: 1000, dados: 'de ontem' });
  await montar(() => new Promise<string>((_, nao) => { recusar = nao; }), copia);
  await Renderer.act(async () => montado?.unmount());
  montado = null;

  await Renderer.act(async () => recusar(new ErroApi(403, 'SEM_PERMISSAO', 'x')));
  expect(copia.apagar).toHaveBeenCalledWith('chave');
});
