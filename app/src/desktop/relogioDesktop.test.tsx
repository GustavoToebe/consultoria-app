import { useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { VisaoDoRelogio } from '../dominio/relogio';
import { acompanharRelogio, agirNoRelogio, type EstadoDoRelogio, mudarModoDoRelogio, reabrirRelogio, usePassou, useRelogio } from './relogioDesktop';

const mockInvocar = jest.fn();
const mockSoltar = jest.fn();
let mockEmitir: (v: unknown) => void = () => undefined;
jest.mock('../plataforma/ponteDesktop', () => ({
  invocarComandoDesktop: (...a: unknown[]) => mockInvocar(...a),
  ouvirEventoDesktop: async (_evento: string, f: (v: unknown) => void) => { mockEmitir = f; return mockSoltar; },
}));

const CONTA = { consultoriaId: 'c1', usuarioId: 't1' };
const visao = (ordem: number, extra: Partial<VisaoDoRelogio> = {}) => ({ ordem, hoje: '2027-01-02', metaMinutos: 60, dias: {}, tocando: [], ...extra }) as unknown as VisaoDoRelogio;

let visto: EstadoDoRelogio;
let passou = 0;
function Sonda({ anda = false }: { anda?: boolean }) {
  const estado = useRelogio();
  const tempo = usePassou(anda);
  useEffect(() => { visto = estado; passou = tempo; });
  return null;
}
let tela: ReactTestRenderer;
let parar: () => void = () => undefined;
const comecar = async (compartilhado = false) => { await act(async () => { parar = acompanharRelogio(CONTA, async () => compartilhado); }); };

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  jest.clearAllMocks();
  mockInvocar.mockImplementation(async () => visao(1));
  act(() => { tela = create(<Sonda />); });
});
afterEach(() => { act(() => { parar(); tela.unmount(); }); });

it('abre o relógio da conta no modo do computador e guarda o retrato', async () => {
  await comecar(true);
  expect(mockInvocar).toHaveBeenCalledWith('relogio_abrir', { ...CONTA, computadorCompartilhado: true });
  expect(visto.visao?.ordem).toBe(1);
  expect(visto.compartilhado).toBe(true);
});

it('o retrato que chega atrasado não volta por cima do novo', async () => {
  await comecar();
  act(() => mockEmitir(visao(5)));
  mockInvocar.mockResolvedValueOnce(visao(3));
  await act(async () => agirNoRelogio({ tipo: 'FOCO_PAUSAR' }));
  expect(mockInvocar).toHaveBeenLastCalledWith('relogio_agir', { acao: { tipo: 'FOCO_PAUSAR' } });
  expect(visto.visao?.ordem).toBe(5);
});

it('sair: o aviso do Rust ou a desmontagem esquecem o que é da conta', async () => {
  await comecar();
  act(() => mockEmitir(null));
  expect(visto.visao).toBeNull();
  act(() => mockEmitir(visao(1)));
  act(() => parar());
  expect(visto.visao).toBeNull();
  expect(mockSoltar).toHaveBeenCalled();
});

it('a resposta que chega depois de a conta sair é descartada', async () => {
  let responder!: (v: VisaoDoRelogio) => void;
  mockInvocar.mockImplementationOnce(() => new Promise((ok) => { responder = ok; }));
  await comecar();
  act(() => parar());
  await act(async () => responder(visao(1)));
  expect(visto.visao).toBeNull();
});

it('a abertura que falha é dita e pode ser tentada de novo', async () => {
  mockInvocar.mockRejectedValueOnce(new Error('sem chave'));
  await comecar();
  expect(visto.falhou).toBe(true);
  await act(async () => reabrirRelogio());
  expect(visto).toMatchObject({ falhou: false, visao: { ordem: 1 } });
});

it('ligar o computador compartilhado reabre no outro modo; sem conta, nada', async () => {
  await mudarModoDoRelogio(true);
  expect(mockInvocar).not.toHaveBeenCalled();
  await comecar();
  await act(async () => mudarModoDoRelogio(true));
  expect(mockInvocar).toHaveBeenLastCalledWith('relogio_abrir', { ...CONTA, computadorCompartilhado: true });
  expect(visto.compartilhado).toBe(true);
});

it('o tempo passa desde a chegada do retrato, e só enquanto anda', async () => {
  jest.useFakeTimers();
  await comecar();
  act(() => { jest.advanceTimersByTime(3000); });
  expect(passou).toBe(0);
  act(() => tela.update(<Sonda anda />));
  act(() => { jest.advanceTimersByTime(3000); });
  expect(passou).toBeGreaterThanOrEqual(3000);
  act(() => mockEmitir(visao(2)));
  expect(passou).toBe(0);
  jest.useRealTimers();
});
