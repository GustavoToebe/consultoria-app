/* eslint-disable @typescript-eslint/no-require-imports */
import { Platform, ScrollView, StyleSheet, Text, type ViewStyle } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { arrastoDaFaixa, FaixaRolavel } from './FaixaRolavel';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, preferencias: {} }) }));
jest.mock('./useMovimentoReduzido', () => ({ useMovimentoReduzido: () => false }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** As setas são só da web: a plataforma vale durante o teste e volta ao fim. */
function naPlataforma(os: 'web' | 'ios') {
  const original = Platform.OS;
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
  return () => Object.defineProperty(Platform, 'OS', { get: () => original, configurable: true });
}

function montar(estiloDaRolagem?: ViewStyle) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<FaixaRolavel estiloDaRolagem={estiloDaRolagem}><Text>Treino</Text><Text>Dieta</Text><Text>Suplementos</Text></FaixaRolavel>); });
  const rolagem = r.root.findByType(ScrollView);
  return {
    medir: (visivel: number, total: number) => act(() => {
      rolagem.props.onLayout({ nativeEvent: { layout: { width: visivel, height: 44, x: 0, y: 0 } } });
      rolagem.props.onContentSizeChange(total, 44);
    }),
    rolar: (x: number) => act(() => rolagem.props.onScroll({ nativeEvent: { contentOffset: { x, y: 0 } } })),
    estiloDe: (id: string) => StyleSheet.flatten<ViewStyle>(r.root.findAll((n) => n.props.testID === id)[0].props.style),
    setas: () => ['esquerda', 'direita'].filter((lado) => r.root.findAll((n) => n.props.testID === `seta-${lado}`).length > 0),
  };
}

describe('FaixaRolavel: setas só do lado com conteúdo escondido', () => {
  it('web: cabe → sem seta; no começo só a direita; no meio as duas; no fim só a esquerda', () => {
    const voltar = naPlataforma('web');
    const faixa = montar();
    faixa.medir(300, 300);
    expect(faixa.setas()).toEqual([]);
    faixa.medir(300, 600);
    expect(faixa.setas()).toEqual(['direita']);
    faixa.rolar(150);
    expect(faixa.setas()).toEqual(['esquerda', 'direita']);
    faixa.rolar(300);
    expect(faixa.setas()).toEqual(['esquerda']);
    voltar();
  });

  it('nativo: sem setas (o dedo arrasta), só o esmaecido', () => {
    const voltar = naPlataforma('ios');
    const faixa = montar();
    faixa.medir(300, 600);
    faixa.rolar(150);
    expect(faixa.setas()).toEqual([]);
    voltar();
  });
});

it('com a rolagem de margem negativa (Abas), a seta e o esmaecido vão até a borda dela, sem letra à mostra ao lado', () => {
  for (const [os, peca] of [['web', 'seta'], ['ios', 'esmaecido']] as const) {
    const voltar = naPlataforma(os);
    for (const [estilo, borda] of [[{ marginHorizontal: -4 }, -4], [{ margin: -4 }, -4], [undefined, 0]] as const) {
      const faixa = montar(estilo);
      faixa.medir(300, 600);
      faixa.rolar(150);
      expect([faixa.estiloDe(`${peca}-esquerda`).left, faixa.estiloDe(`${peca}-direita`).right]).toEqual([borda, borda]);
    }
    voltar();
  }
});

describe('FaixaRolavel: arrastar vs clicar', () => {
  const alvo = (scrollWidth = 600, clientWidth = 300) => ({ scrollLeft: 0, scrollWidth, clientWidth });

  it('mexer menos que o limiar é clique: a faixa não anda e o clique passa', () => {
    const no = alvo();
    const gesto = arrastoDaFaixa(no);
    gesto.pressionar(100);
    expect(gesto.mover(96)).toBe(false);
    expect(no.scrollLeft).toBe(0);
    expect(gesto.soltar()).toBe(false);
  });

  it('passar do limiar é arrasto: a faixa acompanha o ponteiro (sem passar das pontas) e o clique ao soltar é engolido', () => {
    const no = alvo();
    const gesto = arrastoDaFaixa(no);
    gesto.pressionar(200);
    expect(gesto.mover(150)).toBe(true);
    expect(no.scrollLeft).toBe(50);
    gesto.mover(-400);
    expect(no.scrollLeft).toBe(300);
    expect(gesto.soltar()).toBe(true);
    // O gesto seguinte começa do zero: um clique depois do arrasto volta a passar.
    gesto.pressionar(10);
    expect(gesto.soltar()).toBe(false);
  });

  it('faixa que cabe não arrasta: o gesto longo continua clique', () => {
    const no = alvo(300, 300);
    const gesto = arrastoDaFaixa(no);
    gesto.pressionar(200);
    expect(gesto.mover(100)).toBe(false);
    expect(gesto.soltar()).toBe(false);
  });
});
