/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import LayoutAluno from '../../app/aluno/_layout';
import EntrarAluno from '../../app/(entrada)/aluno/entrar';
import EntrarTreinador from '../../app/(entrada)/treinador/entrar';
import Entrar from '../../app/entrar';
import Inicio from '../../app/index';

let mockEhDesktop = false;
let mockSituacao: 'carregando' | 'anonimo' | 'autenticado' = 'autenticado';
let mockUsuario: { id: string; papel: 'ALUNO' | 'TREINADOR' } | null = {
  id: 'aluno-1',
  papel: 'ALUNO',
};
const mockSair = jest.fn();
const mockRouterReplace = jest.fn();
const mockRouterPush = jest.fn();

const mockMontouAlunoProvider = jest.fn();
const mockMontouFinanceiroAluno = jest.fn();
const mockMontouCompromissosAluno = jest.fn();
const mockMontouContratosAluno = jest.fn();
const mockMontouSincronizarPush = jest.fn();
const mockMontouTreinoEmAndamento = jest.fn();
const mockMontouProvedorDesktop = jest.fn();

jest.mock('../../plataforma/ambiente', () => ({
  ehDesktop: () => mockEhDesktop,
  sistemaDesktop: () => 'windows',
  emAmbienteDesktopOuFlag: () => mockEhDesktop,
}));

jest.mock('expo-router', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return {
    Redirect: ({ href }: { href: string }) =>
      React.createElement(RNText, { testID: 'redirect-destino' }, href),
    Slot: () => React.createElement(RNText, { testID: 'slot-aluno' }, 'slot-aluno'),
    usePathname: () => '/aluno',
    router: {
      replace: (...args: unknown[]) => mockRouterReplace(...args),
      push: (...args: unknown[]) => mockRouterPush(...args),
    },
  };
});

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View: RNView } = require('react-native');
  return {
    SafeAreaView: ({ children }: { children: ReactNode }) => React.createElement(RNView, null, children),
  };
});

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('../../sessao/SessaoProvider', () => ({
  useSessao: () => ({
    situacao: mockSituacao,
    usuario: mockUsuario,
    acessoPausado: false,
    acessoEncerrado: null,
    contratoPendenteVencido: false,
    sair: (...args: unknown[]) => mockSair(...args),
    entrar: jest.fn(),
    escolherConta: jest.fn(),
    entrarComCodigo: jest.fn(),
  }),
}));

jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => {
    const { paletaDe } = require('../../tema/tokens');
    const paleta = paletaDe('CLARO');
    return {
      cores: paleta.cores,
      modo: paleta.modo,
      bordas: { bloco: 1, sutil: 1 },
      preferencias: {},
    };
  },
}));

jest.mock('../../ui/Aviso', () => ({
  useAviso: () => ({ avisar: jest.fn() }),
}));

jest.mock('../../ui/useVerificacaoHumana', () => ({
  useVerificacaoHumana: () => ({
    exigida: false,
    siteKey: null,
    token: null,
    chave: 0,
    esperandoToken: false,
    falhou: false,
    cadastroAberto: false,
    aoReceberToken: jest.fn(),
    aoFalhar: jest.fn(),
    reconferir: jest.fn(),
    adiarSemToken: () => false,
    depoisDoEnvio: jest.fn(),
  }),
}));

jest.mock('../../ui/TelaPublica', () => {
  const React = require('react');
  const { Pressable: RNPressable, Text: RNText, View: RNView } = require('react-native');
  return {
    TelaPublica: ({
      titulo,
      subtitulo,
      children,
    }: {
      titulo: string;
      subtitulo?: string;
      children: ReactNode;
    }) =>
      React.createElement(
        RNView,
        { testID: 'tela-publica' },
        React.createElement(RNText, { testID: 'tela-publica-titulo' }, titulo),
        subtitulo ? React.createElement(RNText, { testID: 'tela-publica-subtitulo' }, subtitulo) : null,
        children,
      ),
    BotaoPublico: ({
      rotulo,
      aoTocar,
    }: {
      rotulo: string;
      aoTocar: () => void;
    }) =>
      React.createElement(
        RNPressable,
        { accessibilityRole: 'button', accessibilityLabel: rotulo, onPress: aoTocar },
        React.createElement(RNText, null, rotulo),
      ),
  };
});

jest.mock('../../ui/Cartao', () => {
  const React = require('react');
  const { View: RNView } = require('react-native');
  return {
    Cartao: ({ children }: { children: ReactNode }) => React.createElement(RNView, null, children),
  };
});

jest.mock('../../ui/Texto', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return {
    Texto: ({ children }: { children?: ReactNode }) => React.createElement(RNText, null, children),
  };
});

