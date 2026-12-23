/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import type { ItemDoSino } from '../api/tipos';
import { NOVIDADES_FICTICIAS } from '../novidades/ficticias';
import type { NovidadesDoPainel } from '../novidades/estadoDasNovidades';
import { visiveisPara } from '../novidades/regras';
import { nomeDoSino } from './BotaoDoSino';
import { ConteudoDoSino } from './ConteudoDoSino';
import type { Sino } from './sino';
import type { useListaDoSino } from './useListaDoSino';

// Peças de fora (tema, sessão, abas, botões, folha): aqui importa o que o miolo do sino decide ao tocar e quando.
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: new Proxy({}, { get: () => '#000' }), identificacao: new Proxy({}, { get: () => ({ cor: '#000', fundo: '#000' }) }) }) }));
let mockPapel: 'TREINADOR' | 'ALUNO' = 'TREINADOR';
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ usuario: { id: 'u1', papel: mockPapel } }) }));
let mockSino: Sino;
jest.mock('./sino', () => ({ useSino: () => mockSino }));
let mockNovidades: NovidadesDoPainel;
jest.mock('../novidades/estadoDasNovidades', () => ({ useNovidades: () => mockNovidades }));
jest.mock('../ui/Navegacao', () => ({ BotaoDoTopo: () => null, useMenuLateral: () => ({ trilho: false }) }));
jest.mock('../ui/Texto', () => {
  const { Text: T } = require('react-native') as typeof import('react-native');
  return { Texto: ({ children }: { children?: ReactNode }) => <T>{children}</T> };
});
jest.mock('../ui/Abas', () => {
  const { Pressable: P, View: V } = require('react-native') as typeof import('react-native');
  return {
    Abas: ({ children, abas, aoMudar }: { children?: ReactNode; abas: { valor: string; rotulo: string; contagem?: number }[]; aoMudar: (v: string) => void }) => (
      <V>{abas.map((a) => <P key={a.valor} accessibilityLabel={`${a.rotulo} ${a.contagem ?? 'sem número'}`} testID={`aba-${a.valor}`} onPress={() => aoMudar(a.valor)} />)}{children}</V>
    ),
  };
});
jest.mock('../ui/ChipsDeFiltro', () => {
  const { Pressable: P } = require('react-native') as typeof import('react-native');
  return {
    ChipsMultiplos: ({ opcoes, marcados, aoMudar }: { opcoes: { valor: string; rotulo: string }[]; marcados: string[]; aoMudar: (m: string[]) => void }) => (
      <P accessibilityLabel={opcoes[0].rotulo} onPress={() => aoMudar(marcados.length ? [] : [opcoes[0].valor])} />
    ),
  };
});
jest.mock('../ui/IconeBotao', () => {
  const { Pressable: P } = require('react-native') as typeof import('react-native');
  return { IconeBotao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) => <P accessibilityLabel={rotulo} onPress={aoTocar} /> };
});
jest.mock('../treinador/FolhaDeAcoes', () => {
  const { Pressable: P } = require('react-native') as typeof import('react-native');
  return { FolhaDeAcoes: ({ acoes }: { acoes: { rotulo: string; aoTocar: () => void }[] }) => <>{acoes.map((a) => <P key={a.rotulo} accessibilityLabel={a.rotulo} onPress={a.aoTocar} />)}</> };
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
  const { View: V } = require('react-native') as typeof import('react-native');
  return {
    FolhaDoComunicado: ({ item }: { item: ItemDoSino }) => <V testID={`folha-${item.id}`} />,
    FolhaDaNovidade: ({ id }: { id: string }) => <V testID={`folha-${id}`} />,
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (id: string, extra: Partial<ItemDoSino> = {}): ItemDoSino => ({
  id, origem: 'NOTIFICACAO', tipo: 'PLANO_LIBERADO', titulo: `Aviso ${id}`, texto: 'Texto fixo.', corpo: null, destino: null, urgente: false,
  criadaEm: new Date().toISOString(), lida: false, ...extra,
});

type Lista = ReturnType<typeof useListaDoSino>;
function lista(avisos: ItemDoSino[], extra: Partial<Lista> = {}): Lista {
  return {
    avisos, situacao: 'pronta', erro: undefined, temMais: false, carregandoMais: false, erroAoCarregarMais: false,
    carregarMais: jest.fn(), recarregar: jest.fn(), marcar: jest.fn(), desmarcar: jest.fn(), marcarTodas: jest.fn(), ...extra,
  };
}

function montar(l: Lista, irPara = jest.fn()) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<ConteudoDoSino lista={l} irPara={irPara} />); });
  return { r, irPara };
}
const tocarNo = (r: ReactTestRenderer, testID: string) =>
  act(() => { r.root.find((n) => n.props.testID === testID && typeof n.props.onPress === 'function').props.onPress(); });
