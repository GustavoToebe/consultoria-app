/* eslint-disable @typescript-eslint/no-require-imports */
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { colunasAutomaticas, comIcones, ListaComIcones, type ItemComIcone } from './ListaComIcones';

jest.mock('./Texto', () => {
  const { Text } = require('react-native') as typeof import('react-native');
  return { Texto: ({ children }: { children?: ReactNode }) => <Text>{children}</Text> };
});
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const Icone = (() => null) as unknown as LucideIcon;
const itens = (n: number): ItemComIcone[] => Array.from({ length: n }, (_, i) => ({ icone: Icone, texto: `Regra ${i + 1}` }));

function montar(n: number, colunas?: 1 | 2 | 3 | 4 | 'auto', extra: Partial<Parameters<typeof ListaComIcones>[0]> = {}) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<ListaComIcones itens={itens(n)} colunas={colunas} {...extra} />); });
  return r;
}

const comPapel = (r: ReactTestRenderer, papel: string) => r.root.findAll((n) => String(n.type) === 'View' && n.props.role === papel);
/** As linhas do arranjo em colunas (`flexDirection: row`) e quantos itens cada uma tem. */
const linhas = (r: ReactTestRenderer) =>
  r.root.findAll((n) => String(n.type) === 'View' && n.props.role === undefined && StyleSheet.flatten(n.props.style)?.flexDirection === 'row')
    .map((l: ReactTestInstance) => l.findAll((n) => String(n.type) === 'View' && n.props.role === 'listitem').length);
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'Text').map((t) => t.props.children);

it('é uma lista com um item por regra, cada um com o ícone e o texto, na ordem', () => {
  const r = montar(4, 2);
  expect(comPapel(r, 'list')).toHaveLength(1);
  expect(comPapel(r, 'listitem')).toHaveLength(4);
  expect(textos(r)).toEqual(['Regra 1', 'Regra 2', 'Regra 3', 'Regra 4']);
  for (const item of comPapel(r, 'listitem')) expect(item.findAll((n) => n.type === Icone)).toHaveLength(1);
});

it('o ícone é decorativo e na cor do texto suave', () => {
  const r = montar(1);
  const icone = r.root.find((n) => n.type === Icone);
  expect(icone.props['aria-hidden']).toBe(true);
  expect(icone.props.color).toBe(require('../tema/tokens').CLARO.textoSuave);
});

it('sem colunas (ou 1): um embaixo do outro, sem linhas', () => {
  expect(linhas(montar(4))).toEqual([]);
  expect(linhas(montar(4, 1))).toEqual([]);
  expect(comPapel(montar(4, 1), 'listitem')).toHaveLength(4);
});

it('4 em 2 colunas: duas linhas de 2; 4 em 4: uma linha', () => {
  expect(linhas(montar(4, 2))).toEqual([2, 2]);
  expect(linhas(montar(4, 4))).toEqual([4]);
});

it('linha incompleta: 5 em 4 colunas = 3 + 2; 3 em 2 = 2 + 1', () => {
  expect(linhas(montar(5, 4))).toEqual([3, 2]);
  expect(linhas(montar(3, 2))).toEqual([2, 1]);
});

it('os itens não se espalham (22/12): até 420 px cada, e a linha incompleta segue as colunas da de cima', () => {
  const celulasPorLinha = (r: ReactTestRenderer) => r.root
    .findAll((n) => String(n.type) === 'View' && n.props.role === undefined && StyleSheet.flatten(n.props.style)?.flexDirection === 'row')
    .map((l) => l.findAll((n) => String(n.type) === 'View' && StyleSheet.flatten(n.props.style)?.maxWidth === 420).length);
  for (const n of [2, 3, 4]) expect(celulasPorLinha(montar(n, 4))).toEqual([n]);
  expect(celulasPorLinha(montar(5, 4))).toEqual([3, 3]);
  expect(celulasPorLinha(montar(3, 2))).toEqual([2, 2]);
});

