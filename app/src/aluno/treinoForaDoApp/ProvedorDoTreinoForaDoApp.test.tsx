import { AppState } from 'react-native';
import { act, create } from 'react-test-renderer';

import { PREFERENCIAS_DO_TREINO_FORA_PADRAO, type PreferenciasDoTreinoFora, type ReacaoAoToque, type SerieEmFoco } from '../../dominio/treinoForaDoApp';
import { ProvedorDoTreinoForaDoApp, VALIDADE_DO_TOQUE_PENDENTE_MS } from './ProvedorDoTreinoForaDoApp';

const mockAplicar = jest.fn();
const mockRemover = jest.fn();
let mockToque: ((r: ReacaoAoToque) => void) | null = null;
const mockPararToque = jest.fn();
jest.mock('./notificacoes', () => ({
  aplicarPlanoDeNotificacoes: (...a: unknown[]) => mockAplicar(...a),
  removerNotificacoesDoTreino: (...a: unknown[]) => mockRemover(...a),
  ouvirToqueDoTreino: (f: (r: ReacaoAoToque) => void) => { mockToque = f; return mockPararToque; },
}));

let mockEstado: string | null = 'concedida';
const mockPedir = jest.fn();
const mockAtualizar = jest.fn();
jest.mock('./permissao', () => ({
  useEstadoDaPermissao: () => ({ estado: mockEstado, pedir: mockPedir, atualizar: mockAtualizar, abrirConfiguracoes: jest.fn() }),
}));

const mockVoltar = jest.fn();
const mockExercicioAtual = jest.fn();
let mockEm: unknown = null;
jest.mock('../barra/TreinoEmAndamento', () => ({ useTreinoEmAndamentoAtual: () => mockEm }));

const mockAjustar = jest.fn();
let mockDescanso: { terminaEm: number } | null = null;
jest.mock('../../offline/AlunoProvider', () => ({ useAluno: () => ({ descanso: mockDescanso, ajustarDescanso: mockAjustar }) }));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ usuario: { id: 'u1' } }) }));
let mockPrefs: PreferenciasDoTreinoFora = PREFERENCIAS_DO_TREINO_FORA_PADRAO;
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ preferencias: mockPrefs }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const SERIE: SerieEmFoco = { sessaoUid: 's1', data: '2026-12-04', exercicioUid: 'e1', exercicioNome: 'Supino reto', serieNumero: 2, totalDeSeries: 4, carga: '70 kg', repeticoes: '9' };
const ANDAMENTO = { sessao: { uid: 's1' }, data: '2026-12-04', versaoId: 'v1' };
const treino = (serieEmFoco: SerieEmFoco | null = SERIE) => ({
  andamento: ANDAMENTO, serieEmFoco, voltarAoTreino: mockVoltar, exercicioAtual: mockExercicioAtual,
});