const botoes = (r: ReactTestRenderer, nome: string): ReactTestInstance[] =>
  r.root.findAll((n) => n.props.accessibilityLabel === nome && typeof n.props.onPress === 'function');
const tocar = (r: ReactTestRenderer, nome: string) => act(() => { botoes(r, nome)[0].props.onPress(); });
const temId = (r: ReactTestRenderer, testID: string) => r.root.findAll((n) => n.props.testID === testID).length > 0;
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);
const chamou = (f: unknown) => (f as jest.Mock).mock.calls;

beforeEach(() => {
  mockPapel = 'TREINADOR';
  mockSino = { total: 0, temNovidade: false, online: true, aberto: true, abrir: jest.fn(), fechar: jest.fn(), descontar: jest.fn(), recontar: jest.fn() };
  const daEquipe = visiveisPara(NOVIDADES_FICTICIAS, () => true, false);
  mockNovidades = {
    lista: daEquipe, estado: { vistas: new Set(), adiadoHoje: false }, naoVistas: daEquipe, marcarVistas: jest.fn(), desmarcarVistas: jest.fn(async () => undefined), adiar: jest.fn(),
  };
});

it('aviso com destino interno marca como lido e vai à tela; destino de fora só marca', () => {
  const l = lista([item('a', { destino: '/treinador/atualizacoes' }), item('b', { destino: 'https://fora.exemplo/x' })]);
  const { r, irPara } = montar(l);
  tocarNo(r, 'item-do-sino-a');
  expect(chamou(l.marcar).at(-1)[0]).toMatchObject({ id: 'a', naoLidas: ['a'] });
  expect(irPara).toHaveBeenCalledWith('/treinador/atualizacoes');
  tocarNo(r, 'item-do-sino-b');
  expect(chamou(l.marcar).at(-1)[0]).toMatchObject({ id: 'b' });
  expect(irPara).toHaveBeenCalledTimes(1);
});

it('comunicado abre o texto e já conta como lido', () => {
  const l = lista([item('c', { origem: 'COMUNICADO', tipo: 'COMUNICADO', corpo: '## Título\n\nCorpo.' })]);
  const { r } = montar(l);
  tocarNo(r, 'item-do-sino-c');
  expect(chamou(l.marcar)).toHaveLength(1);
  expect(temId(r, 'folha-c')).toBe(true);
});

it('cada aba tem a própria contagem: a de "Para você" não soma as novidades', () => {
  mockSino = { ...mockSino, total: 3 };
  const { r } = montar(lista([item('a')]));
  expect(botoes(r, 'Para você 3')).not.toHaveLength(0);
  expect(botoes(r, `Novidades ${mockNovidades.naoVistas.length}`)).not.toHaveLength(0);
  const soNovidades = montar(lista([item('a', { lida: true })])).r;
  mockSino = { ...mockSino, total: 0 };
  act(() => { soNovidades.update(<ConteudoDoSino lista={lista([item('a', { lida: true })])} irPara={jest.fn()} />); });
  expect(botoes(soNovidades, 'Para você sem número')).not.toHaveLength(0);
});

it('"Novidades" mostra as do app por semana e o destaque na própria linha, sem a interna nem a do aluno', () => {
  const l = lista([item('a')]);
  const { r, irPara } = montar(l);
  tocarNo(r, 'aba-novidades');
  expect(temId(r, 'item-do-sino-a')).toBe(false);
  expect(temId(r, 'item-do-sino-nov-teste-interna')).toBe(false);
  expect(textos(r).some((t) => t.includes('fictícia só do aluno'))).toBe(false);
  tocarNo(r, 'item-do-sino-semana-2026-11-30');
  expect(irPara).toHaveBeenCalledWith('/treinador/novidades?semana=2026-11-30');
  tocarNo(r, 'item-do-sino-nov-teste-agenda-nova');
  expect(temId(r, 'folha-nov-teste-agenda-nova')).toBe(true);
  expect(chamou(l.marcar)).toHaveLength(2);
});

