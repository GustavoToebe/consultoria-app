/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';

import type { CatalogoMetaWhatsAppResponse, LayoutDeEnvio } from '../../api/layouts';
import { EditorDeLayout } from './EditorDeLayout';
import { TelaLayouts } from './TelaLayouts';

const mockListarLayouts = jest.fn<Promise<LayoutDeEnvio[]>, [unknown?]>();
const mockCriarLayout = jest.fn<Promise<LayoutDeEnvio>, [unknown]>();
const mockDefinirPadrao = jest.fn<Promise<LayoutDeEnvio>, [string]>();
const mockExcluirLayout = jest.fn<Promise<void>, [string]>();
const mockListarTemplatesMeta = jest.fn<Promise<CatalogoMetaWhatsAppResponse>, []>();
const mockAvisar = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock('../../api/layouts', () => ({
  listarLayouts: (...args: [unknown?]) => mockListarLayouts(...args),
  criarLayout: (corpo: unknown) => mockCriarLayout(corpo),
  atualizarLayout: jest.fn(),
  definirLayoutPadrao: (id: string) => mockDefinirPadrao(id),
  excluirLayout: (id: string) => mockExcluirLayout(id),
  listarTemplatesMetaAprovados: () => mockListarTemplatesMeta(),
}));
jest.mock('../../sessao/SessaoProvider', () => ({
  useSessao: () => ({
    pode: () => true,
    marca: { nome: 'Consultoria Teste' },
  }),
}));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 2, item: 2 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/Esqueleto', () => ({
  Esqueleto: ({ texto }: { texto?: string }) => require('react').createElement(require('react-native').Text, null, texto ?? 'Carregando'),
}));
jest.mock('../../ui/Tela', () => ({
  Tela: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, null, children),
}));
jest.mock('../../ui/Cabecalho', () => ({
  Cabecalho: ({ titulo, subtitulo, acoes }: { titulo?: string; subtitulo?: string; acoes?: ReactNode }) => {
    const { createElement: h } = require('react');
    const { Text, View } = require('react-native');
    return h(View, null, titulo ? h(Text, null, titulo) : null, subtitulo ? h(Text, null, subtitulo) : null, acoes);
  },
}));
jest.mock('../../ui/Cartao', () => ({
  Cartao: ({ titulo, children }: { titulo?: string; children?: ReactNode }) => {
    const { createElement: h } = require('react');
    const { Text, View } = require('react-native');
    return h(View, null, titulo ? h(Text, null, titulo) : null, children);
  },
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Selo', () => ({
  Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean }) => {
    const { createElement: h } = require('react');
    const { Pressable, Text } = require('react-native');
    return h(Pressable, { accessibilityRole: 'button', accessibilityLabel: rotulo, disabled: desabilitado, onPress: aoTocar }, h(Text, null, rotulo));
  },
}));
jest.mock('../../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, aoTocar, desabilitado }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean }) => {
    const { createElement: h } = require('react');
    const { Pressable, Text } = require('react-native');
    return h(Pressable, { accessibilityRole: 'button', accessibilityLabel: rotulo, disabled: desabilitado, onPress: aoTocar }, h(Text, null, rotulo));
  },
}));
jest.mock('../../ui/Campo', () => ({
  Campo: ({ rotulo, valor, aoMudar, erro }: { rotulo: string; valor: string; aoMudar: (t: string) => void; erro?: string | null }) => {
    const { createElement: h } = require('react');
    const { Text, TextInput, View } = require('react-native');
    return h(View, null, h(Text, null, rotulo), h(TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar }), erro ? h(Text, null, erro) : null);
  },
  MensagemDeErro: ({ erro }: { erro?: string | null }) => (erro ? require('react').createElement(require('react-native').Text, null, erro) : null),
}));
jest.mock('../../ui/CampoLeitura', () => ({
  CampoLeitura: ({ rotulo, valor }: { rotulo: string; valor: string }) => {
    const { createElement: h } = require('react');
    const { Text, View } = require('react-native');
    return h(View, null, h(Text, null, rotulo), h(Text, null, valor));
  },
}));
jest.mock('../../ui/EscolhaEmFolha', () => ({
  EscolhaEmFolha: ({ rotulo, valor, opcoes, aoMudar }: { rotulo: string; valor: unknown; opcoes: { valor: unknown; rotulo: string }[]; aoMudar: (v: unknown) => void }) => {
    const { createElement: h } = require('react');
    const { Pressable, Text, View } = require('react-native');
    return h(
      View,
      { testID: `escolha-${rotulo}` },
      h(Text, null, `${rotulo}: ${String(valor)}`),
      ...opcoes.map((o) =>
        h(Pressable, { key: String(o.valor), accessibilityRole: 'button', accessibilityLabel: `${rotulo} -> ${o.rotulo}`, onPress: () => aoMudar(o.valor) }, h(Text, null, o.rotulo)),
      ),
    );
  },
}));
jest.mock('../../components/ui/switch', () => ({
  Switch: ({ checked, onCheckedChange, accessibilityLabel }: { checked?: boolean; onCheckedChange?: (v: boolean) => void; accessibilityLabel?: string }) =>
    require('react').createElement(require('react-native').Pressable, {
      accessibilityRole: 'switch',
      accessibilityLabel,
      onPress: () => onCheckedChange?.(!checked),
    }),
}));
jest.mock('../../ui/PainelConfirmacao', () => ({
  PainelConfirmacao: ({ visivel, titulo, aoConfirmar, aoCancelar, acaoPrincipal }: { visivel: boolean; titulo: string; aoConfirmar: () => void; aoCancelar: () => void; acaoPrincipal?: { rotulo: string; aoTocar: () => void } }) => {
    if (!visivel) return null;
    const { createElement: h } = require('react');
    const { Pressable, Text, View } = require('react-native');
    return h(
      View,
      { testID: 'painel-confirmacao' },
      h(Text, null, titulo),
      h(Pressable, { accessibilityLabel: 'Confirmar', onPress: aoConfirmar }),
      acaoPrincipal ? h(Pressable, { accessibilityLabel: acaoPrincipal.rotulo, onPress: acaoPrincipal.aoTocar }) : null,
      h(Pressable, { accessibilityLabel: 'Cancelar', onPress: aoCancelar }),
    );
  },
}));
jest.mock('../../ui/Tabela', () => ({
  Tabela: ({ linhas, colunas }: { linhas: LayoutDeEnvio[]; colunas: { chave: string; render: (l: LayoutDeEnvio) => ReactNode }[] }) => {
    const { createElement: h } = require('react');
    const { View } = require('react-native');
    return h(View, { testID: 'tabela-layouts' }, linhas.map((l) => h(View, { key: l.id }, colunas.map((c) => h(View, { key: c.chave }, c.render(l))))));
  },
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const LAYOUT_EXEMPLO: LayoutDeEnvio = {
  id: 'lay-1',
  nome: 'Parabéns padrão',
  tipoLayout: 'ANIVERSARIO',
  tipoEnvio: 'WHATSAPP',
  assunto: null,
  conteudo: 'Feliz aniversário, #PESSOA.PRIMEIRO_NOME#!',
  metaModeloNome: null,
  metaModeloIdioma: null,
  metaVariaveis: [],
  ativo: true,
  padrao: true,
  versao: 1,
  atualizadoEm: '2026-12-08T10:00:00Z',
};

const textos = (r: ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string').map((n) => String(n.props.children));

describe('TelaLayouts e EditorDeLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lista layouts ativos na tabela e abre o editor ao clicar em + Novo layout', async () => {
    mockListarLayouts.mockResolvedValue([LAYOUT_EXEMPLO]);
    let r!: ReactTestRenderer;
    await Renderer.act(async () => {
      r = Renderer.create(<TelaLayouts />);
    });
    expect(mockListarLayouts).toHaveBeenCalledWith({
      tipoLayout: null,
      tipoEnvio: null,
      ativo: true,
      busca: undefined,
    });
    expect(textos(r)).toEqual(expect.arrayContaining(['Layouts', 'Parabéns padrão', 'Padrão', 'Aniversário', 'WhatsApp', 'Ativo']));

    const botaoNovo = r.root.findByProps({ accessibilityLabel: '+ Novo layout' });
    await Renderer.act(async () => {
      botaoNovo.props.onPress();
    });
    expect(textos(r)).toContain('Novo layout');
  });

  it('EditorDeLayout no WhatsApp Oficial carrega templates da Meta e preenche próxima variável vazia ao clicar na tag', async () => {
    mockListarTemplatesMeta.mockResolvedValue({
      whatsappHabilitado: true,
      conectado: true,
      phoneNumberId: '123',
      numeroExibicao: '+55 11 99999-0000',
      nomeVerificado: 'Consultoria Teste',
      metaIndisponivel: false,
      templates: [
        {
          nome: 'boas_vindas_v1',
          idioma: 'pt_BR',
          categoria: 'UTILITY',
          cabecalho: 'Bem-vindo!',
          corpo: 'Olá {{1}}, seja bem-vindo à {{2}}!',
          rodape: 'Equipe',
          quantidadeVariaveis: 2,
        },
      ],
    });

    let r!: ReactTestRenderer;
    await Renderer.act(async () => {
      r = Renderer.create(
        <EditorDeLayout
          inicial={{ ...LAYOUT_EXEMPLO, tipoEnvio: 'WHATSAPP_OFICIAL', conteudo: '' }}
          aoVoltar={jest.fn()}
          aoSalvo={jest.fn()}
        />,
      );
    });

    expect(mockListarTemplatesMeta).toHaveBeenCalledTimes(1);
    expect(textos(r)).toContain('Consultoria Teste · +55 11 99999-0000');

    const escolherTemplate = r.root.findByProps({ accessibilityLabel: 'Template aprovado * -> boas_vindas_v1 (pt_BR)' });
    await Renderer.act(async () => {
      escolherTemplate.props.onPress();
    });

    const tagNome = r.root.findByProps({ accessibilityLabel: 'Inserir tag #PESSOA.PRIMEIRO_NOME#: Primeiro nome da pessoa' });
    const tagConsultoria = r.root.findByProps({ accessibilityLabel: 'Inserir tag #CONSULTORIA.NOME#: Nome da consultoria' });
    await Renderer.act(async () => {
      tagNome.props.onPress();
    });
    await Renderer.act(async () => {
      tagConsultoria.props.onPress();
    });

    expect(textos(r)).toContain('Olá #PESSOA.PRIMEIRO_NOME#, seja bem-vindo à #CONSULTORIA.NOME#!');
  });
});
