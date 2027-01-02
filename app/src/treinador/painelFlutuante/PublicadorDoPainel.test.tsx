import type { ResumoDoPainel } from '../../dominio/painelFlutuante';
import { limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { PublicadorDoPainel } from './PublicadorDoPainel';

const mockCompromissos = jest.fn();
jest.mock('../../api/rotas', () => ({ listarCompromissos: () => mockCompromissos(), listarTarefas: () => Promise.resolve([]) }));
const mockPublicar = jest.fn<Promise<void>, [unknown, ResumoDoPainel]>(() => Promise.resolve());
jest.mock('../../desktop/painelFlutuante', () => ({
  EVENTO_DO_ABRIR: 'abrir', EVENTO_DO_PAINEL: 'painel', EVENTO_DO_PEDIDO: 'pedido', rotuloDaJanela: () => 'main',
  lerPainel: () => Promise.resolve({ preferencias: { aberto: true }, resumo: null }), limparPainel: () => Promise.resolve(),
  publicarNoPainel: (conta: unknown, resumo: ResumoDoPainel) => mockPublicar(conta, resumo), responderAoPainel: () => Promise.resolve(),
}));
jest.mock('../../plataforma/ponteDesktop', () => ({ ouvirEventoDesktop: () => Promise.resolve(() => undefined) }));
let mockPermissoes: string[] = [];
let mockAcessoTotal = false;
jest.mock('../../sessao/SessaoProvider', () => ({
  useSessao: () => ({
    usuario: { id: 'u1' }, marca: { id: 'c1' }, suporte: false, offline: false, perfilEquipe: { acessoTotal: mockAcessoTotal },
    pode: (p: string) => mockPermissoes.includes(p),
  }),
}));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ preferencias: {} }) }));
jest.mock('../../ui/GuardaDeSaida', () => ({ useSaidaGuardada: () => ({ confirmar: (a: () => void) => a() }) }));
jest.mock('../../offline/copiaDoInicio', () => ({ copiaDoInicio: () => undefined }));
jest.mock('../contadoresDoMenu', () => ({ revalidarContadoresDoMenu: () => undefined }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const compromisso = {
  id: 'a1', data: '2027-01-02', hora: '23:00', fim: '2027-01-02T23:59:00-03:00', inicio: '2027-01-02T23:00:00-03:00', cancelado: false,
  tipo: 'CONSULTA', participantes: [{ id: 'p', nome: 'Ana Fictícia', situacao: 'AGENDADO' }],
};
const numeros = { paraRevisar: null, naoLidas: null, interessados: null };
const ultimo = () => mockPublicar.mock.calls.at(-1)![1];
const passar = () => Renderer.act(async () => { await jest.advanceTimersByTimeAsync(10); });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers({ now: Date.parse('2027-01-02T12:00:00-03:00') });
  jest.clearAllMocks();
  limparCacheDaSessao();
  mockPermissoes = ['AGENDA_LER'];
  mockAcessoTotal = true;
  mockCompromissos.mockResolvedValue([compromisso]);
});
afterEach(() => { jest.useRealTimers(); });

it.each([
  ['a permissão da agenda', () => { mockPermissoes = []; }],
  ['o acesso total', () => { mockAcessoTotal = false; mockCompromissos.mockRejectedValue(new Error('falhou')); }],
])('quem perde %s não continua com os compromissos de antes no painel', async (_, perder) => {
  let montado!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => { montado = Renderer.create(<PublicadorDoPainel {...numeros} />); });
  await passar();
  expect(ultimo().compromissos).toHaveLength(1);
  perder();
  await Renderer.act(async () => { montado.update(<PublicadorDoPainel {...numeros} />); });
  await passar();
  expect(ultimo().compromissos).toBeNull();
  await Renderer.act(async () => { montado.unmount(); });
});
