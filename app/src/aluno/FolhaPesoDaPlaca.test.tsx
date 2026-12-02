import { FolhaPesoDaPlaca, motivoDoSalvarPesoDaPlaca } from './FolhaPesoDaPlaca';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
const mockAvisar = jest.fn();
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../comunidade/useFecharComAviso', () => ({ useFecharComAviso: (_v: boolean, _m: boolean, fechar: () => void) => ({ fechar, aviso: null }) }));
jest.mock('@rn-primitives/label', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/switch', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
// A `Folha` usa gestos nativos; aqui mostra o conteúdo e o rodapé.
jest.mock('../ui/Folha', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Folha: ({ children, rodape }: { children: unknown; rodape: unknown }) => require('react').createElement(require('react').Fragment, null, children, rodape),
}));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, accessibilityHint: motivo, accessibilityState: { disabled: !!desabilitado }, onPress: desabilitado ? undefined : aoTocar }),
}));
jest.mock('../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, variante: 'escuro', fatorTexto: 1, preferencias: { animacoes: false } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

describe('motivoDoSalvarPesoDaPlaca', () => {
  it('diz por que o Salvar está desabilitado', () => {
    expect(motivoDoSalvarPesoDaPlaca(null, null, true)).toBe('Informe o peso da placa.');
    expect(motivoDoSalvarPesoDaPlaca(60, null, true)).toBe('Use de 0,5 a 50 kg por placa.');
    expect(motivoDoSalvarPesoDaPlaca(5, 5, true)).toBe('O peso é o mesmo de agora.');
    expect(motivoDoSalvarPesoDaPlaca(5, null, false)).toBe('Número inválido.');
    expect(motivoDoSalvarPesoDaPlaca(7.5, 5, true)).toBeNull();
  });
});

describe('FolhaPesoDaPlaca (aluno)', () => {
  const montar = async (definir: jest.Mock, salvo: number | null = null) => {
    const aoFechar = jest.fn();
    let arvore!: import('react-test-renderer').ReactTestRenderer;
    await Renderer.act(async () => {
      arvore = Renderer.create(<FolhaPesoDaPlaca nome="Leg press" salvo={salvo} definir={definir} aoFechar={aoFechar} />);
    });
    const achar = (rotulo: string, prop: string) => arvore.root.findAll((x) => x.props.accessibilityLabel === rotulo && typeof x.props[prop] === 'function')[0];
    return { arvore, aoFechar, achar };
  };

  it('salva o peso pelo `definir`, avisa e fecha', async () => {
    const definir = jest.fn(() => Promise.resolve({ ok: true as const }));
    const { achar, aoFechar } = await montar(definir);
    await Renderer.act(async () => achar('Peso de cada placa', 'onChangeText')!.props.onChangeText('7,5'));
    await Renderer.act(async () => achar('Salvar', 'onPress')!.props.onPress());
    expect(definir).toHaveBeenCalledWith({ pesoDaPlacaKg: 7.5 });
    expect(mockAvisar).toHaveBeenCalledWith('Peso da placa salvo.', 'sucesso');
    expect(aoFechar).toHaveBeenCalled();
  });

  it('o Salvar começa desabilitado com o motivo; o problema devolvido aparece no campo e a folha fica aberta', async () => {
    const definir = jest.fn(() => Promise.resolve({ ok: false as const, problema: 'Use de 0,5 a 50 kg por placa.' }));
    const { achar, aoFechar, arvore } = await montar(definir, 5);
    expect(arvore.root.findAll((x) => x.props.accessibilityLabel === 'Salvar')[0]!.props.accessibilityHint).toBe('O peso é o mesmo de agora.');
    await Renderer.act(async () => achar('Peso de cada placa', 'onChangeText')!.props.onChangeText('10'));
    await Renderer.act(async () => achar('Salvar', 'onPress')!.props.onPress());
    expect(aoFechar).not.toHaveBeenCalled();
    expect(JSON.stringify(arvore.toJSON())).toContain('Use de 0,5 a 50 kg por placa.');
  });
});
