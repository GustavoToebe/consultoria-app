/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';

import type { PerfilEquipe } from '../../api/equipeTipos';
import { EditorDePerfil } from './EditorDePerfil';

/** 409 `CONFLITO_EDICAO` no editor de perfil (#154): o digitado fica, nada é regravado sem escolha e a nova versão vale depois dela. */
const mockAlterar = jest.fn();
const mockListar = jest.fn();
const mockAvisar = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false } }));
jest.mock('../../api/rotas', () => ({
  alterarPerfilEquipe: (...a: unknown[]) => mockAlterar(...a), criarPerfilEquipe: jest.fn(), perfisEquipe: () => mockListar(),
}));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ perfilEquipe: { id: 'p-adm', acessoTotal: true }, usuario: { id: 'u' }, pode: () => true }) }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO }) }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));
jest.mock('../../ui/GuardaDeSaida', () => ({ useGuardaDeSaida: () => undefined, useSaidaGuardada: () => ({ confirmar: jest.fn() }), useSairSemPerguntar: () => jest.fn() }));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) =>
    require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('../../ui/Campo', () => ({
  Campo: ({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (t: string) => void }) =>
    require('react').createElement(require('react-native').TextInput, { accessibilityLabel: rotulo, value: valor, onChangeText: aoMudar }),
}));
const mockCaixa = ({ children }: { children?: ReactNode }) => require('react').createElement(require('react-native').View, null, children);
jest.mock('../../ui/Tela', () => ({ Tela: (p: { children?: ReactNode }) => mockCaixa(p) }));
jest.mock('../../ui/Cartao', () => ({ Cartao: (p: { children?: ReactNode }) => mockCaixa(p) }));
jest.mock('../../ui/LinhaDeAcoes', () => ({ LinhaDeAcoes: (p: { children?: ReactNode }) => mockCaixa(p) }));
jest.mock('../../ui/Cabecalho', () => ({ Cabecalho: () => null }));
jest.mock('../../ui/CaixaSelecao', () => ({ CaixaSelecao: () => null }));
jest.mock('../../ui/SecaoRecolhivel', () => ({ SecaoRecolhivel: () => null }));
jest.mock('../../ui/ListaComIcones', () => ({ ListaComIcones: () => null }));
jest.mock('../../ui/IndiceDeSecoes', () => ({ IndiceDeSecoes: () => null }));
jest.mock('../../ui/IndiceDosTermos', () => ({ useSecaoVisivel: () => ({ atual: 0, marcar: jest.fn() }) }));
jest.mock('../../ui/RolagemComTopo', () => ({ useRolagem: () => ({ rolarAte: jest.fn() }) }));
jest.mock('../../ui/AlvoDeRolagem', () => ({ AlvoDeRolagem: () => null }));
jest.mock('../../ui/Estados', () => ({
  Vazio: () => null,
  Alerta: ({ texto, children }: { texto: string; children?: ReactNode }) =>
    require('react').createElement(require('react-native').View, { accessibilityLabel: texto }, children),
}));
jest.mock('../../ui/Texto', () => ({ Texto: () => null }));
jest.mock('../plano/IndicadorDeSalvamento', () => ({ IndicadorDeSalvamento: () => null }));
jest.mock('./SecaoDePermissoes', () => ({ SecaoDePermissoes: () => null }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;
const { ErroApi } = require('@plataforma/web') as typeof import('@plataforma/web');

const ESTAGIO: PerfilEquipe = {
  id: 'p-est', nome: 'Estagiário', descricao: 'Perfil de exemplo.', acessoTotal: false, sistema: false, ativo: true,
  permissoes: ['ALUNO_LER'], usuarios: 3, versao: 3,
};
const DO_OUTRO: PerfilEquipe = { ...ESTAGIO, descricao: 'Mudada por outra pessoa.', versao: 4 };

const campo = (raiz: Raiz, rotulo: string) => raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onChangeText === 'function')[0];
const botoes = (raiz: Raiz, rotulo: string) => raiz.root.findAll((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
async function tocar(raiz: Raiz, rotulo: string) {
  const alvo = botoes(raiz, rotulo)[0];
  if (!alvo) throw new Error(`Não achei “${rotulo}”.`);
  await Renderer.act(async () => { (alvo.props.onPress as () => void)(); });
}

async function conflitar() {
  mockAlterar.mockRejectedValueOnce(new ErroApi(409, 'CONFLITO_EDICAO', 'Outra pessoa alterou; recarregue.')).mockResolvedValue(DO_OUTRO);
  mockListar.mockResolvedValue([DO_OUTRO]);
  let raiz!: Raiz;
  await Renderer.act(async () => { raiz = Renderer.create(<EditorDePerfil inicial={ESTAGIO} catalogo={[]} />); });
  await Renderer.act(async () => { (campo(raiz, 'Nome do perfil').props.onChangeText as (t: string) => void)('Estagiário da manhã'); });
  await tocar(raiz, 'Salvar perfil');
  return raiz;
}

beforeEach(() => jest.clearAllMocks());

test('no conflito o digitado fica, avisa e salvar de novo sem escolher não usa a versão nova', async () => {
  const raiz = await conflitar();
  expect(campo(raiz, 'Nome do perfil').props.value).toBe('Estagiário da manhã');
  expect(mockAvisar).toHaveBeenCalledWith(expect.stringContaining('Outra pessoa alterou'), 'perigo');
  expect(botoes(raiz, 'Manter as minhas alterações')).not.toHaveLength(0);
  await tocar(raiz, 'Salvar perfil');
  expect(mockAlterar.mock.calls[1][1].versao).toBe(3);
});

test('"Manter as minhas alterações" salva o digitado com a versão nova', async () => {
  const raiz = await conflitar();
  await tocar(raiz, 'Manter as minhas alterações');
  expect(campo(raiz, 'Nome do perfil').props.value).toBe('Estagiário da manhã');
  expect(botoes(raiz, 'Manter as minhas alterações')).toHaveLength(0);
  await tocar(raiz, 'Salvar perfil');
  expect(mockAlterar.mock.calls[1][1]).toMatchObject({ nome: 'Estagiário da manhã', versao: 4 });
});

test('"Recarregar versão atual" troca os campos pelo que está salvo', async () => {
  const raiz = await conflitar();
  await tocar(raiz, 'Recarregar versão atual');
  expect(campo(raiz, 'Nome do perfil').props.value).toBe('Estagiário');
  expect(campo(raiz, 'Descrição').props.value).toBe('Mudada por outra pessoa.');
});

test('perfil excluído ou busca que falha: o digitado fica', async () => {
  const raiz = await conflitar();
  mockListar.mockResolvedValueOnce([]);
  await tocar(raiz, 'Recarregar versão atual');
  expect(mockAvisar).toHaveBeenLastCalledWith(expect.stringContaining('excluído'), 'perigo');
  mockListar.mockRejectedValueOnce(new ErroApi(500, 'ERRO', 'Falhou.'));
  await tocar(raiz, 'Manter as minhas alterações');
  expect(campo(raiz, 'Nome do perfil').props.value).toBe('Estagiário da manhã');
});
