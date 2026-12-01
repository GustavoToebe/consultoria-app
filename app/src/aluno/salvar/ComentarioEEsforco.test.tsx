/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1 }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/label', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../ui/vibrar', () => ({ vibrar: { leve: jest.fn(), sucesso: jest.fn() } }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children, accessibilityLabel }: { children?: unknown; accessibilityLabel?: string }) =>
    require('react').createElement(require('react-native').Text, { accessibilityLabel }, children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const React = require('react') as typeof import('react');
const RN = require('react-native') as typeof import('react-native');
const { ComentarioEEsforco } = require('./ComentarioEEsforco') as typeof import('./ComentarioEEsforco');

function montar(props: Partial<import('react').ComponentProps<typeof ComentarioEEsforco>> = {}) {
  const aoMudarEsforco = jest.fn();
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(
      <ComentarioEEsforco comentario="" esforco={null} erros={{}} aoMudarComentario={() => undefined} aoMudarEsforco={aoMudarEsforco} {...props} />,
    );
  });
  return { raiz, aoMudarEsforco };
}

const radios = (raiz: import('react-test-renderer').ReactTestRenderer) =>
  raiz.root.findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');

describe('ComentarioEEsforco', () => {
  it('escala de esforço: 11 opções num grupo de rádio, com as pontas faladas', () => {
    const { raiz } = montar({ esforco: 7 });
    const grupo = raiz.root.find((n) => n.props.accessibilityRole === 'radiogroup');
    expect(grupo.props.accessibilityLabel).toBe('Esforço da sessão (opcional)');
    const opcoes = radios(raiz);
    expect(opcoes).toHaveLength(11);
    expect(opcoes[0]!.props.accessibilityLabel).toBe('0 de 10, muito leve');
    expect(opcoes[10]!.props.accessibilityLabel).toBe('10 de 10, máximo');
    expect(opcoes[7]!.props.accessibilityState).toEqual({ checked: true });
  });

  it('tocar no esforço escolhido limpa; tocar em outro escolhe', () => {
    const { raiz, aoMudarEsforco } = montar({ esforco: 7 });
    Renderer.act(() => radios(raiz)[7]!.props.onPress());
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(null);
    Renderer.act(() => radios(raiz)[3]!.props.onPress());
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(3);
  });

  it('o contador mostra os caracteres usados de 1.000 e o campo não passa disso', () => {
    const { raiz } = montar({ comentario: 'Treino bom' });
    const contador = raiz.root.find((n) => n.props.accessibilityLabel === '10 de 1.000 caracteres');
    expect(contador.props.children).toEqual(['10', '/', '1.000']);
    expect(raiz.root.findByType(RN.TextInput).props.maxLength).toBe(1000);
  });
});
