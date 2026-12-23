import { BackHandler, Platform, Text } from 'react-native';
import { act, create } from 'react-test-renderer';

import { useSairDaExecucao } from './useSairDaExecucao';

const mockDismissTo = jest.fn();
jest.mock('expo-router', () => ({ router: { dismissTo: (href: string) => mockDismissTo(href) } }));
// Folha fechando: o `depois` só corre quando ela devolve a entrada do histórico.
let mockFolhaFechando = false;
const mockDepoisDaFolha: (() => void)[] = [];
jest.mock('../ui/historicoDasFolhas', () => ({
  depoisDeFecharAsFolhas: (depois: () => void) => (mockFolhaFechando ? mockDepoisDaFolha.push(depois) : depois()),
}));
// A guarda deixa sair na hora (nada por salvar) ou segura a saída até a pessoa decidir.
let mockSegura = false;
const mockSeguradas: (() => void)[] = [];
jest.mock('../ui/GuardaDeSaida', () => ({
  useSaidaGuardada: () => ({ confirmar: (acao: () => void) => (mockSegura ? mockSeguradas.push(acao) : acao()) }),
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const DIVISAO = '/aluno/sessao/sx?data=2026-10-19';
// A seta do topo é quem chama o `sair` devolvido; aqui, um texto tocável no lugar dela.
function Tela() {
  return <Text onPress={useSairDaExecucao(DIVISAO)}>Voltar</Text>;
}
const tocarNaSeta = (tela: ReturnType<typeof create>) => act(() => tela.root.findByType(Text).props.onPress());

describe('useSairDaExecucao', () => {
  const plataforma = Platform.OS;
  let ouvinte: (() => boolean) | null = null;
  const remover = jest.fn();
  beforeEach(() => {
    mockDismissTo.mockClear();
    mockSegura = false;
    mockSeguradas.length = 0;
    mockFolhaFechando = false;
    mockDepoisDaFolha.length = 0;
    ouvinte = null;
    remover.mockClear();
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_evento, f) => {
      ouvinte = f as () => boolean;
      return { remove: remover };
    });
  });
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: plataforma, configurable: true });
    jest.restoreAllMocks();
  });

  it('a seta volta uma tela, para a divisão, sem empilhar outra (dismissTo)', () => {
    let tela!: ReturnType<typeof create>;
    act(() => { tela = create(<Tela />); });
    tocarNaSeta(tela);
    expect(mockDismissTo).toHaveBeenCalledWith(DIVISAO);
  });

  it('com uma Folha ainda fechando, só navega depois que ela devolve o histórico', () => {
    mockFolhaFechando = true;
    let tela!: ReturnType<typeof create>;
    act(() => { tela = create(<Tela />); });
    tocarNaSeta(tela);
    expect(mockDismissTo).not.toHaveBeenCalled();
    act(() => mockDepoisDaFolha.forEach((depois) => depois()));
    expect(mockDismissTo).toHaveBeenCalledWith(DIVISAO);
  });

  it('no Android, o voltar do aparelho vai ao mesmo destino da seta e consome o evento', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    let tela!: ReturnType<typeof create>;
    act(() => { tela = create(<Tela />); });
    expect(ouvinte).not.toBeNull();
    let consumido = false;
    act(() => { consumido = ouvinte!(); });
    expect(consumido).toBe(true);
    expect(mockDismissTo).toHaveBeenCalledWith(DIVISAO);
    act(() => tela.unmount());
    expect(remover).toHaveBeenCalled();
  });

  it('com algo por salvar, a guarda pergunta antes; só sai quando a pessoa confirma', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    mockSegura = true;
    let tela!: ReturnType<typeof create>;
    act(() => { tela = create(<Tela />); });
    act(() => { ouvinte!(); });
    tocarNaSeta(tela);
    expect(mockDismissTo).not.toHaveBeenCalled();
    act(() => mockSeguradas.forEach((acao) => acao()));
    expect(mockDismissTo).toHaveBeenCalledTimes(2);
  });
});
