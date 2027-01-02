import { act, create } from 'react-test-renderer';

import { BarraDoTreinoEmAndamento } from './BarraDoTreinoEmAndamento';

let mockBarraNoApp = true;
let mockEm: unknown = null;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('./TreinoEmAndamento', () => ({ useTreinoEmAndamentoAtual: () => mockEm }));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: { superficie: '#fff', superficie2: '#eee', divisor: '#ccc', perigo: '#f00', texto: '#000' }, marcaPeca: '#0a0', preferencias: { barraNoApp: mockBarraNoApp } }),
}));
jest.mock('../useSessaoDoDia', () => ({ useSessaoDoDia: () => ({ sessao: null, hoje: '2026-12-04', diaDe: (e: unknown) => e, estaFeita: () => false, config: {} }) }));
jest.mock('../ResumoAoVivo', () => ({ useDuracaoAoVivo: () => null }));
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('lucide-react-native', () => ({ ChevronUp: () => null, Trash2: () => null }));
jest.mock('../../ui/Texto', () => ({ Texto: () => null }));
jest.mock('../../ui/IconeBotao', () => ({ IconeBotao: () => null }));
jest.mock('../../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    FadeInDown: { duration: () => ({ reduceMotion: () => undefined }) },
    ReduceMotion: { System: 0 },
    cancelAnimation: jest.fn(), useAnimatedStyle: () => ({}), useSharedValue: () => ({ set: jest.fn(), get: () => 1 }),
    withRepeat: jest.fn(), withTiming: jest.fn(),
  };
});

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const ANDAMENTO = { sessao: { uid: 's1', nome: 'Treino A', exercicios: [] }, data: '2026-12-04', versaoId: 'v1' };
const noAr = () => {
  let tela!: ReturnType<typeof create>;
  act(() => { tela = create(<BarraDoTreinoEmAndamento />); });
  const achou = tela.root.findAll((n) => n.props.testID === 'barra-do-treino').length > 0;
  act(() => tela.unmount());
  return achou;
};

describe('BarraDoTreinoEmAndamento', () => {
  beforeEach(() => {
    mockBarraNoApp = true;
    mockPush.mockClear();
    mockEm = { andamento: ANDAMENTO, exercicioAtual: () => null, voltarAoTreino: jest.fn(), descartar: jest.fn() };
  });

  it('aparece com treino em andamento', () => {
    expect(noAr()).toBe(true);
  });

  it('com a preferência "barra no app" desligada não aparece (o treino segue em andamento)', () => {
    mockBarraNoApp = false;
    expect(noAr()).toBe(false);
  });

  const tocarNoMiolo = () => {
    let tela!: ReturnType<typeof create>;
    act(() => { tela = create(<BarraDoTreinoEmAndamento />); });
    act(() => tela.root.findAll((n) => typeof n.props.onPress === 'function')[0]!.props.onPress());
    act(() => tela.unmount());
  };

  it('treino de ontem: o toque abre "Salvar treino" daquele dia, não o resumo vazio', () => {
    const voltarAoTreino = jest.fn();
    mockEm = { andamento: { ...ANDAMENTO, data: '2026-12-03' }, exercicioAtual: () => null, voltarAoTreino, descartar: jest.fn() };
    tocarNoMiolo();
    expect(mockPush).toHaveBeenCalledWith('/aluno/sessao/s1/salvar?data=2026-12-03');
    expect(voltarAoTreino).not.toHaveBeenCalled();
  });

  it('treino de hoje: o toque volta ao treino', () => {
    const voltarAoTreino = jest.fn();
    mockEm = { andamento: ANDAMENTO, exercicioAtual: () => null, voltarAoTreino, descartar: jest.fn() };
    tocarNoMiolo();
    expect(voltarAoTreino).toHaveBeenCalledWith(null);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('sem treino em andamento não aparece', () => {
    mockEm = { andamento: null };
    expect(noAr()).toBe(false);
  });
});
