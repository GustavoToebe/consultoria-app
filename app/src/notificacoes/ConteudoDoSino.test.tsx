/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import type { ItemDoSino } from '../api/tipos';
import { nomeDoSino } from './BotaoDoSino';
import { ConteudoDoSino } from './ConteudoDoSino';
import type { Sino } from './sino';
import type { useListaDoSino } from './useListaDoSino';

// Peças de fora (tema, sessão, abas, botões, folha): aqui importa o que o miolo do sino decide ao tocar e quando.
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: new Proxy({}, { get: () => '#000' }) }) }));
let mockPapel: 'TREINADOR' | 'ALUNO' = 'TREINADOR';
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ usuario: { id: 'u1', papel: mockPapel } }) }));
let mockSino: Sino;
jest.mock('./sino', () => ({ useSino: () => mockSino }));
jest.mock('../ui/Navegacao', () => ({ BotaoDoTopo: () => null, useMenuLateral: () => ({ trilho: false }) }));
jest.mock('../ui/Texto', () => {
  const { Text: T } = require('react-native') as typeof import('react-native');
  return { Texto: ({ children }: { children?: ReactNode }) => <T>{children}</T> };
});
jest.mock('../ui/Abas', () => {
  const { View: V } = require('react-native') as typeof import('react-native');
  return { Abas: ({ children, depois }: { children?: ReactNode; depois?: ReactNode }) => <V>{depois}{children}</V> };
});
jest.mock('../ui/Botao', () => {
  const { Pressable: P } = require('react-native') as typeof import('react-native');
  return {
    Botao: ({ rotulo, aoTocar, desabilitado, motivo }: { rotulo: string; aoTocar: () => void; desabilitado?: boolean; motivo?: string }) => (
      <P accessibilityRole="button" accessibilityLabel={rotulo} accessibilityHint={desabilitado ? motivo : undefined} disabled={desabilitado} onPress={aoTocar} />
    ),
  };
});
jest.mock('../ui/Estados', () => {
  const { Text: T } = require('react-native') as typeof import('react-native');
  return {
    Carregando: ({ texto }: { texto?: string }) => <T>{texto}</T>,
    Vazio: ({ titulo, texto }: { titulo?: string; texto: string }) => <T>{`${titulo ?? ''}|${texto}`}</T>,
    MensagemErro: ({ texto }: { texto: string }) => <T>{texto}</T>,
  };
});
jest.mock('./FolhaDoComunicado', () => {
  const { Pressable: P } = require('react-native') as typeof import('react-native');
  return {
    FolhaDoComunicado: ({ item, aoMarcar }: { item: ItemDoSino; aoMarcar: () => void }) => (
      <P testID={`folha-${item.id}`} accessibilityLabel="Marcar como lido" onPress={aoMarcar} />
    ),
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (id: string, extra: Partial<ItemDoSino> = {}): ItemDoSino => ({
  id, origem: 'NOTIFICACAO', tipo: 'PLANO_LIBERADO', titulo: `Aviso ${id}`, texto: 'Texto fixo.', corpo: null, destino: null, urgente: false,
  criadaEm: new Date().toISOString(), lida: false, ...extra,
});

type Lista = ReturnType<typeof useListaDoSino>;
function lista(itens: ItemDoSino[], extra: Partial<Lista> = {}): Lista {
  return {
    itens, situacao: 'pronta', erro: undefined, temMais: false, carregandoMais: false, erroAoCarregarMais: false,
    carregarMais: jest.fn(), recarregar: jest.fn(), marcar: jest.fn(), marcarTodas: jest.fn(), ...extra,
  };
}

function montar(l: Lista, irPara = jest.fn()) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<ConteudoDoSino lista={l} irPara={irPara} />); });
  return { r, irPara };
}
const tocarNo = (r: ReactTestRenderer, testID: string) => act(() => { r.root.findByProps({ testID }).props.onPress(); });
const botao = (r: ReactTestRenderer, nome: string): ReactTestInstance =>
  r.root.find((n) => n.props.accessibilityLabel === nome && typeof n.props.onPress === 'function');
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);

