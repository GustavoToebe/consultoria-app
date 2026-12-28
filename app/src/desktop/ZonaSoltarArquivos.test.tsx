/* eslint-disable @typescript-eslint/no-require-imports */
import { Platform, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
  formatarTamanhoArquivo,
  ZonaSoltarArquivos,
  type ArquivoPendenteImportacao,
} from './ZonaSoltarArquivos';

let mockEhDesktop = false;
const mockSelecionarArquivosDesktop = jest.fn();

jest.mock('../plataforma/ambiente', () => ({
  ehDesktop: () => mockEhDesktop,
}));

jest.mock('./arquivosDesktop', () => ({
  selecionarArquivosDesktop: (...args: unknown[]) => mockSelecionarArquivosDesktop(...args),
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('../ui/Texto', () => {
  const React = require('react');
  const { Text: RNText } = require('react-native');
  return {
    Texto: ({ children, ...props }: { children?: React.ReactNode }) =>
      React.createElement(RNText, props, children),
  };
});

jest.mock('../ui/Botao', () => {
  const React = require('react');
  const { Pressable, Text: RNText } = require('react-native');
  return {
    Botao: ({
      rotulo,
      aoTocar,
      desabilitado,
      testID,
    }: {
      rotulo: string;
      aoTocar: () => void;
      desabilitado?: boolean;
      testID?: string;
    }) =>
      React.createElement(
        Pressable,
        { testID, disabled: desabilitado, onPress: desabilitado ? undefined : aoTocar },
        React.createElement(RNText, null, rotulo),
      ),
  };
});

jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({
    cores: require('../tema/tokens').ESCURO,
    bordas: { bloco: 1, item: 1 },
    fatorTexto: 1,
  }),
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

function coletarTextos(r: ReactTestRenderer): string {
  return r.root
    .findAllByType(Text)
    .map((n) => (Array.isArray(n.props.children) ? n.props.children.join('') : String(n.props.children ?? '')))
    .join(' ');
}

describe('desktop/ZonaSoltarArquivos', () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    Platform.OS = 'web';
    mockEhDesktop = false;
    mockSelecionarArquivosDesktop.mockReset();
  });

  afterEach(() => {
    Platform.OS = originalPlatformOS;
  });

  it('formata tamanhos de arquivo em B, KB, MB e fallback', () => {
    expect(formatarTamanhoArquivo(undefined)).toBe('—');
    expect(formatarTamanhoArquivo(-10)).toBe('—');
    expect(formatarTamanhoArquivo(512)).toBe('512 B');
    expect(formatarTamanhoArquivo(2048)).toBe('2,0 KB');
    expect(formatarTamanhoArquivo(1536 * 1024)).toBe('1,5 MB');
  });

  it('suporta dragover, dragleave e drop na web sem disparar envio automático até confirmação explícita', () => {
    const aoConfirmar = jest.fn();
    const r = renderizar(<ZonaSoltarArquivos aoConfirmar={aoConfirmar} />);

    const area = r.root.findByProps({ testID: 'zona-soltar-area' });
    const preventDefault = jest.fn();
    const stopPropagation = jest.fn();

    act(() => {
      area.props.onDragOver({
        preventDefault,
        stopPropagation,
        dataTransfer: { dropEffect: '' },
      });
    });
    expect(preventDefault).toHaveBeenCalled();
    expect(coletarTextos(r)).toContain('Solte os arquivos para adicionar à prévia');

    act(() => {
      area.props.onDragLeave({ preventDefault, stopPropagation });
    });
    expect(coletarTextos(r)).toContain('Arraste e solte arquivos aqui');

    const arquivoFake = { name: 'alunos-turma.xlsx', size: 4096 } as File;
    act(() => {
      area.props.onDrop({
        preventDefault,
        stopPropagation,
        dataTransfer: { files: [arquivoFake] },
      });
    });

    // Nunca dispara envio automático ao soltar
    expect(aoConfirmar).not.toHaveBeenCalled();
    expect(r.root.findAllByProps({ testID: 'zona-soltar-previa' }).length).toBeGreaterThan(0);
    expect(coletarTextos(r)).toContain('alunos-turma.xlsx');
    expect(coletarTextos(r)).toContain('4,0 KB');

    const botaoConfirmar = r.root.find(
      (n) => n.props.testID === 'zona-soltar-confirmar' && typeof n.props.onPress === 'function',
    );
    act(() => {
      botaoConfirmar.props.onPress();
    });

    expect(aoConfirmar).toHaveBeenCalledTimes(1);
    const enviados = aoConfirmar.mock.calls[0][0] as ArquivoPendenteImportacao[];
    expect(enviados).toHaveLength(1);
    expect(enviados[0]).toMatchObject({
      nome: 'alunos-turma.xlsx',
      tamanhoBytes: 4096,
      extensao: 'xlsx',
      origem: 'arrastar_soltar',
    });
  });

  it('no desktop usa selecionarArquivosDesktop, exibe prévia e permite remover item e cancelar', async () => {
    mockEhDesktop = true;
    mockSelecionarArquivosDesktop.mockResolvedValue({
      cancelado: false,
      arquivos: [
        { arquivoId: 'desk-1', nome: 'dieta-base.pdf', tamanhoBytes: 1024 * 1024, extensao: 'pdf' },
        { arquivoId: 'desk-2', nome: 'treinos.csv', tamanhoBytes: 500, extensao: 'csv' },
      ],
    });

    const aoConfirmar = jest.fn();
    const aoCancelar = jest.fn();
    const filtros = [{ nome: 'Documentos', extensoes: ['pdf', 'csv'] }];
    const r = renderizar(
      <ZonaSoltarArquivos
        aoConfirmar={aoConfirmar}
        aoCancelar={aoCancelar}
        filtros={filtros}
      />,
    );

    const botaoSelecionar = r.root.find(
      (n) => n.props.testID === 'zona-soltar-selecionar' && typeof n.props.onPress === 'function',
    );
    await act(async () => {
      await botaoSelecionar.props.onPress();
    });

    expect(mockSelecionarArquivosDesktop).toHaveBeenCalledWith({
      multiplos: true,
      filtros,
    });
    expect(aoConfirmar).not.toHaveBeenCalled();
    expect(coletarTextos(r)).toContain('dieta-base.pdf');
    expect(coletarTextos(r)).toContain('1,0 MB');
    expect(coletarTextos(r)).toContain('treinos.csv');
    expect(coletarTextos(r)).toContain('500 B');

    // Remove apenas o primeiro item
    const botaoRemover = r.root.find(
      (n) => n.props.testID === 'zona-soltar-remover-desk-1' && typeof n.props.onPress === 'function',
    );
    act(() => {
      botaoRemover.props.onPress();
    });

    expect(coletarTextos(r)).not.toContain('dieta-base.pdf');
    expect(coletarTextos(r)).toContain('treinos.csv');

    // Cancela toda a seleção
    const botaoCancelar = r.root.find(
      (n) => n.props.testID === 'zona-soltar-cancelar' && typeof n.props.onPress === 'function',
    );
    act(() => {
      botaoCancelar.props.onPress();
    });

    expect(aoCancelar).toHaveBeenCalledTimes(1);
    expect(aoConfirmar).not.toHaveBeenCalled();
    expect(r.root.findAllByProps({ testID: 'zona-soltar-previa' })).toHaveLength(0);
  });

  it('ignora arquivos fora dos filtros aceitos e exibe aviso sem confirmar', () => {
    const aoConfirmar = jest.fn();
    const r = renderizar(
      <ZonaSoltarArquivos
        aoConfirmar={aoConfirmar}
        filtros={[{ nome: 'Planilhas', extensoes: ['xlsx', 'csv'] }]}
      />,
    );

    const area = r.root.findByProps({ testID: 'zona-soltar-area' });
    act(() => {
      area.props.onDrop({
        preventDefault: jest.fn(),
        stopPropagation: jest.fn(),
        dataTransfer: {
          files: [{ name: 'programa.exe', size: 1024 } as File],
        },
      });
    });

    expect(aoConfirmar).not.toHaveBeenCalled();
    expect(r.root.findAllByProps({ testID: 'zona-soltar-previa' })).toHaveLength(0);
    expect(r.root.findAllByProps({ testID: 'zona-soltar-aviso' }).length).toBeGreaterThan(0);
  });
});
