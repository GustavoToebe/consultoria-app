/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';

import { FolhaColarLista } from './FolhaColarLista';

/** "Copiar quem ficou de fora" (#295): na web o navegador recusa resolvendo `false`; no celular, rejeitando. */
const mockCopiar = jest.fn();
const mockAvisar = jest.fn();

jest.mock('expo-clipboard', () => ({ setStringAsync: (t: string) => mockCopiar(t) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../api/rotas', () => ({
  listarAlunos: () => Promise.resolve({ itens: [], total: 0 }), previaDaImportacao: jest.fn(), confirmarImportacao: jest.fn(), liberarAcessoEmLote: jest.fn(),
}));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: () => false }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/Campo', () => ({
  Campo: ({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (t: string) => void }) =>
    require('react').createElement(require('react-native').TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar }),
}));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ children, rodape }: { children?: ReactNode; rodape?: ReactNode }) => require('react').createElement(require('react-native').View, null, children, rodape),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children, selectable }: { children?: ReactNode; selectable?: boolean }) => require('react').createElement(require('react-native').Text, { selectable }, children),
}));
jest.mock('../../ui/Estados', () => ({ Alerta: () => null }));
jest.mock('../../ui/Selo', () => ({ Selo: () => null }));
jest.mock('../../ui/Tabela', () => ({ Tabela: () => null }));
jest.mock('../convites/ConvitesEmLote', () => ({ ConvitesEmLote: () => null }));
jest.mock('../importacao/formularioDaImportacao', () => ({ formulario: jest.fn() }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

const alvo = (raiz: Raiz, rotulo: string, acao: string) => raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props[acao] === 'function')[0];
const selecionaveis = (raiz: Raiz) => raiz.root.findAll((n) => n.props.selectable === true);

async function copiar() {
  let raiz!: Raiz;
  await Renderer.act(async () => { raiz = Renderer.create(<FolhaColarLista aoFechar={jest.fn()} aoConcluir={jest.fn()} />); });
  await Renderer.act(async () => { (alvo(raiz, 'Lista de alunos', 'onChangeText').props.onChangeText as (t: string) => void)('Ana Fictícia; ana@exemplo.com'); });
  await Renderer.act(async () => { (alvo(raiz, 'Conferir a lista', 'onPress').props.onPress as () => void)(); });
  await Renderer.act(async () => { (alvo(raiz, 'Copiar quem ficou de fora', 'onPress').props.onPress as () => void)(); });
  return raiz;
}

beforeEach(() => jest.clearAllMocks());

test('só diz que copiou quando copiou', async () => {
  mockCopiar.mockResolvedValue(true);
  const raiz = await copiar();
  expect(mockAvisar).toHaveBeenCalledWith('Lista copiada.', 'sucesso');
  expect(selecionaveis(raiz)).toHaveLength(0);
});

test.each([['recusa na web', () => Promise.resolve(false)], ['erro no celular', () => Promise.reject(new Error('x'))]])(
  '%s: não diz "copiada" e mostra a lista para copiar à mão', async (_, resposta) => {
    mockCopiar.mockImplementation(resposta);
    const raiz = await copiar();
    expect(mockAvisar).not.toHaveBeenCalledWith('Lista copiada.', 'sucesso');
    expect(mockAvisar).toHaveBeenCalledWith(expect.stringContaining('copie à mão'), 'neutro');
    expect(selecionaveis(raiz).length).toBeGreaterThan(0);
  });
