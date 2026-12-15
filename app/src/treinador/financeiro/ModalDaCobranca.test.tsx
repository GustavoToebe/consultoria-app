/* eslint-disable @typescript-eslint/no-require-imports */
import type { CobrancaResponse } from '../../api/financeiroTipos';
import { larguraDoCorpoDoModal, ModalDaCobranca } from './ModalDaCobranca';

/**
 * Modal da cobrança (D18): a cobrança sai da lista de quem abriu (carregando, erro, não encontrada), o título leva o nome e
 * os botões do topo andam pela lista, parando nas pontas. Peças de `ui/` trocadas por versões mínimas; só dados fictícios.
 */
jest.mock('../../api/rotas', () => ({ buscarRecebimentoOnline: jest.fn(() => new Promise(() => undefined)) }));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ pode: () => true, recebimentoOnlineHabilitado: false }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

const h = (...a: unknown[]) => (require('react').createElement as (...x: unknown[]) => unknown)(...a);
const texto = (t: string) => h(require('react-native').Text, null, t);
jest.mock('../../ui/Folha', () => ({
  Folha: ({ titulo, acaoNoTopo, children }: { titulo: string; acaoNoTopo?: unknown; children?: unknown }) =>
    h(require('react-native').View, null, texto(`título: ${titulo}`), acaoNoTopo, children),
}));
jest.mock('../../ui/IconeBotao', () => ({
  IconeBotao: ({ rotulo, aoTocar, desabilitado }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean }) =>
    h(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar, disabled: desabilitado, accessibilityState: { disabled: !!desabilitado } }),
}));
jest.mock('../../ui/Estados', () => ({
  Carregando: ({ texto: t }: { texto: string }) => texto(t),
  MensagemErro: ({ texto: t }: { texto: string }) => texto(t),
  Vazio: ({ titulo }: { titulo: string }) => texto(titulo),
}));
jest.mock('./DetalheDaCobranca', () => ({ DetalheDaCobranca: ({ cobranca }: { cobranca: CobrancaResponse }) => texto(`detalhe ${cobranca.id}`) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const cobranca = (id: string, alunoNome: string) => ({ id, alunoNome, situacao: 'PAGA', tipo: 'MENSALIDADE', versao: 0 }) as CobrancaResponse;
const LISTA = [cobranca('c1', 'Ana Teste'), cobranca('c2', 'Bruno Teste'), cobranca('c3', 'Caio Teste')];
const IDS = LISTA.map((c) => c.id);

function montar(props: Partial<Parameters<typeof ModalDaCobranca>[0]>) {
  const aoTrocar = jest.fn();
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(h(ModalDaCobranca, {
      cobrancaId: 'c1', idsDaLista: IDS, aoTrocar, aoFechar: jest.fn(), aoMudou: jest.fn(), cobrancas: LISTA, ...props,
    }) as never);
  });
  const textos = () => raiz.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);
  const botao = (rotulo: string) => raiz.root.find((n) => n.props.accessibilityLabel === rotulo && typeof n.props.onPress === 'function');
  return { aoTrocar, textos, botao };
}

it('mostra a cobrança da lista com o nome no título', () => {
  const { textos } = montar({ cobrancaId: 'c2' });
  expect(textos()).toEqual(expect.arrayContaining(['título: Cobrança · Bruno Teste', 'detalhe c2']));
});

it('no meio da lista anda para os dois lados; nas pontas o botão fica desabilitado', () => {
  const meio = montar({ cobrancaId: 'c2' });
  Renderer.act(() => meio.botao('Cobrança anterior').props.onPress());
  Renderer.act(() => meio.botao('Próxima cobrança').props.onPress());
  expect(meio.aoTrocar.mock.calls).toEqual([['c1'], ['c3']]);
  expect(montar({ cobrancaId: 'c1' }).botao('Cobrança anterior').props.disabled).toBe(true);
  expect(montar({ cobrancaId: 'c3' }).botao('Próxima cobrança').props.disabled).toBe(true);
});

it('com uma cobrança só não há botões de navegar', () => {
  const { textos } = montar({ idsDaLista: ['c1'] });
  expect(textos()).toContain('detalhe c1');
  expect(() => montar({ idsDaLista: ['c1'] }).botao('Próxima cobrança')).toThrow();
});

it('carregando, erro ao carregar e não encontrada (fora da lista ou de outra consultoria)', () => {
  expect(montar({ cobrancas: undefined }).textos()).toEqual(expect.arrayContaining(['título: Cobrança', 'Carregando a cobrança…']));
  expect(montar({ cobrancas: undefined, erro: new Error('falhou') }).textos()).toContain('Não foi possível carregar a cobrança.');
  expect(montar({ cobrancaId: 'outra' }).textos()).toContain('Cobrança não encontrada');
});

it('a largura do corpo vem da janela: 760 centralizado no PC, a tela inteira no celular', () => {
  expect(larguraDoCorpoDoModal(1280)).toBe(760 - 32);
  expect(larguraDoCorpoDoModal(390)).toBe(390 - 32);
  expect(larguraDoCorpoDoModal(780)).toBe(780 - 64);
});
