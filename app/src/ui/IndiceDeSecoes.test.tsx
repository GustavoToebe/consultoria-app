/* eslint-disable @typescript-eslint/no-require-imports */
import type { ReactNode } from 'react';
import type { ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

import { IndiceDeSecoes, type ItemDeSecao } from './IndiceDeSecoes';

/**
 * O "Nesta página" em cartão: itens com número ou ícone, meta, pendência no nome acessível, o ativo com `aria-current`
 * e o fundo tonal da ação, o toque devolvendo a posição e o rodapé. Tema escuro fixo; cartão e texto de mentira.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO, bordas: { bloco: 1 } }) }));
jest.mock('./Cartao', () => ({
  Cartao: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, { testID: 'cartao' }, children),
}));
jest.mock('./Texto', () => ({
  Texto: ({ children, numberOfLines, testID, cor }: { children?: unknown; numberOfLines?: number; testID?: string; cor?: string }) =>
    require('react').createElement(require('react-native').Text, { numberOfLines, testID, style: { color: cor } }, children),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');
const { ESCURO } = require('../tema/tokens') as typeof import('../tema/tokens');
const { ScrollText } = require('lucide-react-native') as typeof import('lucide-react-native');

const ITENS: ItemDeSecao[] = [
  { chave: 'instrucoes', icone: ScrollText, titulo: 'Instruções', meta: '2 instruções' },
  { chave: 'secao:0', numero: 1, titulo: '✅ Alimentar', meta: '6 perguntas · 2 obrigatórias', pendencia: '1 pergunta sem texto' },
  { chave: 'secao:1', numero: 2, titulo: 'Rotina', meta: 'Sem pergunta' },
];

function montar(atual: number, aoEscolher = jest.fn(), rodape?: ReactNode): ReactTestRenderer {
  let raiz!: ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<IndiceDeSecoes itens={ITENS} atual={atual} aoEscolher={aoEscolher} aria="Seções do questionário" rodape={rodape} />);
  });
  return raiz;
}
const botoes = (raiz: ReactTestRenderer): ReactTestInstance[] => raiz.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.style === 'function');
const fundo = (b: ReactTestInstance) => RN.StyleSheet.flatten(b.props.style({ pressed: false, hovered: false })).backgroundColor;

describe('IndiceDeSecoes', () => {
  it('navegação com o nome dado, título "Nesta página" e um item de lista por seção', () => {
    const raiz = montar(0);
    expect(raiz.root.findAll((n) => n.props.role === 'navigation' && typeof n.type !== 'string')[0].props['aria-label']).toBe('Seções do questionário');
    expect(raiz.root.findAll((n) => n.type === RN.Text).some((t) => t.props.children === 'Nesta página')).toBe(true);
    expect(raiz.root.findAll((n) => n.props.role === 'listitem' && n.type === RN.View)).toHaveLength(3);
  });

  it('o nome do item tem título, meta e a pendência; o título (com emoji) vai inteiro, em até duas linhas', () => {
    const raiz = montar(0);
    expect(botoes(raiz).map((b) => b.props.accessibilityLabel)).toEqual([
      'Instruções, 2 instruções',
      '✅ Alimentar, 6 perguntas · 2 obrigatórias, a corrigir: 1 pergunta sem texto, seção 1 de 2',
      'Rotina, Sem pergunta, seção 2 de 2',
    ]);
    const titulo = raiz.root.findAll((n) => n.type === RN.Text && n.props.children === '✅ Alimentar')[0];
    expect(titulo.props.numberOfLines).toBe(2);
  });

  it('o ativo: aria-current e fundo acaoSuave; os outros sem fundo (o hover é o neutro `sobre`)', () => {
    const raiz = montar(1);
    const [a, b, c] = botoes(raiz);
    expect([a.props['aria-current'], b.props['aria-current'], c.props['aria-current']]).toEqual([undefined, 'location', undefined]);
    expect(fundo(b)).toBe(ESCURO.acaoSuave);
    expect(fundo(a)).toBe('transparent');
    expect(RN.StyleSheet.flatten(a.props.style({ pressed: false, hovered: true })).backgroundColor).toBe(ESCURO.sobre);
  });

  it('ao lado do título, "Seção N de M" só entre as numeradas; sem números, "N de M"; uma só, nada', () => {
    const onde = (raiz: ReactTestRenderer) => raiz.root.findAll((n) => n.props.testID === 'posicao-no-indice' && n.type === RN.Text).map((n) => n.props.children);
    expect(onde(montar(2))).toEqual(['Seção 2 de 2']);
    expect(onde(montar(0))).toEqual([]);
    expect(onde(montar(-1))).toEqual([]);
    let raiz!: ReactTestRenderer;
    Renderer.act(() => { raiz = Renderer.create(<IndiceDeSecoes itens={[{ chave: 'a', titulo: 'A' }, { chave: 'b', titulo: 'B' }]} atual={1} aoEscolher={jest.fn()} aria="Seções" />); });
    expect(onde(raiz)).toEqual(['2 de 2']);
    Renderer.act(() => { raiz = Renderer.create(<IndiceDeSecoes itens={[{ chave: 'a', titulo: 'A' }]} atual={0} aoEscolher={jest.fn()} aria="Seções" />); });
    expect(onde(raiz)).toEqual([]);
  });

  it('o que corrigir aparece em texto no item, em `perigo`, só onde há pendência; o toque devolve a posição', () => {
    const aoEscolher = jest.fn();
    const raiz = montar(0, aoEscolher);
    expect(raiz.root.findAll((n) => n.props.testID === 'pendencia-da-secao' && n.type === RN.View)).toHaveLength(1);
    const aviso = raiz.root.findAll((n) => n.type === RN.Text && n.props.children === '1 pergunta sem texto')[0];
    expect(RN.StyleSheet.flatten(aviso.props.style).color).toBe(ESCURO.perigo);
    Renderer.act(() => botoes(raiz)[2].props.onPress());
    expect(aoEscolher).toHaveBeenCalledWith(2);
  });

  it('rodapé embaixo da lista, só quando vem', () => {
    expect(montar(0).root.findAll((n) => n.props.testID === 'resumo').length).toBe(0);
    const raiz = montar(0, jest.fn(), <RN.Text testID="resumo">3 perguntas · 1 seção</RN.Text>);
    expect(raiz.root.findAll((n) => n.props.testID === 'resumo' && n.type === RN.Text)).toHaveLength(1);
  });

  it('opcionais dos Termos e da Ajuda: `rotulo` troca o nome acessível, `papel` vira link; sem eles, como antes', () => {
    let raiz!: ReactTestRenderer;
    const itens: ItemDeSecao[] = [{ chave: 's1', numero: 1, titulo: 'O que é este aplicativo', rotulo: '1. O que é este aplicativo' }, { chave: 's2', titulo: 'Sua conta' }];
    Renderer.act(() => {
      raiz = Renderer.create(<IndiceDeSecoes itens={itens} atual={0} aoEscolher={jest.fn()} aria="Nesta página" papel="link" fixo={16} />);
    });
    const links = raiz.root.findAll((n) => n.props.accessibilityRole === 'link' && typeof n.props.style === 'function');
    expect(links.map((b) => b.props.accessibilityLabel)).toEqual(['1. O que é este aplicativo', 'Sua conta']);
    expect(botoes(montar(0))).toHaveLength(3);
    // Fora da web o `fixo` não gruda nada (não há `sticky` no nativo).
    const fora = raiz.root.findAll((n) => n.props.role === 'navigation' && typeof n.type !== 'string')[0];
    expect(RN.StyleSheet.flatten(fora.props.style).position).toBeUndefined();
  });
});
