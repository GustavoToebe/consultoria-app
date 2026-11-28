/* eslint-disable @typescript-eslint/no-require-imports */
import type { ResultadoDaSecao } from '../../dominio/recebimento';

const mockAvisar = jest.fn();
jest.mock('../../ui/GuardaDeSaida', () => ({ useGuardaDeSaida: jest.fn() }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 1, item: 1 } }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../ui/rodapeFixoDaPagina', () => ({ useRegistroDoRodapeFixo: () => ({ ref: { current: null }, onLayout: () => undefined }) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Estados', () => ({
  MensagemErro: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
}));
jest.mock('../../ui/LinhaDeAcoes', () => ({
  RodapeDeAcoes: ({ status, children }: { status: unknown; children?: unknown }) => require('react').createElement(require('react-native').View, null, status, children),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotuloAcessivel, aoTocar }: { rotuloAcessivel: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotuloAcessivel, onPress: aoTocar }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const React = require('react') as typeof import('react');
const RN = require('react-native') as typeof import('react-native');
const { ProvedorDoSalvar, RodapeDoRecebimento, useSecaoDoSalvar } = require('./SalvarDoRecebimento') as typeof import('./SalvarDoRecebimento');

const mockPintou = jest.fn();
const salvar = jest.fn((): Promise<ResultadoDaSecao> => Promise.resolve('salvo'));

/** Uma seção de mentira: "mudar" liga a alteração; salvar devolve "salvo" e a seção volta a não ter alteração. */
function Secao() {
  mockPintou();
  const [mudou, setMudou] = React.useState(false);
  useSecaoDoSalvar('formas', {
    rotulo: 'Formas', mudou, validar: () => true,
    salvar: () => salvar().then((r) => { setMudou(false); return r; }),
    descartar: () => setMudou(false),
  });
  return <RN.Pressable accessibilityLabel="mudar" onPress={() => setMudou(true)} />;
}

function montar() {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<ProvedorDoSalvar><Secao /><RodapeDoRecebimento /></ProvedorDoSalvar>);
  });
  return raiz;
}
const botao = (raiz: import('react-test-renderer').ReactTestRenderer, nome: string) =>
  raiz.root.findAll((n) => n.props.accessibilityLabel === nome && typeof n.props.onPress === 'function');

describe('SalvarDoRecebimento', () => {
  beforeEach(() => { mockPintou.mockClear(); salvar.mockClear(); mockAvisar.mockClear(); });

  it('sem alteração não há rodapé; alterar mostra o rodapé sem pintar em laço', () => {
    const raiz = montar();
    expect(botao(raiz, 'Salvar alterações do recebimento')).toHaveLength(0);
    const antes = mockPintou.mock.calls.length;
    Renderer.act(() => { botao(raiz, 'mudar')[0].props.onPress(); });
    expect(botao(raiz, 'Salvar alterações do recebimento')).toHaveLength(1);
    // Uma pintura pela mudança da seção (e no máximo uma pela troca do provedor): nunca o laço de "registrar, desregistrar".
    expect(mockPintou.mock.calls.length - antes).toBeLessThanOrEqual(3);
  });

  it('Salvar chama a seção alterada e avisa quando tudo salvou; Descartar desfaz', async () => {
    const raiz = montar();
    Renderer.act(() => { botao(raiz, 'mudar')[0].props.onPress(); });
    await Renderer.act(async () => { botao(raiz, 'Salvar alterações do recebimento')[0].props.onPress(); });
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(mockAvisar).toHaveBeenCalledWith('Alterações salvas.', 'sucesso');
    expect(botao(raiz, 'Salvar alterações do recebimento')).toHaveLength(0);

    Renderer.act(() => { botao(raiz, 'mudar')[0].props.onPress(); });
    Renderer.act(() => { botao(raiz, 'Descartar alterações do recebimento')[0].props.onPress(); });
    expect(botao(raiz, 'Salvar alterações do recebimento')).toHaveLength(0);
    expect(salvar).toHaveBeenCalledTimes(1);
  });
});
