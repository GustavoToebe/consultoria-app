/* eslint-disable @typescript-eslint/no-require-imports */
import { Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import Inicio from '../../app/index';
import { BarraSuperiorDesktop } from '../BarraSuperiorDesktop';
import { PaineisRedimensionaveis } from '../PaineisRedimensionaveis';
import { carregarEstado, receberEstado, type EstadoAtualizacao } from '../estadoDaAtualizacao';
import { TelaSobreEDiagnostico } from '../TelaSobreEDiagnostico';
import { VisualizacaoDivididaDesktop } from '../VisualizacaoDivididaDesktop';

const mockInvocarComando = jest.fn();
const mockSetItem = jest.fn(async (..._args: unknown[]) => undefined);
const mockGetItem = jest.fn(async (..._args: unknown[]) => null);
const mockClipboardSet = jest.fn(async (..._args: unknown[]) => undefined);
let mockEhDesktop = true;
let mockSituacaoSessao: 'carregando' | 'anonimo' | 'autenticado' = 'autenticado';
let mockPapelSessao: 'TREINADOR' | 'ALUNO' = 'ALUNO';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: (...args: unknown[]) => mockGetItem(...args),
  setItem: (...args: unknown[]) => mockSetItem(...args),
  removeItem: jest.fn(async () => undefined),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: (...args: unknown[]) => mockClipboardSet(...args),
}));

jest.mock('expo-router', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return {
    Redirect: ({ href }: { href: string }) =>
      React.createElement(RNText, { testID: 'redirect-destino' }, href),
  };
});

jest.mock('../../sessao/SessaoProvider', () => ({
  useSessao: () => ({
    situacao: mockSituacaoSessao,
    usuario:
      mockSituacaoSessao === 'autenticado'
        ? { id: 'usr-1', papel: mockPapelSessao, nome: 'Teste' }
        : null,
  }),
}));

jest.mock('../../plataforma/ambiente', () => ({
  ehDesktop: () => mockEhDesktop,
  sistemaDesktop: () => 'windows',
}));

jest.mock('../../plataforma/ponteDesktop', () => ({
  invocarComandoDesktop: (...args: unknown[]) => mockInvocarComando(...args),
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../../ui/usoWeb', () => ({ useTeclado: jest.fn() }));
jest.mock('../../ui/Estados', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return { Carregando: () => React.createElement(RNText, null, 'Carregando') };
});
jest.mock('../../ui/Tela', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { Tela: ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children) };
});
jest.mock('../../ui/Texto', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return {
    Texto: ({ children, ...props }: { children?: React.ReactNode }) =>
      React.createElement(RNText, props, children),
  };
});
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({
    cores: require('../../tema/tokens').ESCURO,
    bordas: { bloco: 1, item: 1 },
    fatorTexto: 1,
  }),
}));
jest.mock('../../ui/Folha', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Folha: ({ visivel, children }: { visivel: boolean; children?: React.ReactNode }) =>
      visivel ? React.createElement(View, { testID: 'folha-sobre' }, children) : null,
  };
});
jest.mock('../../ui/Botao', () => {
  const React = require('react');
  const { Pressable, Text: RNText } = require('react-native');
  return {
    Botao: ({
      rotulo,
      aoTocar,
      testID,
      desabilitado,
    }: {
      rotulo: string;
      aoTocar: () => void;
      testID?: string;
      desabilitado?: boolean;
    }) =>
      React.createElement(
        Pressable,
        { testID, disabled: desabilitado, onPress: aoTocar },
        React.createElement(RNText, null, rotulo),
      ),
  };
});
jest.mock('../../ui/PainelConfirmacao', () => {
  const React = require('react');
  const { Pressable } = require('react-native');
  return {
    PainelConfirmacao: ({ visivel, aoConfirmar }: { visivel: boolean; aoConfirmar: () => void }) =>
      visivel ? React.createElement(Pressable, { testID: 'confirmar-piloto', onPress: aoConfirmar }) : null,
  };
});
jest.mock('../../components/ui/switch', () => {
  const React = require('react');
  const { Pressable } = require('react-native');
  return {
    Switch: ({
      checked,
      onCheckedChange,
      testID,
    }: {
      checked: boolean;
      onCheckedChange: (v: boolean) => void;
      testID?: string;
    }) =>
      React.createElement(Pressable, {
        testID,
        accessibilityState: { checked },
        onPress: () => onCheckedChange(!checked),
      }),
  };
});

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