let tela: ReturnType<typeof create> | null = null;
const montar = () => { act(() => { tela = create(<ProvedorDoTreinoForaDoApp />); }); };
const remontarCom = () => act(() => { tela!.update(<ProvedorDoTreinoForaDoApp />); });
const planoAplicado = () => mockAplicar.mock.calls.at(-1)![1];

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date(2026, 11, 4, 15, 0, 0));
  [mockAplicar, mockRemover, mockPedir, mockAtualizar, mockVoltar, mockExercicioAtual, mockAjustar, mockPararToque].forEach((m) => m.mockReset());
  mockAplicar.mockResolvedValue(undefined);
  mockRemover.mockResolvedValue(undefined);
  mockPedir.mockResolvedValue('concedida');
  mockAtualizar.mockResolvedValue('concedida');
  mockToque = null;
  mockEstado = 'concedida';
  mockEm = treino();
  mockDescanso = null;
  mockPrefs = PREFERENCIAS_DO_TREINO_FORA_PADRAO;
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
});
afterEach(() => {
  act(() => { tela?.unmount(); });
  tela = null;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('ProvedorDoTreinoForaDoApp', () => {
  it('sem treino em andamento não apresenta nada nem remove na partida', () => {
    mockEm = { ...treino(null), andamento: null };
    montar();
    expect(mockAplicar).not.toHaveBeenCalled();
    expect(mockRemover).not.toHaveBeenCalled();
  });

  it('o treino que acaba remove as notificações', () => {
    montar();
    mockEm = { ...treino(null), andamento: null };
    remontarCom();
    expect(mockRemover).toHaveBeenCalledWith('u1');
  });

  it('com treino em andamento aplica o plano com a série em foco', () => {
    montar();
    const plano = planoAplicado();
    expect(mockAplicar).toHaveBeenCalledWith('u1', expect.anything(), undefined);
    expect(plano.fixa).toMatchObject({ titulo: 'Supino reto', corpo: 'Série 2 de 4\n70 kg × 9' });
    expect(plano.fim).toBeNull();
  });

  it('sem permissão o plano vem vazio', () => {
    mockEstado = 'negada';
    montar();
    expect(planoAplicado()).toEqual({ fixa: null, fim: null });
  });

  it('o descanso muda a fixa e agenda o aviso do fim; no fim a fixa volta a mostrar a série', () => {
    const termina = Date.now() + 60_000;
    mockDescanso = { terminaEm: termina };
    montar();
    let plano = planoAplicado();
    expect(plano.fixa.corpo).toContain('Descanso até 15:01');
    expect(plano.fim).toMatchObject({ quandoMs: termina });
    mockAplicar.mockClear();
    act(() => { jest.advanceTimersByTime(60_100); });
    expect(mockAplicar).toHaveBeenCalledTimes(1);
    plano = planoAplicado();
    expect(plano.fixa.corpo).not.toContain('Descanso até');
    // o aviso agendado para este instante não é tirado no momento em que aparece
    expect(plano.fim).toMatchObject({ quandoMs: termina });
  });

  it('a preferência desliga a fixa', () => {
    mockPrefs = { ...PREFERENCIAS_DO_TREINO_FORA_PADRAO, notificacaoDoTreino: false };
    montar();
    expect(planoAplicado().fixa).toBeNull();
  });

  it('ao voltar ao primeiro plano reaplica forçando', () => {
    montar();
    const ouvinte = (AppState.addEventListener as jest.Mock).mock.calls[0][1] as (e: string) => void;
    mockAplicar.mockClear();
    act(() => ouvinte('background'));
    expect(mockAplicar).not.toHaveBeenCalled();
    act(() => ouvinte('active'));
    expect(mockAplicar).toHaveBeenCalledWith('u1', expect.anything(), { forcar: true });
  });

  it('pergunta a permissão uma vez só, quando há treino e alguma notificação ligada', () => {
    mockEstado = 'pergunta';
    montar();
    expect(mockPedir).toHaveBeenCalledTimes(1);
    remontarCom();
    expect(mockPedir).toHaveBeenCalledTimes(1);
  });

  it('não pergunta sem treino, negada ou com tudo desligado', () => {
    mockEstado = 'pergunta';
    mockPrefs = { ...PREFERENCIAS_DO_TREINO_FORA_PADRAO, notificacaoDoTreino: false, avisoDoDescanso: 'DESLIGADO' };
    montar();
    expect(mockPedir).not.toHaveBeenCalled();
    mockPrefs = PREFERENCIAS_DO_TREINO_FORA_PADRAO;
    mockEm = { ...treino(null), andamento: null };
    remontarCom();
    expect(mockPedir).not.toHaveBeenCalled();
    mockEm = treino();
    mockEstado = 'negada';
    remontarCom();
    expect(mockPedir).not.toHaveBeenCalled();
  });

  it('o toque abre a execução no exercício em que o aluno está agora', () => {
    mockExercicioAtual.mockReturnValue('e7');
    montar();
    act(() => mockToque!({ tipo: 'ABRIR_NO_TREINO' }));
    expect(mockExercicioAtual).toHaveBeenCalledWith('s1', '2026-12-04');
    expect(mockVoltar).toHaveBeenCalledWith('e7');
  });

  it('na partida a frio o toque espera o treino existir', () => {
    mockEm = { ...treino(null), andamento: null };
    montar();
    act(() => mockToque!({ tipo: 'ABRIR_NO_TREINO' }));
    expect(mockVoltar).not.toHaveBeenCalled();
    mockEm = treino();
    mockExercicioAtual.mockReturnValue(null);
    remontarCom();
    expect(mockVoltar).toHaveBeenCalledWith(null);
    // só uma vez
    remontarCom();
    expect(mockVoltar).toHaveBeenCalledTimes(1);
  });

  it('o toque pendente vence depois de 15 s', () => {
    mockEm = { ...treino(null), andamento: null };
    montar();
    act(() => mockToque!({ tipo: 'ABRIR_NO_TREINO' }));
    act(() => { jest.advanceTimersByTime(VALIDADE_DO_TOQUE_PENDENTE_MS + 1_000); });
    mockEm = treino();
    remontarCom();
    expect(mockVoltar).not.toHaveBeenCalled();
  });

  it('"+30 s" estende o descanso sem navegar, e só se há descanso', () => {
    montar();
    act(() => mockToque!({ tipo: 'MAIS_DESCANSO', segundos: 30 }));
    expect(mockAjustar).not.toHaveBeenCalled();
    mockDescanso = { terminaEm: Date.now() + 10_000 };
    remontarCom();
    act(() => mockToque!({ tipo: 'MAIS_DESCANSO', segundos: 30 }));
    expect(mockAjustar).toHaveBeenCalledWith(30);
    expect(mockVoltar).not.toHaveBeenCalled();
  });

  it('ignora o toque que não é do treino', () => {
    montar();
    act(() => mockToque!({ tipo: 'IGNORAR' }));
    expect(mockVoltar).not.toHaveBeenCalled();
    expect(mockAjustar).not.toHaveBeenCalled();
  });

  it('ao desmontar remove as notificações e solta o ouvinte do toque', () => {
    montar();
    act(() => { tela!.unmount(); });
    tela = null;
    expect(mockRemover).toHaveBeenCalledWith('u1');
    expect(mockPararToque).toHaveBeenCalled();
  });
});
