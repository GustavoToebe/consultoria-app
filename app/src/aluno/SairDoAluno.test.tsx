import { ESPERA_DO_ENVIO_MS, SairDoAluno } from './SairDoAluno';

/** O "Sair" do aluno tenta enviar antes de perguntar; o painel em si é o `ui/ConfirmarSaida.test`. */
let mockAviso: string | null;
let mockOnline: boolean;
let mockPainel: { visivel: boolean };
const mockEnviar = jest.fn<Promise<void>, []>();
const mockSair = jest.fn(async (..._a: unknown[]) => undefined);

jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => ({ online: mockOnline, enviarAntesDeSair: () => mockEnviar() }) }));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ offline: false }) }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../ui/GuardaDeSaida', () => ({ useSaidaGuardada: () => ({ pendente: () => false }) }));
jest.mock('./useAvisoAoSair', () => ({ useAvisoAoSair: () => ({ aviso: mockAviso, perda: mockAviso }) }));
jest.mock('../ui/ConfirmarSaida', () => ({
  useSairDaConta: () => (...a: unknown[]) => mockSair(...a),
  ConfirmarSaida: (props: typeof mockPainel) => {
    mockPainel = props;
    return null;
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const abrir = async () => {
  await Renderer.act(async () => {
    Renderer.create(<SairDoAluno visivel aoFechar={jest.fn()} />);
  });
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockAviso = '1 treino';
  mockOnline = true;
  mockEnviar.mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

it('com internet e tudo enviado: sai direto, sem painel', async () => {
  mockEnviar.mockImplementationOnce(async () => void (mockAviso = null));
  await abrir();
  expect(mockSair).toHaveBeenCalledTimes(1);
  expect(mockPainel.visivel).toBe(false);
});

it.each(['sobrou', 'falhou'])('envio que %s: o painel abre e não sai sozinho', async (caso) => {
  if (caso === 'falhou') mockEnviar.mockRejectedValueOnce(new Error('5xx'));
  await abrir();
  expect(mockEnviar).toHaveBeenCalledTimes(1);
  expect(mockPainel.visivel).toBe(true);
  expect(mockSair).not.toHaveBeenCalled();
});

it('envio que não responde não trava o "Sair": passado o limite, o painel abre', async () => {
  jest.useFakeTimers();
  mockEnviar.mockReturnValueOnce(new Promise<void>(() => undefined));
  await abrir();
  expect(mockPainel.visivel).toBe(false);
  await Renderer.act(async () => void jest.advanceTimersByTime(ESPERA_DO_ENVIO_MS));
  expect(mockPainel.visivel).toBe(true);
});

it.each([[false, '1 treino'], [true, null]])('sem internet (%s) ou sem nada por enviar (%s): o painel abre na hora', async (online, aviso) => {
  mockOnline = online;
  mockAviso = aviso;
  await abrir();
  expect(mockEnviar).not.toHaveBeenCalled();
  expect(mockPainel.visivel).toBe(true);
});
