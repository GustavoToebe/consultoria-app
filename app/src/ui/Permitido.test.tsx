/* eslint-disable @typescript-eslint/no-require-imports */
import { GuardaDePermissao } from './Permitido';

// O endereço simulado é outro de propósito: a guarda segue a rota do navegador.
let mockRota: object = { name: 'index' };
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => `vai para ${href}`,
  router: { replace: jest.fn() },
  usePathname: () => '/treinador',
  Navigator: { useContext: () => ({ contextKey: '/treinador', state: { index: 0, routes: [mockRota] } }) },
}));
let mockPermissoes: string[] = [];
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: (c: string) => mockPermissoes.includes(c) }) }));
jest.mock('./Estados', () => ({ SemPermissao: () => 'Sem acesso', ModuloDesligado: () => null }));
jest.mock('./Tela', () => ({ Tela: ({ children }: { children: unknown }) => children }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const React = require('react') as typeof import('react');

const desenhado = (rota: object, permissoes: string[]) => {
  mockRota = rota;
  mockPermissoes = permissoes;
  let tela!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => { tela = Renderer.create(React.createElement(GuardaDePermissao, null, 'conteúdo')); });
  const texto = tela.toJSON();
  Renderer.act(() => tela.unmount());
  return texto;
};

test('decide pela rota que o Slot desenha, não pelo endereço', () => {
  expect(desenhado({ name: 'sem-registro' }, ['PAINEL_VER', 'ALUNO_LER'])).toBe('Sem acesso');
  expect(desenhado({ name: 'sem-registro' }, ['PAINEL_VER', 'ALUNO_LER', 'REGISTRO_LER'])).toBe('conteúdo');
});

// Layout aninhado: o item vem no `state` da rota ou, antes de o navegador de dentro montar, em `params.screen`.
test.each([
  { name: 'configuracoes', state: { routes: [{ name: '[item]', params: { item: 'equipe-membros' } }] } },
  { name: 'configuracoes', params: { screen: '[item]', params: { item: 'equipe-membros' } } },
])('item de layout aninhado usa a permissão do item (%o)', (rota) => {
  expect(desenhado(rota, ['PAINEL_VER'])).toBe('vai para /treinador/configuracoes');
  expect(desenhado(rota, ['EQUIPE_LER'])).toBe('conteúdo');
});
