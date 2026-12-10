/* eslint-disable @typescript-eslint/no-require-imports */
import { createRef } from 'react';
import { TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
  EditorDocumentoRico,
  PreviaFolhaDocumento,
  sanitizarHtmlEditor,
  type EditorInserivelHandle,
} from './EditorDocumentoRico';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../Texto', () => ({
  Texto: ({ children, style, cor }: { children?: unknown; style?: unknown; cor?: string }) =>
    require('react').createElement(require('react-native').Text, { style, cor }, children),
}));
jest.mock('../Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(
      require('react-native').Pressable,
      { accessibilityRole: 'button', accessibilityLabel: rotulo, onPress: aoTocar },
      require('react').createElement(require('react-native').Text, null, rotulo),
    ),
}));
jest.mock('../Campo', () => ({
  MensagemDeErro: ({ erro }: { erro: string }) =>
    require('react').createElement(require('react-native').Text, { testID: 'erro-campo' }, erro),
  Campo: ({ rotulo, rotuloAcessivel, valor, aoMudar, erro }: { rotulo: string; rotuloAcessivel?: string; valor: string; aoMudar: (t: string) => void; erro?: string | null }) =>
    require('react').createElement(
      require('react-native').View,
      null,
      require('react').createElement(require('react-native').TextInput, { accessibilityLabel: rotuloAcessivel ?? rotulo, value: valor, onChangeText: aoMudar }),
      erro ? require('react').createElement(require('react-native').Text, { testID: 'erro-campo' }, erro) : null,
    ),
}));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, modo: 'CLARO', fatorTexto: 1 }),
}));

