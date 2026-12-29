import { ConfirmarSaida } from './ConfirmarSaida';

const mockResumo = jest.fn();
const mockRascunhos = jest.fn();
let mockEhDesktop = true;
let mockPainel: { mensagem: string; perigo: boolean };

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ sair: jest.fn(), usuario: null }) }));
jest.mock('./GuardaDeSaida', () => ({ useSaidaGuardada: () => ({ pendente: () => false, liberar: jest.fn() }) }));
jest.mock('./PainelConfirmacao', () => ({
  PainelConfirmacao: (props: typeof mockPainel) => {
    mockPainel = props;
    return null;
  },
}));
jest.mock('../plataforma/ambiente', () => ({ ehDesktop: () => mockEhDesktop }));
jest.mock('../offline/repositorioDesktop', () => ({
  obterResumoFilaDesktop: () => mockResumo(),
  listarRascunhosDesktop: () => mockRascunhos(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

async function abrir() {
  await Renderer.act(async () => {
    Renderer.create(<ConfirmarSaida visivel aoFechar={jest.fn()} />);
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockEhDesktop = true;
  mockResumo.mockResolvedValue({ estadoGeral: 'sincronizado' });
  mockRascunhos.mockResolvedValue([{ estado: 'sincronizado' }]);
});

it.each([
  ['fila', 'salvo_localmente', 'sincronizado'],
  ['rascunho', 'sincronizado', 'salvo_local'],
])('no desktop, avisa que sair apaga o que só está no computador (%s)', async (_caso, fila, rascunho) => {
  mockResumo.mockResolvedValue({ estadoGeral: fila });
  mockRascunhos.mockResolvedValue([{ estado: rascunho }]);
  await abrir();
  expect(mockPainel.mensagem).toContain('sair as apaga');
  expect(mockPainel.perigo).toBe(true);
});

it('sem pendência, ou fora do desktop, a pergunta é a de sempre', async () => {
  await abrir();
  expect(mockPainel.mensagem).toBe('Você vai precisar entrar de novo com e-mail e senha.');
  mockEhDesktop = false;
  mockResumo.mockClear();
  await abrir();
  expect(mockResumo).not.toHaveBeenCalled();
});