beforeEach(() => {
  mockPapel = 'TREINADOR';
  mockSino = { total: 0, online: true, aberto: true, abrir: jest.fn(), fechar: jest.fn(), descontar: jest.fn(), recontar: jest.fn() };
});

it('aviso com destino interno marca como lido e vai à tela; destino de fora só marca', () => {
  const interno = item('a', { destino: '/treinador/atualizacoes' });
  const externo = item('b', { destino: 'https://fora.exemplo/x' });
  const l = lista([interno, externo]);
  const { r, irPara } = montar(l);
  tocarNo(r, 'item-do-sino-a');
  expect(l.marcar).toHaveBeenCalledWith(interno);
  expect(irPara).toHaveBeenCalledWith('/treinador/atualizacoes');
  tocarNo(r, 'item-do-sino-b');
  expect(l.marcar).toHaveBeenCalledWith(externo);
  expect(irPara).toHaveBeenCalledTimes(1);
});

it('comunicado abre a folha sem marcar; "Marcar como lido" da folha marca', () => {
  const comunicado = item('c', { origem: 'COMUNICADO', tipo: 'COMUNICADO', corpo: '## Título\n\nCorpo.' });
  const l = lista([comunicado]);
  const { r } = montar(l);
  tocarNo(r, 'item-do-sino-c');
  expect(l.marcar).not.toHaveBeenCalled();
  tocarNo(r, 'folha-c');
  expect(l.marcar).toHaveBeenCalledWith(comunicado);
  expect(r.root.findAll((n) => n.props.testID === 'folha-c')).toHaveLength(0);
});

it('"Marcar todas como lidas" some sem nada por ler e fica desabilitado com o motivo sem internet', () => {
  const { r } = montar(lista([item('a', { lida: true })]));
  expect(r.root.findAll((n) => n.props.accessibilityLabel === 'Marcar todas como lidas')).toHaveLength(0);
  mockSino = { ...mockSino, online: false, total: 2 };
  const semRede = montar(lista([], { situacao: 'sem-internet' })).r;
  expect(botao(semRede, 'Marcar todas como lidas').props.accessibilityHint).toBe('Sem internet: marque quando a conexão voltar.');
  expect(textos(semRede).some((t) => t.startsWith('Sem internet|'))).toBe(true);
});

it('com não lidas, "Marcar todas como lidas" chama a lista', () => {
  mockSino = { ...mockSino, total: 3 };
  const l = lista([item('a')]);
  const { r } = montar(l);
  act(() => { botao(r, 'Marcar todas como lidas').props.onPress(); });
  expect(l.marcarTodas).toHaveBeenCalled();
});

it('vazio diz o porquê por mockPapel; erro mostra a mensagem; "Carregar mais antigas" só com mais páginas', () => {
  expect(textos(montar(lista([])).r).some((t) => t.includes('comunicados e novidades do app'))).toBe(true);
  mockPapel = 'ALUNO';
  expect(textos(montar(lista([])).r).some((t) => t.includes('Avisos do seu plano'))).toBe(true);
  const comErro = montar(lista([], { situacao: 'erro' })).r;
  expect(textos(comErro).some((t) => t.startsWith('Não deu para carregar os avisos'))).toBe(true);
  // Sem a lista não há como dizer "nenhuma por ler": o botão some.
  expect(comErro.root.findAll((n) => n.props.accessibilityLabel === 'Marcar todas como lidas')).toHaveLength(0);
  const l = lista([item('a')], { temMais: true });
  const { r } = montar(l);
  act(() => { botao(r, 'Carregar mais antigas').props.onPress(); });
  expect(l.carregarMais).toHaveBeenCalled();
});

it('o nome do sino diz quantas não lidas, e "Notificações" sem nenhuma', () => {
  expect(nomeDoSino(0)).toBe('Notificações');
  expect(nomeDoSino(1)).toBe('1 notificação não lida');
  expect(nomeDoSino(150)).toBe('Mais de 99 notificações não lidas');
});