function extrairTexto(no: unknown): string {
  if (typeof no === 'string' || typeof no === 'number') return String(no);
  if (Array.isArray(no)) return no.map(extrairTexto).join(' ');
  if (no && typeof no === 'object' && 'children' in no) {
    return extrairTexto((no as { children?: unknown }).children);
  }
  return '';
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

describe('EditorDocumentoRico e PreviaFolhaDocumento', () => {
  it('aplica negrito na seleção e insere tag no cursor via ref', () => {
    const aoMudar = jest.fn();
    const ref = createRef<EditorInserivelHandle>();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<EditorDocumentoRico ref={ref} valor="<p>Olá mundo</p>" aoMudar={aoMudar} />);
    });

    const input = r.root.findByType(TextInput);
    act(() => {
      input.props.onSelectionChange({ nativeEvent: { selection: { start: 7, end: 12 } } });
    });

    const botaoNegrito = r.root.find((n) => n.props.accessibilityLabel === 'Negrito');
    act(() => {
      botaoNegrito.props.onPress();
    });
    expect(aoMudar).toHaveBeenCalledWith('<p>Olá <strong>mundo</strong></p>');

    aoMudar.mockClear();
    act(() => {
      input.props.onSelectionChange({ nativeEvent: { selection: { start: 7, end: 7 } } });
    });
    act(() => {
      ref.current?.inserirNoCursor('#ALUNO.NOME# ');
    });
    expect(aoMudar).toHaveBeenCalledWith('<p>Olá #ALUNO.NOME# mundo</p>');
  });

  it('mostra painel inline de link apenas quando permitirLinks=true e valida https://', () => {
    const aoMudar = jest.fn();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<EditorDocumentoRico valor="" aoMudar={aoMudar} permitirLinks={false} />);
    });
    expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Inserir link https')).toHaveLength(0);

    act(() => {
      r = create(<EditorDocumentoRico valor="Acesse: " aoMudar={aoMudar} permitirLinks />);
    });
    const botaoLink = r.root.find((n) => n.props.accessibilityLabel === 'Inserir link https');
    act(() => {
      botaoLink.props.onPress();
    });

    const campoUrl = r.root.find((n) => n.props.accessibilityLabel === 'Endereço do link https');
    const campoTexto = r.root.find((n) => n.props.accessibilityLabel === 'Texto do link');
    const confirmar = r.root.find((n) => n.props.accessibilityLabel === 'Inserir link');

    act(() => {
      campoUrl.props.onChangeText('javascript:alert(1)');
    });
    act(() => {
      confirmar.props.onPress();
    });
    expect(aoMudar).not.toHaveBeenCalled();
    expect(r.root.findByProps({ testID: 'erro-campo' }).props.children).toContain('https://');

    act(() => {
      campoUrl.props.onChangeText('https://overtraining.app');
      campoTexto.props.onChangeText('Abrir app');
    });
    act(() => {
      confirmar.props.onPress();
    });
    expect(aoMudar).toHaveBeenCalledWith(
      'Acesse: <a href="https://overtraining.app" rel="noopener noreferrer">Abrir app</a>',
    );
  });

  it('PreviaFolhaDocumento renderiza HTML sanitizado sem executar script e suporta texto legado', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <PreviaFolhaDocumento
          titulo="Prévia"
          consultoriaNome="Saraiva Team"
          assuntoEmail="Bem-vindo"
          conteudo='<h1>Contrato</h1><script>alert("xss")</script><p>Olá <strong>Mariana</strong>!</p><ol><li>Item 1</li></ol>'
        />,
      );
    });

    const textoTodo = extrairTexto(r.toJSON());
    expect(textoTodo).toContain('Saraiva Team');
    expect(textoTodo).toContain('Contrato');
    expect(textoTodo).toContain('Mariana');
    expect(textoTodo).toContain('Item 1');
    expect(textoTodo).not.toContain('alert("xss")');

    // Texto legado (**negrito** e __sublinhado__)
    act(() => {
      r = create(<PreviaFolhaDocumento conteudo="Olá **Mariana** __Silva__" />);
    });
    const textoLegado = extrairTexto(r.toJSON());
    expect(textoLegado).toContain('Mariana');
    expect(textoLegado).toContain('Silva');
  });

  it('sanitizarHtmlEditor bloqueia XSS (javascript:, svg onload, details ontoggle e reconstrução aninhada)', () => {
    expect(sanitizarHtmlEditor('<a href="javascript:alert(1)">Clique</a>', true)).not.toContain('javascript:');
    expect(sanitizarHtmlEditor('<a href="javascript:alert(1)">Clique</a>', true)).not.toContain('<a');
    expect(sanitizarHtmlEditor('<a href="https://overtraining.app/plano" onclick="alert(1)">Abrir</a>', true)).toBe(
      '<a href="https://overtraining.app/plano" rel="noopener noreferrer">Abrir</a>',
    );
    expect(sanitizarHtmlEditor('<a href="https://overtraining.app/plano">Abrir</a>', false)).toBe('Abrir');
    expect(sanitizarHtmlEditor('<svg onload=alert(1)><script>alert(2)</script></svg><p data-align="center" onclick="x()">Ok</p>', true)).toBe(
      '<p data-align="center">Ok</p>',
    );
    expect(sanitizarHtmlEditor('<details open ontoggle="alert(1)">Oi</details>', true)).toBe('Oi');
    const aninhado = sanitizarHtmlEditor('<i><img src=x>mg src=x onerror=alert(1)></i>', true);
    expect(aninhado).not.toContain('<img');
    expect(aninhado).not.toContain('<script');
    const scriptAninhado = sanitizarHtmlEditor('<scr<x>ipt>alert(1)</scr<x>ipt>', true);
    expect(scriptAninhado).not.toContain('<script');
  });

  it('sanitizarHtmlEditor mantém as linhas do Enter (`<div>`) e limpa o HTML colado do Word', () => {
    expect(sanitizarHtmlEditor('Linha 1<div>Linha 2</div><div><br></div>', false)).toBe('Linha 1<p>Linha 2</p><p><br></p>');
    const doWord =
      '<html><head><meta charset="utf-8"><title>Doc</title><!--[if gte mso 9]><xml><o:OfficeDocumentSettings>Normal 0</o:OfficeDocumentSettings></xml><![endif]--><style>p.MsoNormal{margin:0}</style></head>' +
      '<body><!--StartFragment--><p class="MsoNormal"><span style="font-family:Calibri">Cláusula <b>primeira</b></span><o:p></o:p></p>' +
      '<p class=MsoNormal><span lang=PT-BR>Segunda linha</span></p><!--EndFragment--></body></html>';
    expect(sanitizarHtmlEditor(doWord, false)).toBe('<p>Cláusula <b>primeira</b></p><p>Segunda linha</p>');
  });
});
