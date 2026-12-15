/* eslint-disable @typescript-eslint/no-require-imports */
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { chaveDoGlossario, GlossarioDeMetricas, type MetricaDoGlossario } from './GlossarioDeMetricas';

jest.mock('./Texto', () => {
  const { Text } = require('react-native') as typeof import('react-native');
  return { Texto: ({ children }: { children?: ReactNode }) => <Text>{children}</Text> };
});
jest.mock('./DicaDeTexto', () => ({ DicaDeTexto: () => null }));
/** O cartão só no que importa aqui: o estado vem de quem chama (`recolhido`) e o título alterna (`aoAlternar`). */
jest.mock('./Cartao', () => {
  const { Pressable, Text, View } = require('react-native') as typeof import('react-native');
  return {
    Cartao: ({ titulo, recolhido, aoAlternar, children }: { titulo: string; recolhido: boolean; aoAlternar: () => void; children: ReactNode }) => (
      <View>
        <Pressable testID="titulo" aria-expanded={!recolhido} onPress={aoAlternar}><Text>{titulo}</Text></Pressable>
        {recolhido ? null : children}
      </View>
    ),
  };
});
/** Preferências guardadas "no aparelho": sobrevivem entre montagens, como o AsyncStorage. */
let mockGuardado: { paineisRecolhidos: string[] } = { paineisRecolhidos: [] };
jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({
    cores: require('../tema/tokens').CLARO,
    bordas: { bloco: 1 },
    preferencias: mockGuardado,
    escolherPreferencia: (p: { paineisRecolhidos: string[] }) => { mockGuardado = { ...mockGuardado, ...p }; },
  }),
}));
jest.mock('./useAreaDaTela', () => ({ useAreaDaTela: () => ({ faixa: 'larga', largura: 1400 }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const Icone = (() => null) as unknown as LucideIcon;
const metricas = (n: number): MetricaDoGlossario[] =>
  Array.from({ length: n }, (_, i) => ({ icone: Icone, termo: `Termo ${i + 1}`, explicacao: `Primeira frase ${i + 1}. Resto ${i + 1}.` }));

function montar(n = 3) {
  let r!: ReactTestRenderer;
  act(() => { r = create(<GlossarioDeMetricas titulo="Como contamos" chave="teste" metricas={metricas(n)} />); });
  return r;
}
const textos = (r: ReactTestRenderer) => r.root.findAll((n) => String(n.type) === 'Text').map((t) => [t.props.children].flat().join(''));
const ehView = (n: ReactTestInstance) => String(n.type) === 'View';
const itensDe = (n: ReactTestInstance) => n.findAll((m) => ehView(m) && m.props.role === 'listitem');
/** As linhas da grade (host `View` em `row`, sem papel, com itens dentro; o próprio item também é `row`, mas tem papel). */
const linhas = (r: ReactTestRenderer) =>
  r.root.findAll((n) => ehView(n) && n.props.role === undefined && StyleSheet.flatten(n.props.style)?.flexDirection === 'row' && itensDe(n).length > 0);
/** As células de uma linha: as `View` que crescem (flex 1) e embrulham um item. */
const celulas = (l: ReactTestInstance) =>
  l.findAll((m) => ehView(m) && m.props.role === undefined && StyleSheet.flatten(m.props.style)?.flex === 1 && itensDe(m).length === 1);

beforeEach(() => { mockGuardado = { paineisRecolhidos: [] }; });

it('nasce recolhido: só o título, sem as definições', () => {
  const r = montar();
  expect(r.root.findByProps({ testID: 'titulo' }).props['aria-expanded']).toBe(false);
  expect(textos(r)).toEqual(['Como contamos']);
});

it('abrir lembra o estado neste aparelho: montado de novo, já abre; fechar esquece', () => {
  const r = montar();
  act(() => r.root.findByProps({ testID: 'titulo' }).props.onPress());
  expect(mockGuardado.paineisRecolhidos).toEqual([chaveDoGlossario('teste')]);
  const outra = montar();
  expect(outra.root.findByProps({ testID: 'titulo' }).props['aria-expanded']).toBe(true);
  expect(textos(outra)).toContain('Termo 1');
  act(() => outra.root.findByProps({ testID: 'titulo' }).props.onPress());
  expect(mockGuardado.paineisRecolhidos).toEqual([]);
});

it('o estado é por bloco: abrir um não abre outro', () => {
  mockGuardado = { paineisRecolhidos: [chaveDoGlossario('outro')] };
  expect(montar().root.findByProps({ testID: 'titulo' }).props['aria-expanded']).toBe(false);
});

it.each([2, 3, 5, 6, 7])('sem buraco com %i itens: todos aparecem e cada linha divide a largura', (n) => {
  mockGuardado = { paineisRecolhidos: [chaveDoGlossario('teste')] };
  const r = montar(n);
  const ls = linhas(r);
  const tamanhos = ls.map((l) => itensDe(l).length);
  expect(tamanhos.reduce((a, b) => a + b, 0)).toBe(n);
  // A linha mais curta tem no máximo um item a menos que a mais longa, e toda célula cresce (flex 1): nenhuma coluna vazia.
  expect(Math.max(...tamanhos) - Math.min(...tamanhos)).toBeLessThanOrEqual(1);
  for (const l of ls) expect(celulas(l)).toHaveLength(itensDe(l).length);
});

it('definição longa: a primeira frase e "ver mais" no próprio item, que mostra o resto', () => {
  mockGuardado = { paineisRecolhidos: [chaveDoGlossario('teste')] };
  const r = montar(1);
  expect(textos(r)).toContain('Primeira frase 1.');
  expect(textos(r).join(' ')).not.toContain('Resto 1.');
  const botao = r.root.find((n) => n.props.accessibilityLabel === 'Ver mais: Termo 1' && typeof n.props.onPress === 'function');
  expect(botao.props['aria-expanded']).toBe(false);
  act(() => botao.props.onPress());
  expect(textos(r)).toContain('Primeira frase 1. Resto 1.');
  expect(r.root.find((n) => n.props.accessibilityLabel === 'Ver menos: Termo 1' && typeof n.props.onPress === 'function').props['aria-expanded']).toBe(true);
});
