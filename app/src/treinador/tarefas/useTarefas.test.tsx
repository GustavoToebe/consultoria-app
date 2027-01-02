import { useEffect } from 'react';

import type { Tarefa, TarefaNova } from '../../api/tipos';
import { lerDaSessao, limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { CHAVE_DAS_TAREFAS, useTarefas } from './useTarefas';

const mockListar = jest.fn<Promise<Tarefa[]>, []>();
const mockCriar = jest.fn<Promise<Tarefa>, [TarefaNova]>();
jest.mock('../../api/rotas', () => ({ listarTarefas: () => mockListar(), criarTarefa: (d: TarefaNova) => mockCriar(d) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const tarefa = (id: string): Tarefa => ({
  id, titulo: id, observacao: null, data: null, hora: null, repeticao: 'NUNCA', diasDaSemana: [], pessoa: null, concluidaEm: null, versao: 0,
});

let usado!: ReturnType<typeof useTarefas>;
function Tela({ aoUsar }: { aoUsar: (r: ReturnType<typeof useTarefas>) => void }) {
  const resultado = useTarefas();
  useEffect(() => aoUsar(resultado));
  return null;
}

let montado: import('react-test-renderer').ReactTestRenderer | null = null;
// O cache da sessão avisa quem lê numa tarefa à parte.
const agir = (acao: () => unknown) => Renderer.act(async () => { await acao(); await new Promise((ok) => setTimeout(ok, 5)); });
const ids = () => usado.dados?.map((t) => t.id);
const criar = (id: string) => {
  mockCriar.mockResolvedValueOnce(tarefa(id));
  return agir(() => usado.criar({ pedidoId: id, titulo: id }));
};

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  limparCacheDaSessao();
  mockListar.mockResolvedValueOnce([]);
  await agir(() => { montado = Renderer.create(<Tela aoUsar={(r) => { usado = r; }} />); });
});
afterEach(() => agir(() => { montado?.unmount(); }));

it('uma leitura que a escrita seguinte ultrapassou não devolve a lista velha', async () => {
  let responder!: (lista: Tarefa[]) => void;
  mockListar.mockReturnValueOnce(new Promise((ok) => { responder = ok; }));
  mockListar.mockResolvedValue([tarefa('a'), tarefa('b')]);

  await criar('a');
  await criar('b');
  await agir(() => responder([tarefa('a')]));

  expect(ids()).toEqual(['a', 'b']);
});

it('se a rede cai logo depois de salvar, a tarefa salva fica na lista', async () => {
  mockListar.mockRejectedValue(new Error('sem rede'));
  await criar('a');

  expect(ids()).toEqual(['a']);
  expect(lerDaSessao(CHAVE_DAS_TAREFAS)).toEqual([tarefa('a')]);
});
