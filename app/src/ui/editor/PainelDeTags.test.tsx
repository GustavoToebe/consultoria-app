/* eslint-disable @typescript-eslint/no-require-imports */
import { StyleSheet, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { TagLayout } from '../../dominio/tagsDeLayout';
import { ALVO_TOQUE } from '../../tema/tokens';
import { PainelDeTags } from './PainelDeTags';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../Texto', () => ({
  Texto: ({ children }: { children?: unknown }) =>
    require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../Campo', () => ({
  Campo: ({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (t: string) => void }) =>
    require('react').createElement(require('react-native').TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar }),
}));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1 }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const TAGS: TagLayout[] = [
  { codigo: '#PESSOA.NOME#', descricao: 'Nome completo da pessoa', grupo: 'Pessoa' },
  { codigo: '#COBRANCA.VALOR#', descricao: 'Valor da cobrança', grupo: 'Cobrança' },
  { codigo: '#CONSULTORIA.NOME#', descricao: 'Nome da consultoria', grupo: 'Consultoria' },
];

describe('PainelDeTags', () => {
  it('agrupa por grupo, mantém alvo mínimo de toque de 44px e dispara aoEscolher ao clicar', () => {
    const aoEscolher = jest.fn();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<PainelDeTags tags={TAGS} aoEscolher={aoEscolher} />);
    });

    const botoes = r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
    expect(botoes).toHaveLength(3);

    const estilo = StyleSheet.flatten(
      typeof botoes[0].props.style === 'function' ? botoes[0].props.style({ pressed: false }) : botoes[0].props.style,
    ) as { minHeight?: number };
    expect(estilo.minHeight).toBeGreaterThanOrEqual(ALVO_TOQUE);

    act(() => {
      botoes[1].props.onPress();
    });
    expect(aoEscolher).toHaveBeenCalledWith('#COBRANCA.VALOR#');
  });

  it('filtra tags sem diferenciar acento ou caixa', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<PainelDeTags tags={TAGS} aoEscolher={() => undefined} />);
    });

    const busca = r.root.findByType(TextInput);
    act(() => {
      busca.props.onChangeText('COBRANCA');
    });

    const botoes = r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
    expect(botoes).toHaveLength(1);
    expect(botoes[0].props.accessibilityLabel).toContain('#COBRANCA.VALOR#');
  });

  it('variante coluna: cada grupo abre e fecha pelo cabeçalho; com filtro, os grupos ficam abertos', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<PainelDeTags tags={TAGS} aoEscolher={() => undefined} variante="coluna" />);
    });
    const tags = () => r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).startsWith('Inserir tag'));
    const cabecalho = () => r.root.find((n) => n.props.accessibilityLabel === 'Pessoa, 1 tag' && typeof n.props.onPress === 'function');
    expect(tags()).toHaveLength(3);
    expect(cabecalho().props.accessibilityState).toEqual({ expanded: true });

    act(() => cabecalho().props.onPress());
    expect(cabecalho().props.accessibilityState).toEqual({ expanded: false });
    expect(tags().map((t) => t.props.accessibilityLabel)).not.toContain('Inserir tag #PESSOA.NOME#: Nome completo da pessoa');

    act(() => r.root.findByType(TextInput).props.onChangeText('nome'));
    expect(tags().map((t) => t.props.accessibilityLabel)).toContain('Inserir tag #PESSOA.NOME#: Nome completo da pessoa');
  });
});