it('menos itens que colunas: uma linha só com os que há', () => {
  expect(linhas(montar(2, 4))).toEqual([2]);
});

it('texto com link no meio (ReactNode) é aceito', () => {
  let r!: ReactTestRenderer;
  act(() => { r = create(<ListaComIcones itens={[{ icone: Icone, texto: <>em <>Cobranças</></> }]} />); });
  expect(comPapel(r, 'listitem')).toHaveLength(1);
});

it('3 colunas: 7 itens = 3 + 2 + 2, sem buraco', () => {
  expect(linhas(montar(7, 3))).toEqual([3, 2, 2]);
});

it('tom: aviso e perigo pintam só o ícone; o item sobrescreve o da lista', () => {
  const { CLARO } = require('../tema/tokens');
  expect(montar(1, 1, { tom: 'aviso' }).root.find((n) => n.type === Icone).props.color).toBe(CLARO.atencao);
  expect(montar(1, 1, { tom: 'perigo' }).root.find((n) => n.type === Icone).props.color).toBe(CLARO.perigo);
  let r!: ReactTestRenderer;
  act(() => { r = create(<ListaComIcones tom="aviso" itens={[{ icone: Icone, texto: 'a', tom: 'perigo' }]} />); });
  expect(r.root.find((n) => n.type === Icone).props.color).toBe(CLARO.perigo);
});

it('título opcional: grupo nomeado com o rótulo acima da lista', () => {
  const r = montar(2, 1, { titulo: 'Como cobrar' });
  const grupo = comPapel(r, 'group');
  expect(grupo).toHaveLength(1);
  expect(grupo[0].props['aria-label']).toBe('Como cobrar');
  expect(textos(r)[0]).toBe('Como cobrar');
  expect(comPapel(montar(2), 'group')).toHaveLength(0);
});

it('auto: sem largura é 1 coluna; com largura escolhe até 4 e nunca deixa linha incompleta', () => {
  expect(colunasAutomaticas(undefined, 4)).toBe(1);
  expect(colunasAutomaticas(1000, 1)).toBe(1);
  expect(colunasAutomaticas(1200, 4)).toBe(4);
  expect(colunasAutomaticas(1200, 6)).toBeLessThanOrEqual(4);
  expect(colunasAutomaticas(300, 4)).toBe(1);
  expect(linhas(montar(4, 'auto', { larguraDisponivel: 1200 }))).toEqual([4]);
  expect(linhas(montar(4, 'auto'))).toEqual([]);
});

describe('comIcones', () => {
  it('junta cada frase ao ícone da mesma posição; tamanho diferente não compila', () => {
    const Outro = (() => null) as unknown as LucideIcon;
    expect(comIcones(['A.', 'B.'] as const, [Icone, Outro])).toEqual([{ icone: Icone, texto: 'A.' }, { icone: Outro, texto: 'B.' }]);
    // @ts-expect-error um ícone a menos que as frases
    comIcones(['A.', 'B.'] as const, [Icone]);
    // @ts-expect-error um ícone a mais que as frases
    comIcones(['A.'] as const, [Icone, Outro]);
  });
});

it('compacta: vão de lista (8 px) entre os itens e as linhas; sem a prop, o vão de parágrafo (24 px)', () => {
  const vaoDa = (r: ReactTestRenderer) => StyleSheet.flatten(comPapel(r, 'list')[0].props.style).gap;
  expect(vaoDa(montar(2))).toBe(24);
  expect(vaoDa(montar(2, 1, { compacta: true }))).toBe(8);
  const linha = (r: ReactTestRenderer) => r.root.find((n) => String(n.type) === 'View' && n.props.role === undefined && StyleSheet.flatten(n.props.style)?.flexDirection === 'row');
  expect(StyleSheet.flatten(linha(montar(2, 2, { compacta: true })).props.style).gap).toBe(8);
  expect(StyleSheet.flatten(linha(montar(2, 2)).props.style).gap).toBe(24);
});
