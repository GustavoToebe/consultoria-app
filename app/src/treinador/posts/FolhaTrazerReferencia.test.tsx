/* eslint-disable @typescript-eslint/no-require-imports */
import { ErroApi } from '@plataforma/web';
import type { ReactNode } from 'react';

import { FolhaTrazerReferencia } from './FolhaTrazerReferencia';

const PRINT = { uri: 'file:///cache/print-ficticio.jpg', bytes: 10 };
const mockLer = jest.fn();
const mockDescartar = jest.fn();

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../api/posts', () => ({ lerReferencia: (d: FormData) => mockLer(d), previsaoDaReferencia: jest.fn() }));
jest.mock('../../aluno/atualizacao/fotos/enviarFotoDoAparelho', () => ({ anexarFoto: jest.fn() }));
jest.mock('../../aluno/atualizacao/fotos/prepararFoto', () => ({ FotoRecusada: class extends Error {}, escolherFoto: async () => PRINT, prepararArquivosDeFoto: jest.fn() }));
jest.mock('./postsParaLer', () => ({ descartarPrints: (p: unknown) => mockDescartar(p) }));
jest.mock('../../ui/useCarregar', () => ({ useCarregar: () => ({ dados: { creditosDoPrint: 2, creditosDoLink: 14, disponivel: 40, leImagem: true }, erro: null }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../../ui/AreaDeEnvio', () => ({
  AreaDeEnvio: ({ botao, aoEscolher }: { botao: string; aoEscolher: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: botao, onPress: aoEscolher }),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/Campo', () => ({
  Campo: ({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (t: string) => void }) =>
    require('react').createElement(require('react-native').TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar }),
}));
jest.mock('../../ui/Folha', () => ({
  Folha: ({ children, rodape, statusDoRodape }: { children?: ReactNode; rodape?: ReactNode; statusDoRodape?: ReactNode }) =>
    require('react').createElement(require('react-native').View, null, children, statusDoRodape, rodape),
}));
jest.mock('../../ui/Estados', () => ({
  MensagemErro: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, texto),
}));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').Text, null, children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { mockLer.mockReset(); mockDescartar.mockReset(); });

async function agir(raiz: Raiz, rotulo: string, acao = 'onPress', valor?: string) {
  const alvo = raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props[acao] === 'function')[0];
  await Renderer.act(async () => { (alvo.props[acao] as (v?: string) => void)(valor); });
}

async function abrir(): Promise<Raiz> {
  let raiz!: Raiz;
  await Renderer.act(async () => { raiz = Renderer.create(<FolhaTrazerReferencia aoFechar={jest.fn()} />); });
  return raiz;
}

it('quando a espera estoura, avisa que a leitura pode ter sido cobrada', async () => {
  mockLer.mockRejectedValue(new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão.'));
  const raiz = await abrir();
  await agir(raiz, 'Cole o link do Instagram, TikTok ou de uma notícia', 'onChangeText', 'https://exemplo.com/noticia');
  await agir(raiz, 'Criar a minha versão');
  expect(JSON.stringify(raiz.toJSON())).toContain('pode ter sido cobrada');
});

it('apaga a cópia do print ao tirar e ao fechar a folha', async () => {
  const raiz = await abrir();
  await agir(raiz, 'Escolher print');
  expect(mockDescartar).not.toHaveBeenCalled();
  await agir(raiz, 'Tirar o print');
  expect(mockDescartar).toHaveBeenCalledTimes(1);
  await agir(raiz, 'Escolher print');
  await Renderer.act(async () => raiz.unmount());
  expect(mockDescartar).toHaveBeenCalledTimes(2);
  expect(mockDescartar).toHaveBeenLastCalledWith([PRINT]);
});