jest.mock('../../ui/Estados', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return {
    Alerta: ({ texto }: { texto: string }) => React.createElement(RNText, null, texto),
    Carregando: () => React.createElement(RNText, null, 'Carregando'),
    MensagemErro: ({ texto }: { texto: string }) => React.createElement(RNText, null, texto),
  };
});

jest.mock('../../ui/Tela', () => {
  const React = require('react');
  const { View: RNView } = require('react-native');
  return {
    Tela: ({ children }: { children: ReactNode }) => React.createElement(RNView, null, children),
  };
});

jest.mock('../../ui/LinksDosTermos', () => ({
  LinksDosTermos: () => null,
}));

jest.mock('../../ui/LinkTexto', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return {
    LinkTexto: ({ href, texto }: { href: string; texto: string }) =>
      React.createElement(RNText, { testID: `link-texto:${href}` }, texto),
  };
});

jest.mock('../../ui/Campo', () => ({
  Campo: () => null,
}));

jest.mock('../../ui/CampoSenha', () => ({
  CampoSenha: () => null,
}));

jest.mock('../../ui/Botao', () => ({
  Botao: () => null,
}));

jest.mock('../../ui/VerificacaoHumana', () => ({
  VerificacaoHumana: () => null,
}));

jest.mock('../../ui/EntrarComo', () => ({
  EntrarComo: () => null,
}));

jest.mock('../../ui/TrocarSenha', () => ({
  UsuarioParaOGerenciador: () => null,
}));

jest.mock('../../ui/LinhaDaLista', () => {
  const React = require('react');
  const { Text: RNText, View: RNView } = require('react-native');
  return {
    ListaDeLinhas: ({ children }: { children: ReactNode }) => React.createElement(RNView, null, children),
    LinhaDaLista: ({ href, titulo }: { href: string; titulo: string }) =>
      React.createElement(RNText, { testID: `linha:${href}` }, titulo),
  };
});

jest.mock('../../ui/GuardaDePapel', () => {
  const React = require('react');
  const { View: RNView } = require('react-native');
  return {
    GuardaDePapel: ({ children }: { children: ReactNode }) =>
      React.createElement(RNView, { testID: 'guarda-de-papel' }, children),
  };
});

jest.mock('../../offline/AlunoProvider', () => {
  const React = require('react');
  const { View: RNView } = require('react-native');
  return {
    AlunoProvider: ({ children }: { children: ReactNode }) => {
      mockMontouAlunoProvider();
      return React.createElement(RNView, { testID: 'aluno-provider' }, children);
    },
    useAluno: () => ({ atualizacao: null, online: true }),
  };
});

jest.mock('../../aluno/financeiro/FinanceiroDoAlunoProvider', () => {
  const React = require('react');
  return {
    FinanceiroDoAlunoProvider: ({ children }: { children: ReactNode }) => {
      mockMontouFinanceiroAluno();
      return React.createElement(React.Fragment, null, children);
    },
    useFinanceiroDoAluno: () => ({ habilitado: false, dados: null }),
  };
});

jest.mock('../../aluno/compromissos/CompromissosDoAlunoProvider', () => {
  const React = require('react');
  return {
    CompromissosDoAlunoProvider: ({ children }: { children: ReactNode }) => {
      mockMontouCompromissosAluno();
      return React.createElement(React.Fragment, null, children);
    },
    useCompromissosDoAluno: () => ({ avisos: [] }),
  };
});

jest.mock('../../aluno/contratos/ContratosDoAlunoProvider', () => {
  const React = require('react');
  return {
    ContratosDoAlunoProvider: ({ children }: { children: ReactNode }) => {
      mockMontouContratosAluno();
      return React.createElement(React.Fragment, null, children);
    },
    useContratosDoAluno: () => ({ contratos: [] }),
  };
});

jest.mock('../../aluno/push/SincronizarPush', () => ({
  SincronizarPush: () => {
    mockMontouSincronizarPush();
    return null;
  },
}));

jest.mock('../../aluno/barra/TreinoEmAndamento', () => {
  const React = require('react');
  return {
    ProvedorDoTreinoEmAndamento: ({ children }: { children: ReactNode }) => {
      mockMontouTreinoEmAndamento();
      return React.createElement(React.Fragment, null, children);
    },
    ehTelaDaExecucao: () => false,
    useTreinoEmAndamentoAtual: () => null,
  };
});

jest.mock('../../aluno/treinoForaDoApp/ProvedorDoTreinoForaDoApp', () => ({
  ProvedorDoTreinoForaDoApp: () => null,
}));

jest.mock('../../aluno/barra/TreinoDeOutroDia', () => ({
  TreinoDeOutroDia: () => null,
}));

