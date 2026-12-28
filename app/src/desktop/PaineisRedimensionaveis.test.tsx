/* eslint-disable @typescript-eslint/no-require-imports */
import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PaineisRedimensionaveis } from './PaineisRedimensionaveis';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({
    cores: require('../tema/tokens').ESCURO,
    bordas: { bloco: 1, item: 1 },
    fatorTexto: 1,
  }),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

function renderizar(elemento: React.ReactElement): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(elemento);
  });
  return r;
}

describe('desktop/PaineisRedimensionaveis', () => {
  it('renderiza layout de 2 painéis com 1 divisor quando largura é suficiente', () => {
    const r = renderizar(
      <PaineisRedimensionaveis
        larguraContainer={1280}
        esquerdo={<Text>Lista</Text>}
        principal={<Text>Editor</Text>}
      />,
    );

    expect(r.root.findAllByProps({ testID: 'painel-esquerdo' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'painel-principal' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'divisor-esquerdo' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'painel-direito' })).toHaveLength(0);
    expect(r.root.findAllByProps({ testID: 'divisor-direito' })).toHaveLength(0);
    expect(r.root.findAllByProps({ testID: 'paineis-modo-compacto' })).toHaveLength(0);
  });

  it('renderiza layout de 3 painéis com 2 divisores quando painel direito é fornecido', () => {
    const r = renderizar(
      <PaineisRedimensionaveis
        larguraContainer={1440}
        esquerdo={<Text>Menu</Text>}
        principal={<Text>Conteúdo</Text>}
        direito={<Text>Inspetor</Text>}
      />,
    );

    expect(r.root.findAllByProps({ testID: 'painel-esquerdo' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'painel-principal' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'painel-direito' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'divisor-esquerdo' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'divisor-direito' }).length).toBeGreaterThan(0);
  });

  it('permite recolher e expandir o painel esquerdo e o painel direito', () => {
    const r = renderizar(
      <PaineisRedimensionaveis
        larguraContainer={1440}
        larguraInicialEsquerdo={280}
        larguraInicialDireito={320}
        esquerdo={<Text>Esquerdo</Text>}
        principal={<Text>Principal</Text>}
        direito={<Text>Direito</Text>}
      />,
    );

    const painelEsquerdoInicial = r.root.find(
      (n) => typeof n.type === 'string' && n.props.testID === 'painel-esquerdo',
    );
    expect(StyleSheet.flatten(painelEsquerdoInicial.props.style).width).toBe(280);

    const botaoRecolherEsq = r.root.find((n) => n.props.testID === 'botao-recolher-esquerdo');
    act(() => {
      botaoRecolherEsq.props.onPress();
    });

    const painelEsquerdoRecolhido = r.root.find(
      (n) => typeof n.type === 'string' && n.props.testID === 'painel-esquerdo',
    );
    expect(StyleSheet.flatten(painelEsquerdoRecolhido.props.style).width).toBe(36);

    const botaoExpandirEsq = r.root.find((n) => n.props.testID === 'botao-expandir-esquerdo');
    act(() => {
      botaoExpandirEsq.props.onPress();
    });

    const painelEsquerdoReaberto = r.root.find(
      (n) => typeof n.type === 'string' && n.props.testID === 'painel-esquerdo',
    );
    expect(StyleSheet.flatten(painelEsquerdoReaberto.props.style).width).toBe(280);

    const botaoRecolherDir = r.root.find((n) => n.props.testID === 'botao-recolher-direito');
    act(() => {
      botaoRecolherDir.props.onPress();
    });

    const painelDireitoRecolhido = r.root.find(
      (n) => typeof n.type === 'string' && n.props.testID === 'painel-direito',
    );
    expect(StyleSheet.flatten(painelDireitoRecolhido.props.style).width).toBe(36);
  });

  it('ativa fallback responsivo em largura estreita (ex.: zoom 200% ou tela compacta)', () => {
    const r = renderizar(
      <PaineisRedimensionaveis
        larguraContainer={520}
        larguraMinEsquerdo={200}
        larguraMinPrincipal={380}
        esquerdo={<Text>Esquerdo</Text>}
        principal={<Text>Principal</Text>}
      />,
    );

    expect(r.root.findAllByProps({ testID: 'paineis-modo-compacto' }).length).toBeGreaterThan(0);
    expect(r.root.findAllByProps({ testID: 'divisor-esquerdo' })).toHaveLength(0);
  });
});
