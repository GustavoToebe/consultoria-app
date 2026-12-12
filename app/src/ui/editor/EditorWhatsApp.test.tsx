/* eslint-disable @typescript-eslint/no-require-imports */
import { createRef } from 'react';
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { EditorWhatsApp, PreviaBalaoWhatsApp, type EditorInserivelHandle } from './EditorWhatsApp';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../Texto', () => ({
  Texto: ({ children, style, cor }: { children?: unknown; style?: unknown; cor?: string }) =>
    require('react').createElement(require('react-native').Text, { style, cor }, children),
}));
jest.mock('../Campo', () => ({
  MensagemDeErro: ({ erro }: { erro: string }) =>
    require('react').createElement(require('react-native').Text, { testID: 'erro-campo' }, erro),
}));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, modo: 'ESCURO', fatorTexto: 1 }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

describe('EditorWhatsApp e PreviaBalaoWhatsApp', () => {
  it('insere tag na posição do cursor via ref e aplica formatação na seleção', () => {
    const aoMudar = jest.fn();
    const ref = createRef<EditorInserivelHandle>();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<EditorWhatsApp ref={ref} valor="Olá mundo!" aoMudar={aoMudar} />);
    });

    const input = r.root.findByType(TextInput);
    act(() => {
      input.props.onSelectionChange({ nativeEvent: { selection: { start: 4, end: 9 } } });
    });

    const botaoNegrito = r.root.find((n) => n.props.accessibilityLabel === 'Negrito');
    act(() => {
      botaoNegrito.props.onPress();
    });
    expect(aoMudar).toHaveBeenCalledWith('Olá *mundo*!');

    aoMudar.mockClear();
    act(() => {
      input.props.onSelectionChange({ nativeEvent: { selection: { start: 4, end: 4 } } });
    });
    act(() => {
      ref.current?.inserirNoCursor('#PESSOA.PRIMEIRO_NOME# ');
    });
    expect(aoMudar).toHaveBeenCalledWith('Olá #PESSOA.PRIMEIRO_NOME# mundo!');
  });

  it('exibe contador 4.096 e erro quando excede o limite', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<EditorWhatsApp valor="12345" aoMudar={() => undefined} limite={4} />);
    });
    const textos = r.root.findAllByType(Text).map((n) => n.props.children);
    expect(textos).toContain('5 / 4');
    expect(r.root.findByProps({ testID: 'erro-campo' }).props.children).toContain('excede o limite');
  });

  it('tag desconhecida ganha a nota escrita (sem erro) e "Inserir tag" chama quem abre a lista', () => {
    const aoInserirTag = jest.fn();
    const tags = [{ codigo: '#PESSOA.NOME#', descricao: 'Nome' }];
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<EditorWhatsApp valor="Oi #PESSOA.NOME# e #X.Y#" aoMudar={() => undefined} tags={tags} aoInserirTag={aoInserirTag} />);
    });
    const textos = r.root.findAllByType(Text).map((n) => n.props.children);
    expect(textos).toContain('Tag desconhecida: não será trocada no envio (#X.Y#).');
    expect(r.root.findAllByProps({ testID: 'erro-campo' })).toHaveLength(0);
    act(() => {
      r.root.find((n) => n.props.accessibilityLabel === 'Inserir tag').props.onPress();
    });
    expect(aoInserirTag).toHaveBeenCalledTimes(1);
  });

  it('PreviaBalaoWhatsApp renderiza negrito, itálico, tachado e código em componentes nativos', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <PreviaBalaoWhatsApp textoRenderizado="Oi *Mariana*, _tudo_ ~errado~ ```ABC```" />,
      );
    });
    const todosTextos = r.root
      .findAllByType(Text)
      .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children ?? '')))
      .join(' ');
    expect(todosTextos).toContain('Mariana');
    expect(todosTextos).toContain('tudo');
    expect(todosTextos).toContain('errado');
    expect(todosTextos).toContain('ABC');
  });
});