jest.mock('../../aluno/barra/AindaTreinando', () => ({
  AindaTreinando: () => null,
}));

jest.mock('../../aluno/barra/BarraDoTreinoEmAndamento', () => ({
  BarraDoTreinoEmAndamento: () => null,
}));

jest.mock('../../aluno/BarraDescanso', () => ({
  BarraDescanso: () => null,
  ehTelaDoExercicio: () => false,
  useDescansoCorrendo: () => false,
}));

jest.mock('../../aluno/SeloSincronizacao', () => ({
  SeloSincronizacao: () => null,
}));

jest.mock('../../aluno/anamnese/useAnamnese', () => ({
  useAnamnese: () => ({ dados: null }),
}));

jest.mock('../../aluno/financeiro/TelaAcessoPausado', () => ({
  TelaAcessoPausado: () => null,
}));

jest.mock('../../aluno/TelaAcessoEncerrado', () => ({
  TelaAcessoEncerrado: () => null,
}));

jest.mock('../../aluno/contratos/TelaDeContratoPendente', () => ({
  TelaDeContratoPendente: () => null,
}));

jest.mock('../../aluno/atualizacao/ImagemDaPergunta', () => {
  const React = require('react');
  return {
    ContextoDeImagens: React.createContext(null),
  };
});

jest.mock('../../notificacoes/ProvedorDoSino', () => {
  const React = require('react');
  return {
    ProvedorDoSino: ({ children }: { children: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

jest.mock('../../notificacoes/sino', () => ({
  useSinoDoPainel: () => ({ naoLidas: 0 }),
}));

jest.mock('../../ui/BarraAoRolar', () => {
  const React = require('react');
  return {
    ProvedorDaBarraAoRolar: ({ children }: { children: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

jest.mock('../../ui/Navegacao', () => {
  const React = require('react');
  const { View: RNView } = require('react-native');
  return {
    Navegacao: ({ conteudo }: { conteudo: ReactNode }) =>
      React.createElement(RNView, { testID: 'navegacao-aluno' }, conteudo),
  };
});

jest.mock('../../ui/Passeio', () => {
  const React = require('react');
  return {
    ProvedorDoPasseio: ({ children }: { children: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

jest.mock('../../ui/ProvedorDaUnidadeDeCarga', () => {
  const React = require('react');
  return {
    ProvedorDaUnidadeDeCarga: ({ children }: { children: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

jest.mock('../../ajuda/ProvedorDoTutorial', () => {
  const React = require('react');
  return {
    ProvedorDoTutorial: ({ children }: { children: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});

jest.mock('../../ajuda/conteudo', () => ({
  GUIAS: { aluno: { passeio: [] } },
}));

jest.mock('../ProvedorDesktop', () => {
  const React = require('react');
  return {
    ProvedorDesktop: ({ children }: { children: ReactNode }) => {
      mockMontouProvedorDesktop();
      return React.createElement(React.Fragment, null, children);
    },
  };
});

jest.mock('../barraJanelaDesktop', () => ({
  ehPainelEmbutidoSplitView: () => false,
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

async function renderizar(elemento: React.ReactElement): Promise<ReactTestRenderer> {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(elemento);
    await Promise.resolve();
  });
  return r;
}

function extrairTextos(r: ReactTestRenderer): string[] {
  return r.root
    .findAllByType(Text)
    .map((no) => (typeof no.props.children === 'string' ? no.props.children : ''))
    .filter(Boolean);
}

describe('Desktop exclusivo para treinadores e equipe', () => {
  beforeEach(() => {
    mockEhDesktop = false;
    mockSituacao = 'autenticado';
    mockUsuario = { id: 'aluno-1', papel: 'ALUNO' };
    mockSair.mockReset();
    mockSair.mockResolvedValue(undefined);
    mockRouterReplace.mockReset();
    mockRouterPush.mockReset();
    mockMontouAlunoProvider.mockReset();
    mockMontouFinanceiroAluno.mockReset();
    mockMontouCompromissosAluno.mockReset();
    mockMontouContratosAluno.mockReset();
    mockMontouSincronizarPush.mockReset();
    mockMontouTreinoEmAndamento.mockReset();
    mockMontouProvedorDesktop.mockReset();
  });

  it('no Desktop (ehDesktop() === true), LayoutAluno exibe o bloqueio exclusivo para treinadores, não monta provedores do aluno nem ProvedorDesktop e permite voltar ao login de treinador fazendo sair()', async () => {
    mockEhDesktop = true;
    mockSituacao = 'autenticado';
    mockUsuario = { id: 'aluno-1', papel: 'ALUNO' };

    const r = await renderizar(<LayoutAluno />);
    const textos = extrairTextos(r);

    expect(textos).toContain('Aplicativo exclusivo para treinadores e equipe');
    expect(textos.some((t) => t.includes('overtraining.app'))).toBe(true);
    expect(mockMontouAlunoProvider).not.toHaveBeenCalled();
    expect(mockMontouFinanceiroAluno).not.toHaveBeenCalled();
    expect(mockMontouCompromissosAluno).not.toHaveBeenCalled();
    expect(mockMontouContratosAluno).not.toHaveBeenCalled();
    expect(mockMontouSincronizarPush).not.toHaveBeenCalled();
    expect(mockMontouTreinoEmAndamento).not.toHaveBeenCalled();
    expect(mockMontouProvedorDesktop).not.toHaveBeenCalled();

    const botaoVoltar = r.root.find(
      (n) =>
        typeof n.type !== 'string' &&
        n.props.accessibilityLabel === 'Voltar para o login de treinador' &&
        typeof n.props.onPress === 'function',
    );
    await act(async () => {
      botaoVoltar.props.onPress();
      await Promise.resolve();
    });

    expect(mockSair).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace).toHaveBeenCalledWith('/treinador/entrar');
  });

  it('na web/mobile (ehDesktop() === false), LayoutAluno não bloqueia e monta normalmente o fluxo do aluno', async () => {
    mockEhDesktop = false;
    mockSituacao = 'autenticado';
    mockUsuario = { id: 'aluno-1', papel: 'ALUNO' };

    const r = await renderizar(<LayoutAluno />);
    const textos = extrairTextos(r);

    expect(textos).not.toContain('Aplicativo exclusivo para treinadores e equipe');
    expect(mockMontouAlunoProvider).toHaveBeenCalledTimes(1);
    expect(mockMontouFinanceiroAluno).toHaveBeenCalledTimes(1);
    expect(mockMontouCompromissosAluno).toHaveBeenCalledTimes(1);
    expect(mockMontouContratosAluno).toHaveBeenCalledTimes(1);
    expect(mockMontouSincronizarPush).toHaveBeenCalledTimes(1);
    expect(mockMontouTreinoEmAndamento).toHaveBeenCalledTimes(1);
    expect(r.root.findAllByProps({ testID: 'navegacao-aluno' }).length).toBeGreaterThan(0);
  });

  it('em /treinador/entrar, oculta o link "É aluno? Acessar minha área" no Desktop e mantém visível na web comum', async () => {
    mockSituacao = 'anonimo';
    mockUsuario = null;

    mockEhDesktop = true;
    const rDesktop = await renderizar(<EntrarTreinador />);
    expect(extrairTextos(rDesktop)).not.toContain('É aluno? Acessar minha área');
    expect(rDesktop.root.findAllByProps({ testID: 'link-texto:/aluno/entrar' })).toHaveLength(0);

    mockEhDesktop = false;
    const rWeb = await renderizar(<EntrarTreinador />);
    expect(extrairTextos(rWeb)).toContain('É aluno? Acessar minha área');
    expect(
      rWeb.root.findAll(
        (n) => n.type === Text && n.props.testID === 'link-texto:/aluno/entrar',
      ),
    ).toHaveLength(1);
  });

  it('no Desktop, / (sem sessão), /entrar e /aluno/entrar redirecionam diretamente para /treinador/entrar; / com ALUNO redireciona para /aluno', async () => {
    mockEhDesktop = true;
    mockSituacao = 'anonimo';
    mockUsuario = null;

    const rInicioAnon = await renderizar(<Inicio />);
    expect(rInicioAnon.root.findByProps({ testID: 'redirect-destino' }).props.children).toBe(
      '/treinador/entrar',
    );

    const rEntrar = await renderizar(<Entrar />);
    expect(rEntrar.root.findByProps({ testID: 'redirect-destino' }).props.children).toBe(
      '/treinador/entrar',
    );

    const rEntrarAluno = await renderizar(<EntrarAluno />);
    expect(rEntrarAluno.root.findByProps({ testID: 'redirect-destino' }).props.children).toBe(
      '/treinador/entrar',
    );

    mockSituacao = 'autenticado';
    mockUsuario = { id: 'aluno-1', papel: 'ALUNO' };
    const rInicioAluno = await renderizar(<Inicio />);
    expect(rInicioAluno.root.findByProps({ testID: 'redirect-destino' }).props.children).toBe(
      '/aluno',
    );

    // Web comum sem sessão mantém /entrar
    mockEhDesktop = false;
    mockSituacao = 'anonimo';
    mockUsuario = null;
    const rInicioWeb = await renderizar(<Inicio />);
    expect(rInicioWeb.root.findByProps({ testID: 'redirect-destino' }).props.children).toBe(
      '/entrar',
    );
  });
});
