/* eslint-disable @typescript-eslint/no-require-imports */
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { ListaComIcones, type ItemComIcone } from './ListaComIcones';

jest.mock('./Texto', () => {
  const { Text } = require('react-native') as typeof import('react-native');
  return { Texto: ({ children }: { children?: ReactNode }) => <Text>{children}</Text> };
});
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const Icone = (() => null) as unknown as LucideIcon;
const itens = (n: number): ItemComIcone[] => Array.from({ length: n }, (_, i) => ({ icone: Icone, texto: `Regra ${i + 1}` }));

function montar(n: number, colunas?: 1 | 2 | 4) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<ListaComIcones itens={itens(n)} colunas={colunas} />); });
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

it('a última linha divide a largura: 5 em 4 colunas = 3 + 2; 3 em 2 = 2 + 1', () => {
  expect(linhas(montar(5, 4))).toEqual([3, 2]);
  expect(linhas(montar(3, 2))).toEqual([2, 1]);
});

it('menos itens que colunas: uma linha só com os que há', () => {
  expect(linhas(montar(2, 4))).toEqual([2]);
});

it('texto com link no meio (ReactNode) é aceito', () => {
  let r!: ReactTestRenderer;
  act(() => { r = create(<ListaComIcones itens={[{ icone: Icone, texto: <>em <>Cobranças</></> }]} />); });
  expect(comPapel(r, 'listitem')).toHaveLength(1);
});
