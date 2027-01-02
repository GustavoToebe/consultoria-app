import type { Tarefa } from '../../api/tipos';
import { limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { AvisosDeTarefas } from './AvisosDeTarefas';

const mockListar = jest.fn<Promise<Tarefa[]>, []>();
jest.mock('../../api/rotas', () => ({ listarTarefas: () => mockListar() }));
let mockDesktop = true;
jest.mock('../../plataforma/ambiente', () => ({ ehDesktop: () => mockDesktop }));
const mockInvocar = jest.fn<Promise<unknown>, [string, Record<string, unknown>]>(() => Promise.resolve());
jest.mock('../../plataforma/ponteDesktop', () => ({
  invocarComandoDesktop: (comando: string, args: Record<string, unknown>) => mockInvocar(comando, args),
}));

let mockPrincipal = true;
jest.mock('../../desktop/estadoDaAtualizacao', () => ({ ehJanelaPrincipal: () => mockPrincipal }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

// 17:58 de Brasília.
const ABERTURA = Date.parse('2027-01-01T20:58:00Z');
const tarefa: Tarefa = {
  id: 't1', titulo: 'Tarefa fictícia', observacao: null, data: '2027-01-01', hora: '18:00', repeticao: 'NUNCA',
  diasDaSemana: [], pessoa: null, concluidaEm: null, versao: 0,
};

let montado: import('react-test-renderer').ReactTestRenderer | null = null;
const montar = () => Renderer.act(async () => { montado = Renderer.create(<AvisosDeTarefas />); });
const passar = (ms: number) => Renderer.act(async () => { await jest.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers({ now: ABERTURA });
  jest.clearAllMocks();
  limparCacheDaSessao();
  mockDesktop = true;
  mockPrincipal = true;
  mockListar.mockResolvedValue([tarefa]);
});
afterEach(async () => {
  await Renderer.act(async () => { montado?.unmount(); montado = null; });
  jest.useRealTimers();
});

it('avisa uma vez quando a hora chega, sem repetir nos tiques seguintes', async () => {
  await montar();
  await passar(60_000);
  expect(mockInvocar).not.toHaveBeenCalled();

  await passar(3 * 60_000);
  expect(mockInvocar.mock.calls).toEqual([
    ['sistema_notificar', { chave: 'tarefa:t1:2027-01-01T18:00', titulo: 'Tarefa', corpo: 'Tarefa fictícia' }],
  ]);
});

it('sem internet avisa pelo último carregado', async () => {
  await montar();
  mockListar.mockRejectedValue(new Error('sem rede'));
  await passar(8 * 60_000);
  expect(mockInvocar).toHaveBeenCalledTimes(1);
});

it('concluída em outra janela não avisa, mesmo com a lista guardada ainda valendo', async () => {
  await montar();
  mockListar.mockResolvedValue([{ ...tarefa, concluidaEm: '2027-01-01T20:59:00Z' }]);
  await passar(3 * 60_000);
  expect(mockListar).toHaveBeenCalledTimes(2);
  expect(mockInvocar).not.toHaveBeenCalled();
});

it('só a janela principal avisa, inclusive quando o Rust responde depois da montagem', async () => {
  mockPrincipal = false;
  await montar();
  await passar(60_000);
  expect(mockListar).not.toHaveBeenCalled();

  mockPrincipal = true;
  await passar(2 * 60_000);
  expect(mockInvocar).toHaveBeenCalledTimes(1);
});

it('fora do app de computador não busca nem avisa', async () => {
  mockDesktop = false;
  await montar();
  await passar(3 * 60_000);
  expect(mockListar).not.toHaveBeenCalled();
  expect(mockInvocar).not.toHaveBeenCalled();
});
