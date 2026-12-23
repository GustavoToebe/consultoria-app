/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import { DicaDeTexto } from './DicaDeTexto';

/**
 * Dica ou popover (15/12): texto curto é dica (sem título); texto longo, com quebra de linha, com `itens` ou com `titulo`
 * vira popover (`role=dialog` com o título, `aria-haspopup`). Os dois abrem no toque e moram no balão do `ui/Balao`
 * (no celular, um `Modal` transparente). Dados fictícios.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO, bordas: { bloco: 1 } }) }));
jest.mock('./Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const CURTO = 'Ficam só aqui: o app não manda lembrete.';
const LONGO = 'Simples: uma linha por exercício, com séries, repetições e descanso; a carga e o RIR, quando iguais em todas as séries.';

function montar(props: Partial<Parameters<typeof DicaDeTexto>[0]>): ReactTestRenderer {
  let raiz!: ReactTestRenderer;
  Renderer.act(() => { raiz = Renderer.create(<DicaDeTexto rotulo="Sobre os retornos" texto={CURTO} testID="balao" {...props} />); });
  return raiz;
}
const botao = (raiz: ReactTestRenderer): ReactTestInstance => raiz.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityRole === 'button')[0];
const balao = (raiz: ReactTestRenderer) => raiz.root.findAll((n) => n.props.testID === 'balao' && typeof n.type === 'string')[0];

describe('DicaDeTexto', () => {
  it('texto curto: dica, sem papel de diálogo; o toque abre o balão', () => {
    const raiz = montar({});
    expect(botao(raiz).props['aria-haspopup']).toBeUndefined();
    Renderer.act(() => botao(raiz).props.onPress());
    expect(balao(raiz).props.role).toBeUndefined();
  });

  it('texto longo: popover com o rótulo como título, aria-haspopup e a descrição mantida', () => {
    const raiz = montar({ texto: LONGO });
    expect(botao(raiz).props['aria-haspopup']).toBe('dialog');
    expect(botao(raiz).props.accessibilityHint).toBe(LONGO);
    Renderer.act(() => botao(raiz).props.onPress());
    expect(balao(raiz).props.role).toBe('dialog');
    expect(balao(raiz).props['aria-label']).toBe('Sobre os retornos');
    Renderer.act(() => botao(raiz).props.onPress());
    expect(balao(raiz)).toBeUndefined();
  });

  it('com título ou com quebra de linha também é popover; o título vale sobre o rótulo', () => {
    const comTitulo = montar({ titulo: 'Como fechar o período' });
    Renderer.act(() => botao(comTitulo).props.onPress());
    expect(balao(comTitulo).props['aria-label']).toBe('Como fechar o período');
    const comQuebra = montar({ texto: 'Ordem:\n1. Ler.' });
    expect(botao(comQuebra).props['aria-haspopup']).toBe('dialog');
  });

  it('o desenho do meio fica entre o título e o texto, só no popover', () => {
    const { Text } = require('react-native') as typeof import('react-native');
    const textos = (raiz: ReactTestRenderer) => balao(raiz).findAll((n) => n.type === ('Text' as never)).map((n) => n.children.join(''));
    const comBarra = montar({ titulo: 'Créditos', desenhoDoMeio: <Text>barra</Text> });
    Renderer.act(() => botao(comBarra).props.onPress());
    expect(textos(comBarra)).toEqual(['Créditos', 'barra', CURTO]);
    const dica = montar({ desenhoDoMeio: <Text>barra</Text> });
    Renderer.act(() => botao(dica).props.onPress());
    expect(textos(dica)).toEqual([CURTO]);
  });
});
