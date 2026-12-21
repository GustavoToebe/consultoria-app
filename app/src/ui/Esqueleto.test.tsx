/* eslint-disable @typescript-eslint/no-require-imports */
import { ESPERA_DO_ESQUELETO, Esqueleto } from './Esqueleto';

jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', fatorTexto: 1 }) }));
jest.mock('./useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

describe('Esqueleto (texto D2)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('ocupa o lugar invisível nos primeiros 200 ms (já anunciado ao leitor de tela) e depois aparece', () => {
    let arvore!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => { arvore = Renderer.create(<Esqueleto cartoes={2} />); });
    const casca = () => arvore.root.findAll((n) => typeof n.type === 'string')[0];
    expect(casca().props.style).toEqual({ opacity: 0 });
    expect(arvore.root.findAll((n) => n.props.accessibilityRole === 'progressbar').length).toBeGreaterThan(0);
    Renderer.act(() => { jest.advanceTimersByTime(ESPERA_DO_ESQUELETO - 1); });
    expect(casca().props.style).toEqual({ opacity: 0 });
    Renderer.act(() => { jest.advanceTimersByTime(1); });
    expect(casca().props.style).toBeUndefined();
    arvore.unmount();
  });
});
