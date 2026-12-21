/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactTestRenderer } from 'react-test-renderer';

import { DicaDeTexto } from './DicaDeTexto';

/** O balão do ⓘ abre embaixo; com o ⓘ na metade de baixo da janela (a barra fixa do "Próximo") abre em cima. */
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, bordas: { bloco: 1 } }),
}));
jest.mock('./Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./usoWeb', () => ({ useCliqueFora: () => undefined }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
jest.spyOn(RN, 'useWindowDimensions').mockImplementation(() => ({ width: 390, height: 800, scale: 1, fontScale: 1 }));

const { act, create } = Renderer;

/** Abre o ⓘ com a âncora na altura `y` da janela e devolve o estilo do balão (o único filho absoluto). */
function abrirEm(y: number) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<DicaDeTexto rotulo="Ver nome completo" texto="Nome completo do exercício" />); });
  const doBotao = r.root.findAll((n) => n.props.accessibilityLabel === 'Ver nome completo');
  for (const n of doBotao.filter((x) => x.instance && typeof x.instance.measureInWindow === 'function')) {
    n.instance.measureInWindow = (f: (x: number, y: number, w: number, h: number) => void) => f(300, y, 44, 44);
  }
  act(() => doBotao.find((x) => typeof x.props.onPress === 'function')!.props.onPress());
  const balao = r.root.findAll((n) => typeof n.type === 'string' && RN.StyleSheet.flatten(n.props.style)?.position === 'absolute')[0];
  return RN.StyleSheet.flatten(balao.props.style);
}

describe('DicaDeTexto', () => {
  it('abre embaixo do ⓘ quando ele está na metade de cima', () => {
    const estilo = abrirEm(100);
    expect(estilo.top).toBe(44);
    expect(estilo.bottom).toBeUndefined();
  });

  it('abre em cima do ⓘ quando ele está na metade de baixo (barra fixa)', () => {
    const estilo = abrirEm(740);
    expect(estilo.bottom).toBe(44);
    expect(estilo.top).toBeUndefined();
  });
});
