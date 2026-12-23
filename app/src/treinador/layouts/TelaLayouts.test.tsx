/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactElement, ReactNode } from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';

import type { CatalogoMetaWhatsAppResponse, LayoutDeEnvio } from '../../api/layouts';
import { GuardaDeSaida } from '../../ui/GuardaDeSaida';
import { EditorDeLayout } from './EditorDeLayout';
import { TelaLayouts } from './TelaLayouts';

const mockListarLayouts = jest.fn<Promise<LayoutDeEnvio[]>, [unknown?]>();
const mockCriarLayout = jest.fn<Promise<LayoutDeEnvio>, [unknown]>();
const mockAtualizarLayout = jest.fn<Promise<LayoutDeEnvio>, [string, unknown]>();
const mockObterLayout = jest.fn<Promise<LayoutDeEnvio>, [string]>();
const mockPode = jest.fn((_codigo: string) => true);
const mockDefinirPadrao = jest.fn<Promise<LayoutDeEnvio>, [string]>();
const mockExcluirLayout = jest.fn<Promise<void>, [string]>();
const mockListarTemplatesMeta = jest.fn<Promise<CatalogoMetaWhatsAppResponse>, []>();
const mockAvisar = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
  usePathname: () => '/treinador/layouts',
  useLocalSearchParams: () => ({}),
}));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ visivel, children }: { visivel: boolean; children?: ReactNode }) =>
    (visivel ? require('react').createElement(require('react-native').View, { testID: 'folha' }, children) : null),
}));
jest.mock('../../api/layouts', () => ({
  listarLayouts: (...args: [unknown?]) => mockListarLayouts(...args),
  criarLayout: (corpo: unknown) => mockCriarLayout(corpo),
  atualizarLayout: (id: string, corpo: unknown) => mockAtualizarLayout(id, corpo),
  obterLayout: (id: string) => mockObterLayout(id),
  definirLayoutPadrao: (id: string) => mockDefinirPadrao(id),
  excluirLayout: (id: string) => mockExcluirLayout(id),
  listarTemplatesMetaAprovados: () => mockListarTemplatesMeta(),
}));
jest.mock('../../sessao/SessaoProvider', () => ({
  useSessao: () => ({
    pode: (codigo: string) => mockPode(codigo),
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
  Botao: ({ rotulo, rotuloAcessivel, aoTocar, desabilitado }: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; desabilitado?: boolean }) => {
    const { createElement: h } = require('react');
    const { Pressable, Text } = require('react-native');
    return h(Pressable, { accessibilityRole: 'button', accessibilityLabel: rotuloAcessivel ?? rotulo, disabled: desabilitado, onPress: aoTocar }, h(Text, null, rotulo));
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
  Campo: ({ rotulo, rotuloAcessivel, valor, aoMudar, erro }: { rotulo: string; rotuloAcessivel?: string; valor: string; aoMudar: (t: string) => void; erro?: string | null }) => {
    const { createElement: h } = require('react');
    const { Text, TextInput, View } = require('react-native');
    return h(View, null, h(Text, null, rotulo), h(TextInput, { accessibilityLabel: rotuloAcessivel ?? rotulo, value: valor, onChangeText: aoMudar }), erro ? h(Text, null, erro) : null);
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
jest.mock('../../ui/Campos', () => ({
  Interruptor: ({ rotulo, valor, aoMudar }: { rotulo: string; valor: boolean; aoMudar: (v: boolean) => void }) =>
    require('react').createElement(require('react-native').Pressable, {
      accessibilityRole: 'switch',
      accessibilityLabel: rotulo,
      accessibilityState: { checked: valor },
      onPress: () => aoMudar(!valor),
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

// Desmontados no fim de cada teste: o atraso da busca (300 ms) não pode disparar depois que o teste acabou.
const montados: ReactTestRenderer[] = [];
const criar = (elemento: ReactElement) => {
  const r = Renderer.create(elemento);
  montados.push(r);
  return r;
};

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

/** Só os nós nativos (a busca por props acha também os componentes que os embrulham). */
const comRotulo = (r: ReactTestRenderer, rotulo: string) =>
  r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === rotulo);

const textos = (r: ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string').map((n) => String(n.props.children));

// O primeiro render carrega a árvore toda do editor; com a máquina ocupada passa dos 5 s padrão.
jest.setTimeout(30000);

describe('TelaLayouts e EditorDeLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPode.mockImplementation(() => true);
  });

  afterEach(() => {
    Renderer.act(() => {
      montados.splice(0).forEach((r) => r.unmount());
    });
  });

  it('lista layouts ativos na tabela e abre o editor ao clicar em Novo layout', async () => {
    mockListarLayouts.mockResolvedValue([LAYOUT_EXEMPLO]);
    let r!: ReactTestRenderer;
    await Renderer.act(async () => {
      r = criar(<TelaLayouts />);
    });
    expect(mockListarLayouts).toHaveBeenCalledWith({
      tipoLayout: null,
      tipoEnvio: null,
      ativo: true,
      busca: undefined,
    });
    expect(textos(r)).toEqual(expect.arrayContaining(['Layouts', 'Parabéns padrão', 'Padrão', 'Aniversário', 'WhatsApp', 'Ativo']));

    const botaoNovo = r.root.findByProps({ accessibilityLabel: 'Novo layout' });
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
      r = criar(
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
  it('sem alteração, Voltar sai direto; com alteração, pergunta "Sair sem salvar?" e só sai ao confirmar', async () => {
    mockListarLayouts.mockResolvedValue([LAYOUT_EXEMPLO]);
    let r!: ReactTestRenderer;
    await Renderer.act(async () => {
      r = criar(<GuardaDeSaida><TelaLayouts /></GuardaDeSaida>);
    });
    const tocar = async (rotulo: string) => {
      await Renderer.act(async () => {
        r.root.findByProps({ accessibilityLabel: rotulo }).props.onPress();
      });
    };

    await tocar('Novo layout');
    await tocar('Voltar');
    expect(textos(r)).not.toContain('Sair sem salvar?');
    expect(comRotulo(r, 'Nome do layout *')).toHaveLength(0);

    await tocar('Novo layout');
    await Renderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Nome do layout *' }).props.onChangeText('Lembrete');
    });
    await tocar('Voltar');
    expect(textos(r)).toContain('Sair sem salvar?');

    await tocar('Cancelar');
    expect(textos(r)).not.toContain('Sair sem salvar?');
    expect(r.root.findByProps({ accessibilityLabel: 'Nome do layout *' }).props.value).toBe('Lembrete');

    await tocar('Voltar');
    await tocar('Confirmar');
    expect(comRotulo(r, 'Nome do layout *')).toHaveLength(0);
    expect(textos(r)).toContain('Layouts');
  });

  it('WhatsApp Oficial some do Tipo de envio sem a permissão, salvo no layout que já é desse tipo', async () => {
    mockPode.mockImplementation((codigo) => codigo !== 'WHATSAPP_ALTERAR');
    let r!: ReactTestRenderer;
    await Renderer.act(async () => {
      r = criar(<EditorDeLayout inicial={null} aoVoltar={jest.fn()} aoSalvo={jest.fn()} />);
    });
    expect(comRotulo(r, 'Tipo de envio * -> WhatsApp')).toHaveLength(1);
    expect(comRotulo(r, 'Tipo de envio * -> WhatsApp Oficial')).toHaveLength(0);

    await Renderer.act(async () => {
      r = criar(<EditorDeLayout inicial={{ ...LAYOUT_EXEMPLO, tipoEnvio: 'WHATSAPP_OFICIAL' }} aoVoltar={jest.fn()} aoSalvo={jest.fn()} />);
    });
    expect(comRotulo(r, 'Tipo de envio * -> WhatsApp Oficial')).toHaveLength(1);
    expect(textos(r).join(' ')).not.toContain('WHATSAPP_ALTERAR');
    expect(mockListarTemplatesMeta).not.toHaveBeenCalled();
  });

  it('conflito ao salvar (409) mantém o texto digitado e oferece recarregar a versão atual', async () => {
    mockAtualizarLayout.mockRejectedValue({ status: 409, error: { codigo: 'CONFLITO_EDICAO', message: 'Conflito' } });
    mockObterLayout.mockResolvedValue({ ...LAYOUT_EXEMPLO, conteudo: 'Texto de outra pessoa', versao: 2 });
    const aoSalvo = jest.fn();
    let r!: ReactTestRenderer;
    await Renderer.act(async () => {
      r = criar(<EditorDeLayout inicial={LAYOUT_EXEMPLO} aoVoltar={jest.fn()} aoSalvo={aoSalvo} />);
    });
    await Renderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Nome do layout *' }).props.onChangeText('Parabéns novo');
    });
    await Renderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Salvar layout' }).props.onPress();
    });
    expect(aoSalvo).not.toHaveBeenCalled();
    expect(r.root.findByProps({ accessibilityLabel: 'Nome do layout *' }).props.value).toBe('Parabéns novo');
    expect(textos(r).join(' ')).toContain('Outra pessoa alterou este layout');

    await Renderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Recarregar versão atual' }).props.onPress();
    });
    expect(mockObterLayout).toHaveBeenCalledWith('lay-1');
    expect(r.root.findByProps({ accessibilityLabel: 'Nome do layout *' }).props.value).toBe('Parabéns padrão');
    expect(textos(r).join(' ')).not.toContain('Outra pessoa alterou este layout');

    mockAtualizarLayout.mockResolvedValue({ ...LAYOUT_EXEMPLO, versao: 3 });
    await Renderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Salvar layout' }).props.onPress();
    });
    // O salvar seguinte leva a versão recarregada, não a de quando o editor abriu.
    expect(mockAtualizarLayout).toHaveBeenLastCalledWith('lay-1', expect.objectContaining({ versao: 2 }));
    expect(aoSalvo).toHaveBeenCalled();
  });

  it('Padrão só aparece com o layout ativo; sem LAYOUT_ALTERAR a situação é só leitura', async () => {
    let r!: ReactTestRenderer;
    await Renderer.act(async () => {
      r = criar(<EditorDeLayout inicial={LAYOUT_EXEMPLO} aoVoltar={jest.fn()} aoSalvo={jest.fn()} />);
    });
    expect(comRotulo(r, 'Padrão')).toHaveLength(1);
    await Renderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Ativo' }).props.onPress();
    });
    expect(comRotulo(r, 'Padrão')).toHaveLength(0);

    mockPode.mockImplementation((codigo) => codigo !== 'LAYOUT_ALTERAR');
    await Renderer.act(async () => {
      r = criar(<EditorDeLayout inicial={LAYOUT_EXEMPLO} aoVoltar={jest.fn()} aoSalvo={jest.fn()} />);
    });
    expect(comRotulo(r, 'Ativo')).toHaveLength(0);
    expect(textos(r)).toEqual(expect.arrayContaining(['Situação', 'Ativo · padrão']));
  });

  it('erro ao recarregar com a lista na tela mantém a lista e mostra o aviso', async () => {
    const outro: LayoutDeEnvio = { ...LAYOUT_EXEMPLO, id: 'lay-2', nome: 'Parabéns curto', padrao: false };
    mockListarLayouts.mockResolvedValueOnce([LAYOUT_EXEMPLO, outro]).mockRejectedValueOnce(new Error('falhou'));
    mockDefinirPadrao.mockResolvedValue({ ...outro, padrao: true });
    let r!: ReactTestRenderer;
    await Renderer.act(async () => {
      r = criar(<TelaLayouts />);
    });
    await Renderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Tornar padrão Parabéns curto' }).props.onPress();
    });
    expect(mockListarLayouts).toHaveBeenCalledTimes(2);
    expect(textos(r)).toEqual(expect.arrayContaining(['Parabéns padrão', 'Parabéns curto']));
    expect(textos(r).join(' ')).toContain('Não foi possível atualizar a lista');
    expect(textos(r).join(' ')).not.toContain('Não foi possível carregar os layouts');
  });

  it('a busca só vai à API depois da pausa na digitação', async () => {
    jest.useFakeTimers();
    try {
      mockListarLayouts.mockResolvedValue([LAYOUT_EXEMPLO]);
      let r!: ReactTestRenderer;
      await Renderer.act(async () => {
        r = criar(<TelaLayouts />);
      });
      expect(mockListarLayouts).toHaveBeenCalledTimes(1);
      await Renderer.act(async () => {
        r.root.findByProps({ accessibilityLabel: 'Buscar por nome' }).props.onChangeText('Par');
      });
      await Renderer.act(async () => {
        r.root.findByProps({ accessibilityLabel: 'Buscar por nome' }).props.onChangeText('Parab');
      });
      expect(mockListarLayouts).toHaveBeenCalledTimes(1);
      await Renderer.act(async () => {
        jest.advanceTimersByTime(300);
      });
      expect(mockListarLayouts).toHaveBeenCalledTimes(2);
      expect(mockListarLayouts).toHaveBeenLastCalledWith(expect.objectContaining({ busca: 'Parab' }));
    } finally {
      jest.useRealTimers();
    }
  });
});
