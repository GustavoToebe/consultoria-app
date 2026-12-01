/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1 }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/label', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../ui/vibrar', () => ({ vibrar: { leve: jest.fn(), sucesso: jest.fn() } }));
// A faixa do deslizante: o gesto não roda no Jest (o toque e o arraste estão no e2e); o detector só repassa o filho.
jest.mock('react-native-gesture-handler', () => {
  const encadeia: object = new Proxy({}, { get: () => () => encadeia });
  return { Gesture: encadeia, GestureDetector: ({ children }: { children: unknown }) => children };
});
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

const faixa = (raiz: import('react-test-renderer').ReactTestRenderer) =>
  raiz.root.find((n) => n.props.accessibilityRole === 'adjustable' && typeof n.props.onKeyDown === 'function');
const tecla = (raiz: import('react-test-renderer').ReactTestRenderer, key: string) =>
  Renderer.act(() => faixa(raiz).props.onKeyDown({ key, preventDefault: () => undefined }));
const limpar = (raiz: import('react-test-renderer').ReactTestRenderer) =>
  raiz.root.findAll((n) => n.props.accessibilityLabel === 'Limpar esforço da sessão' && typeof n.props.onPress === 'function');

describe('ComentarioEEsforco', () => {
  it('esforço sem tocar: deslizante de 0 a 10 sem nota, sem "Limpar", com as pontas faladas', () => {
    const { raiz } = montar();
    const f = faixa(raiz);
    expect(f.props['aria-valuemin']).toBe(0);
    expect(f.props['aria-valuemax']).toBe(10);
    expect(f.props['aria-valuenow']).toBeUndefined();
    expect(f.props['aria-valuetext']).toBe('sem nota');
    expect(f.props.accessibilityLabel).toBe('Esforço da sessão (opcional). Toque ou arraste para escolher a nota');
    expect(f.props.accessibilityHint).toBe('0 = muito leve, 10 = máximo');
    expect(limpar(raiz)).toHaveLength(0);
  });

  it('com nota: o valor no controle e o "Limpar" volta a ficar sem nota (null, nunca 0)', () => {
    const { raiz, aoMudarEsforco } = montar({ esforco: 7 });
    expect(faixa(raiz).props['aria-valuenow']).toBe(7);
    expect(faixa(raiz).props.accessibilityLabel).toBe('Esforço da sessão (opcional), 7');
    Renderer.act(() => limpar(raiz)[0]!.props.onPress());
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(null);
  });

  it('teclado manda o mesmo inteiro de 0 a 10 que os botões mandavam: Home, End, setas e PageUp/PageDown', () => {
    const { raiz, aoMudarEsforco } = montar({ esforco: null });
    // Sem nota, a primeira seta cai no meio da escala (5), como no questionário.
    tecla(raiz, 'ArrowRight');
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(5);
    tecla(raiz, 'End');
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(10);
    tecla(raiz, 'Home');
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(0);
    Renderer.act(() => raiz.update(<ComentarioEEsforco comentario="" esforco={10} erros={{}} aoMudarComentario={() => undefined} aoMudarEsforco={aoMudarEsforco} />));
    tecla(raiz, 'ArrowRight');
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(10);
    tecla(raiz, 'PageDown');
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(8);
    Renderer.act(() => raiz.update(<ComentarioEEsforco comentario="" esforco={0} erros={{}} aoMudarComentario={() => undefined} aoMudarEsforco={aoMudarEsforco} />));
    tecla(raiz, 'ArrowLeft');
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(0);
    tecla(raiz, 'PageUp');
    expect(aoMudarEsforco).toHaveBeenLastCalledWith(2);
    for (const [valor] of aoMudarEsforco.mock.calls) expect(Number.isInteger(valor)).toBe(true);
  });

  it('o contador mostra os caracteres usados de 1.000 e o campo não passa disso', () => {
    const { raiz } = montar({ comentario: 'Treino bom' });
    const contador = raiz.root.find((n) => n.props.accessibilityLabel === '10 de 1.000 caracteres');
    expect(contador.props.children).toEqual(['10', '/', '1.000']);
    expect(raiz.root.findByType(RN.TextInput).props.maxLength).toBe(1000);
  });
});
