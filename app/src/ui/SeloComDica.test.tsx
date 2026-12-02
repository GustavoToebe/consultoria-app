/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import { SeloComDica } from './SeloComDica';

/**
 * O selo que explica a si mesmo ("parcial" do Total da opção): nome acessível próprio, a dica como descrição (no celular,
 * `accessibilityHint`), o balão abre no toque (alterna) e avisa quem desenha a linha (`aoMudar`). Dados fictícios.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO, bordas: { bloco: 1 } }) }));
jest.mock('./Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('./usoWeb', () => ({ useCliqueFora: () => undefined }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const DICA = 'Queijo e Banana sem fibra.';

function montar(aoMudar?: (aberto: boolean) => void, semBalao?: boolean): ReactTestRenderer {
  let raiz!: ReactTestRenderer;
  Renderer.act(() => { raiz = Renderer.create(<SeloComDica texto="parcial" rotulo="Parcial: itens sem valor" dica={DICA} aoMudar={aoMudar} semBalao={semBalao} />); });
  return raiz;
}
const botao = (raiz: ReactTestRenderer): ReactTestInstance => raiz.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityRole === 'button')[0];
const balaoAberto = (raiz: ReactTestRenderer) => raiz.root.findAll((n) => n.props.testID === 'balao-do-selo' && typeof n.type === 'string').length > 0;

describe('SeloComDica', () => {
  it('tem nome acessível próprio e a dica como descrição; fechado, sem balão', () => {
    const raiz = montar();
    expect(botao(raiz).props.accessibilityLabel).toBe('Parcial: itens sem valor');
    expect(botao(raiz).props.accessibilityHint).toBe(DICA);
    expect(botao(raiz).props['aria-expanded']).toBe(false);
    expect(balaoAberto(raiz)).toBe(false);
  });

  it('o toque abre e fecha o balão e avisa quem usa', () => {
    const aoMudar = jest.fn();
    const raiz = montar(aoMudar);
    Renderer.act(() => botao(raiz).props.onPress());
    expect(balaoAberto(raiz)).toBe(true);
    expect(botao(raiz).props['aria-expanded']).toBe(true);
    expect(aoMudar).toHaveBeenLastCalledWith(true);
    Renderer.act(() => botao(raiz).props.onPress());
    expect(balaoAberto(raiz)).toBe(false);
    expect(aoMudar).toHaveBeenLastCalledWith(false);
  });

  it('sem balão (lista com rolagem): o toque só alterna e avisa quem mostra a dica em linha', () => {
    const aoMudar = jest.fn();
    const raiz = montar(aoMudar, true);
    Renderer.act(() => botao(raiz).props.onPress());
    expect(balaoAberto(raiz)).toBe(false);
    expect(botao(raiz).props['aria-expanded']).toBe(true);
    expect(aoMudar).toHaveBeenLastCalledWith(true);
    Renderer.act(() => botao(raiz).props.onPress());
    expect(botao(raiz).props['aria-expanded']).toBe(false);
    expect(aoMudar).toHaveBeenLastCalledWith(false);
  });
});