it('"Só não lidas" esconde as lidas nas duas abas; sem nenhuma, "Tudo em dia por aqui."', () => {
  mockNovidades = { ...mockNovidades, estado: { vistas: new Set(mockNovidades.lista.map((n) => n.id)), adiadoHoje: false }, naoVistas: [] };
  const { r } = montar(lista([item('a'), item('b', { lida: true })]));
  tocar(r, 'Só não lidas');
  expect([temId(r, 'item-do-sino-a'), temId(r, 'item-do-sino-b')]).toEqual([true, false]);
  tocarNo(r, 'aba-novidades');
  expect(textos(r)).toContain('|Tudo em dia por aqui.');
});

it('filtrando, com o que falta ler nas páginas seguintes, oferece carregar em vez de dizer que está em dia', () => {
  mockSino = { ...mockSino, total: 2 };
  const l = lista([item('b', { lida: true })], { temMais: true });
  const { r } = montar(l);
  tocar(r, 'Só não lidas');
  expect(textos(r)).not.toContain('|Tudo em dia por aqui.');
  tocar(r, 'Carregar mais antigas');
  expect(l.carregarMais).toHaveBeenCalled();
});

it('o "…" devolve a lida a não lida e marca a não lida sem abrir', () => {
  const l = lista([item('a'), item('b', { lida: true })]);
  const { r, irPara } = montar(l);
  tocar(r, 'Mais ações: Aviso b');
  tocar(r, 'Marcar como não lida');
  expect(chamou(l.desmarcar)[0][0]).toMatchObject({ id: 'b', ids: ['b'] });
  tocar(r, 'Mais ações: Aviso a');
  tocar(r, 'Marcar como lida');
  expect(chamou(l.marcar)[0][0]).toMatchObject({ id: 'a' });
  expect(irPara).not.toHaveBeenCalled();
});

it('"Marcar todas como lidas" vale para a aba aberta, some sem nada por ler e, sem internet, diz o motivo', () => {
  mockSino = { ...mockSino, total: 3 };
  const l = lista([item('a')]);
  const { r } = montar(l);
  tocar(r, 'Marcar todas como lidas');
  tocarNo(r, 'aba-novidades');
  tocar(r, 'Marcar todas como lidas');
  expect(chamou(l.marcarTodas)).toEqual([['para-voce'], ['novidades']]);

  mockSino = { ...mockSino, total: 0 };
  expect(botoes(montar(lista([item('a', { lida: true })])).r, 'Marcar todas como lidas')).toHaveLength(0);
  mockSino = { ...mockSino, online: false, total: 2 };
  const semRede = montar(lista([], { situacao: 'sem-internet' })).r;
  expect(botoes(semRede, 'Marcar todas como lidas')[0].props.accessibilityHint).toBe('Sem internet: marque quando a conexão voltar.');
  expect(textos(semRede).some((t) => t.startsWith('Sem internet|'))).toBe(true);
});

it('vazio do treinador e do aluno; o aluno não tem abas; erro mostra a mensagem e as novidades seguem', () => {
  expect(textos(montar(lista([])).r)).toContain('|Tudo em dia por aqui.');
  const comErro = montar(lista([], { situacao: 'erro' })).r;
  expect(textos(comErro).some((t) => t.startsWith('Não deu para carregar os avisos'))).toBe(true);
  tocarNo(comErro, 'aba-novidades');
  expect(temId(comErro, 'item-do-sino-nov-teste-agenda-nova')).toBe(true);
  mockPapel = 'ALUNO';
  const aluno = montar(lista([])).r;
  expect(textos(aluno).some((t) => t.includes('Avisos do seu plano'))).toBe(true);
  expect(temId(aluno, 'aba-novidades')).toBe(false);
});

it('o nome do sino diz quantas não lidas; só com novidade, diz que há uma; sem nada, "Notificações"', () => {
  expect(nomeDoSino(0)).toBe('Notificações');
  expect(nomeDoSino(0, true)).toBe('Notificações, novidade do app não lida');
  expect(nomeDoSino(1, true)).toBe('1 notificação não lida');
  expect(nomeDoSino(150)).toBe('Mais de 99 notificações não lidas');
});
