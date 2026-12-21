import { AJUDA_MARCAR_ALIMENTOS, InterruptorDeMarcarAlimentos, ROTULO_MARCAR_ALIMENTOS } from './InterruptorDeMarcarAlimentos';

/**
 * "Marcar refeições feitas" (Conta › Aparência e preferências): o valor vem do `AlunoProvider` (ligado por padrão), mudar
 * chama `definirAtiva`, a ajuda diz que o marcado continua guardado e a lista curta explica para que serve.
 */
let mockAtiva = true;
const mockDefinirAtiva = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../offline/AlunoProvider', () => ({ useAluno: () => ({ marcacaoDaDieta: { ativa: mockAtiva, definirAtiva: mockDefinirAtiva } }) }));
// Peças trocadas por caixas que só guardam as props (as reais leem as cores do tema).
jest.mock('../../ui/Campos', () => ({ Interruptor: (p: object) => { const { View } = jest.requireActual('react-native'); return <View testID="interruptor" {...p} />; } }));
jest.mock('../../ui/ListaComIcones', () => ({ ListaComIcones: (p: object) => { const { View } = jest.requireActual('react-native'); return <View testID="lista" {...p} />; } }));
jest.mock('../../ui/Cartao', () => ({ Cartao: (p: { children: unknown }) => p.children }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

type Props = { rotulo: string; ajuda: string; valor: boolean; aoMudar: (v: boolean) => void };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockAtiva = true;
});

function montar() {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<InterruptorDeMarcarAlimentos />);
  });
  return raiz;
}

const interruptor = (raiz: import('react-test-renderer').ReactTestRenderer) => raiz.root.findByProps({ testID: 'interruptor' }).props as Props;

it('nasce ligado, com o rótulo e a ajuda de que o marcado continua guardado', () => {
  const i = interruptor(montar());
  expect(i.rotulo).toBe(ROTULO_MARCAR_ALIMENTOS);
  expect(i.rotulo).toBe('Marcar refeições feitas');
  expect(i.ajuda).toBe(AJUDA_MARCAR_ALIMENTOS);
  expect(i.ajuda).toBe('O que você já marcou continua guardado.');
  expect(i.valor).toBe(true);
});

it('desligar chama definirAtiva(false); desligado, ligar chama definirAtiva(true)', () => {
  const ligado = montar();
  Renderer.act(() => interruptor(ligado).aoMudar(false));
  expect(mockDefinirAtiva).toHaveBeenCalledWith(false);

  mockAtiva = false;
  const desligado = montar();
  expect(interruptor(desligado).valor).toBe(false);
  Renderer.act(() => interruptor(desligado).aoMudar(true));
  expect(mockDefinirAtiva).toHaveBeenLastCalledWith(true);
});

it('explica em três itens curtos, cada um com ícone', () => {
  const { itens } = montar().root.findByProps({ testID: 'lista' }).props as { itens: { icone: unknown; texto: string }[] };
  expect(itens.map((i) => i.texto)).toEqual(['Marque as refeições que já fez.', 'O app lembra a refeição que faltou.', 'É opcional: só para te ajudar.']);
  for (const i of itens) expect(i.icone).toBeTruthy();
});