async function drenarMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('desktop — auditoria independente (C3, A1, A5, A6, M3)', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const originalWindow = globalObj.window;
  const originalDocument = globalObj.document;
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    mockEhDesktop = true;
    mockSituacaoSessao = 'autenticado';
    mockPapelSessao = 'ALUNO';
    Platform.OS = 'web';
    mockInvocarComando.mockResolvedValue(undefined);
  });

  afterEach(() => {
    Platform.OS = originalPlatformOS;
    globalObj.window = originalWindow;
    globalObj.document = originalDocument;
    jest.useRealTimers();
  });

  it('C3: VisualizacaoDivididaDesktop exibe rotas rápidas do treinador no Desktop (exclusivo para treinadores e equipe)', async () => {
    const aoSelecionarRotaSecundaria = jest.fn();
    const r = renderizar(
      <VisualizacaoDivididaDesktop
        divisao={{
          ativa: true,
          orientacao: 'horizontal',
          rotaSecundaria: '/treinador/alunos',
          tituloSecundario: 'Alunos',
          maximizado: 'nenhum',
        }}
        abas={[]}
        principal={<Text>Principal</Text>}
        aoSelecionarRotaSecundaria={aoSelecionarRotaSecundaria}
        aoAlternarOrientacao={jest.fn()}
        aoTrocarLados={jest.fn()}
        aoAlternarMaximizado={jest.fn()}
        aoDestacarSecundario={jest.fn()}
        aoFecharDivisao={jest.fn()}
      />,
    );
    await drenarMicrotasks();

    const seletor = r.root.find(
      (n) => n.props.testID === 'split-seletor-rota' && typeof n.props.onPress === 'function',
    );
    act(() => {
      seletor.props.onPress();
    });

    const itensMenu = r.root.findAll(
      (n) =>
        typeof n.type !== 'string' &&
        n.props.accessibilityRole === 'menuitem' &&
        typeof n.props.onPress === 'function',
    );
    const rotulos = itensMenu.map((item) => item.findByType(Text).props.children);
    expect(rotulos).toEqual([
      'Início',
      'Alunos',
      'Agenda',
      'Biblioteca',
      'Planejamento',
      'Financeiro',
      'Comunidade',
    ]);

    act(() => {
      itensMenu[2].props.onPress();
    });
    expect(aoSelecionarRotaSecundaria).toHaveBeenCalledWith('/treinador/agenda');
  });

  it('C3: app/index.tsx redireciona para ovt_rota interna quando ehPainelEmbutidoSplitView() é true e bloqueia //', () => {
    mockPapelSessao = 'TREINADOR';
    globalObj.window = {
      location: { search: '?ovt_painel=1&ovt_rota=%2Ftreinador%2Fagenda' },
    };
    const r1 = renderizar(<Inicio />);
    expect(r1.root.findByProps({ testID: 'redirect-destino' }).props.children).toBe('/treinador/agenda');

    // URL externa protocol-relative é rejeitada
    globalObj.window = {
      location: { search: '?ovt_painel=1&ovt_rota=%2F%2Fmalicioso.com' },
    };
    const r2 = renderizar(<Inicio />);
    expect(r2.root.findByProps({ testID: 'redirect-destino' }).props.children).toBe('/treinador');
  });

  it('A1/A5/M3: TelaSobreEDiagnostico exibe aviso ao ativar computador compartilhado, procura e instala a atualização, confirma o canal piloto e limpa timer de copiado no unmount', async () => {
    jest.useFakeTimers();
    const aoAlterarComputadorCompartilhado = jest.fn(async () => undefined);
    mockInvocarComando.mockImplementation(async (comando: string) => {
      if (comando === 'obter_info_ambiente') {
        return {
          versaoApp: '1.0.0',
          sistemaOperacional: 'windows',
          arquitetura: 'x86_64',
          ambiente: 'producao',
          urlApi: '',
          emDesenvolvimento: false,
        };
      }
      if (comando === 'plugin:autostart|is_enabled') return false;
      const base = { versaoAtual: '1.0.0', canal: 'estavel', instalarAoSair: false };
      if (comando === 'atualizacao_estado') return { ...base, fase: 'ociosa' };
      if (comando === 'atualizacao_verificar') {
        // Como no Rust: a mudança chega pelo evento, não pela resposta do comando.
        receberEstado({ ...base, fase: 'pronta', novaVersao: '1.1.0', notas: 'Agenda mais rápida.' } as EstadoAtualizacao);
      }
      return undefined;
    });
    await act(() => carregarEstado());

    const r = renderizar(
      <TelaSobreEDiagnostico
        visivel
        aoFechar={jest.fn()}
        verificarAtualizacaoGatilho={1}
        aoAlterarComputadorCompartilhado={aoAlterarComputadorCompartilhado}
      />,
    );
    await drenarMicrotasks();

    // A5: verificação automática disparada, versão e novidades na tela e botão "Reiniciar e atualizar" visível
    expect(mockInvocarComando).toHaveBeenCalledWith('atualizacao_verificar', undefined);
    expect(
      r.root.findByProps({ testID: 'sobre-mensagem-atualizacao' }).props.children,
    ).toBe('Versão 1.1.0 pronta para instalar.');
    expect(JSON.stringify(r.toJSON())).toContain('Agenda mais rápida.');
    const btnInstalar = r.root.find(
      (n) => n.props.testID === 'sobre-instalar-atualizacao' && typeof n.props.onPress === 'function',
    );
    expect(btnInstalar).toBeDefined();

    await act(async () => {
      btnInstalar.props.onPress();
      await Promise.resolve();
    });
    expect(mockInvocarComando).toHaveBeenCalledWith('atualizacao_instalar_agora', undefined);

    // Canal piloto: o interruptor só pergunta; quem troca é a confirmação na tela
    const tocar = (testID: string) =>
      act(async () => {
        r.root
          .find((n) => n.props.testID === testID && typeof n.props.onPress === 'function')
          .props.onPress();
      });
    await tocar('toggle-canal-piloto');
    expect(mockInvocarComando).not.toHaveBeenCalledWith('atualizacao_definir_canal', expect.anything());
    await tocar('confirmar-piloto');
    expect(mockInvocarComando).toHaveBeenCalledWith('atualizacao_definir_canal', { canal: 'piloto' });

    // A1: desligar "Guardar dados neste computador" (ligado por padrão) ativa o computador compartilhado, chama callback e exibe aviso imediato em português
    const toggle = r.root.find(
      (n) =>
        n.props.testID === 'toggle-guardar-dados' &&
        typeof n.props.onPress === 'function',
    );
    expect(toggle.props['aria-checked'] ?? toggle.props.accessibilityState?.checked).toBe(true);
    await act(async () => {
      toggle.props.onPress();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(aoAlterarComputadorCompartilhado).toHaveBeenCalledWith(true);
    const aviso = r.root.findByProps({ testID: 'sobre-aviso-computador-compartilhado' });
    expect(String(aviso.props.children)).toContain('saem na próxima abertura do app');

    // M3: copiar diagnóstico agenda timer que é limpo no unmount sem warnings
    const spyClearTimeout = jest.spyOn(globalThis, 'clearTimeout');
    const btnCopiar = r.root.find(
      (n) => n.props.testID === 'sobre-copiar-diagnostico' && typeof n.props.onPress === 'function',
    );
    await act(async () => {
      btnCopiar.props.onPress();
      await Promise.resolve();
    });
    act(() => {
      r.unmount();
    });
    expect(spyClearTimeout).toHaveBeenCalled();
    spyClearTimeout.mockRestore();
  });

  it('A6: desmontar durante arraste remove listeners do window e restaura document.body.style', () => {
    const addListener = jest.fn();
    const removeListener = jest.fn();
    const styleBody = { userSelect: 'auto', cursor: 'default' };
    globalObj.window = {
      innerHeight: 800,
      innerWidth: 1200,
      addEventListener: addListener,
      removeEventListener: removeListener,
      getSelection: () => ({ removeAllRanges: jest.fn() }),
    };
    globalObj.document = {
      body: { style: styleBody },
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };

    // 1) PaineisRedimensionaveis
    const rPaineis = renderizar(
      <PaineisRedimensionaveis
        larguraContainer={1280}
        esquerdo={<Text>Esq</Text>}
        principal={<Text>Prin</Text>}
      />,
    );
    const divisor = rPaineis.root.find(
      (n) => n.props.testID === 'divisor-esquerdo' && typeof n.props.onPointerDown === 'function',
    );
    act(() => {
      divisor.props.onPointerDown({ clientX: 300, preventDefault: jest.fn() });
    });
    expect(addListener).toHaveBeenCalledWith('pointermove', expect.any(Function));
    act(() => {
      rPaineis.unmount();
    });
    expect(removeListener).toHaveBeenCalledWith('pointermove', expect.any(Function));

    addListener.mockClear();
    removeListener.mockClear();

    // 2) VisualizacaoDivididaDesktop (vertical)
    const rSplit = renderizar(
      <VisualizacaoDivididaDesktop
        divisao={{
          ativa: true,
          orientacao: 'vertical',
          rotaSecundaria: '/treinador/alunos',
          tituloSecundario: 'Alunos',
          maximizado: 'nenhum',
        }}
        abas={[]}
        principal={<Text>Prin</Text>}
        aoSelecionarRotaSecundaria={jest.fn()}
        aoAlternarOrientacao={jest.fn()}
        aoTrocarLados={jest.fn()}
        aoAlternarMaximizado={jest.fn()}
        aoDestacarSecundario={jest.fn()}
        aoFecharDivisao={jest.fn()}
      />,
    );
    const divVertical = rSplit.root.find(
      (n) => n.props.testID === 'split-divisor-vertical' && typeof n.props.onPointerDown === 'function',
    );
    act(() => {
      divVertical.props.onPointerDown({ clientY: 400, preventDefault: jest.fn() });
    });
    expect(addListener).toHaveBeenCalledWith('pointermove', expect.any(Function));
    act(() => {
      rSplit.unmount();
    });
    expect(removeListener).toHaveBeenCalledWith('pointermove', expect.any(Function));

    addListener.mockClear();
    removeListener.mockClear();

    // 3) BarraSuperiorDesktop
    const rBarra = renderizar(
      <BarraSuperiorDesktop
        abas={[
          {
            id: 'aba-1',
            rota: '/treinador',
            titulo: 'Início',
            icone: 'inicio',
            historico: ['/treinador'],
            indiceHistorico: 0,
            fixada: false,
            alteracoesNaoSalvas: false,
            scrollY: 0,
            hibernada: false,
            ultimoAcessoEm: 1,
          },
        ]}
        abaAtivaId="aba-1"
        podeVoltar={false}
        podeAvancar={false}
        estadoSync="sincronizado"
        pendencias={0}
        divisaoAtiva={false}
        zoomPercentual={100}
        aoSelecionarAba={jest.fn()}
        aoAbrirNovaAba={jest.fn()}
        aoFecharAba={jest.fn()}
        aoDuplicarAba={jest.fn()}
        aoAlternarFixarAba={jest.fn()}
        aoAbrirAbaLadoALado={jest.fn()}
        aoDestacarAba={jest.fn()}
        aoTransferirAba={jest.fn()}
        aoFecharOutrasAbas={jest.fn()}
        aoFecharAbasADireita={jest.fn()}
        aoReordenarAbas={jest.fn()}
        aoVoltar={jest.fn()}
        aoAvancar={jest.fn()}
        aoAbrirConflitos={jest.fn()}
        aoAlternarDivisao={jest.fn()}
        aoAbrirBuscaGlobal={jest.fn()}
        aoAbrirNovaJanela={jest.fn()}
        aoAbrirAtalhos={jest.fn()}
        aoMudarZoom={jest.fn()}
        aoAlternarTelaCheia={jest.fn()}
        aoAbrirSobre={jest.fn()}
        aoSair={jest.fn()}
        aoFecharJanela={jest.fn()}
      />,
    );
    const abaEl = rBarra.root.find(
      (n) => n.props.testID === 'aba-desktop-aba-1' && typeof n.props.onPointerDown === 'function',
    );
    act(() => {
      abaEl.props.onPointerDown({ clientX: 100, clientY: 20, button: 0, preventDefault: jest.fn() });
    });
    // Simula movimento para ativar userSelect='none' e cursor='grabbing'
    const aoMover = addListener.mock.calls.find(([tipo]) => tipo === 'pointermove')?.[1] as
      | ((ev: unknown) => void)
      | undefined;
    expect(aoMover).toBeDefined();
    act(() => {
      aoMover?.({
        clientX: 130,
        clientY: 20,
        screenX: 130,
        screenY: 20,
        buttons: 1,
        preventDefault: jest.fn(),
      });
    });
    expect(styleBody.userSelect).toBe('none');
    expect(styleBody.cursor).toBe('grabbing');

    act(() => {
      rBarra.unmount();
    });
    expect(removeListener).toHaveBeenCalledWith('pointermove', expect.any(Function));
    expect(styleBody.userSelect).toBe('auto');
    expect(styleBody.cursor).toBe('default');
  });
});
