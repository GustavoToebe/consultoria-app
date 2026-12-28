/* eslint-disable @typescript-eslint/no-require-imports */
import { IndicadorDeEtapas, modoDasEtapas } from './IndicadorDeEtapas';

jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, fatorTexto: 1 }),
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./Selo', () => ({ Selo: ({ texto }: { texto: string }) => texto }));
jest.mock('./Texto', () => ({ Texto: ({ children, ...p }: { children?: unknown }) => require('react').createElement(require('react-native').Text, p, children) }));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const React = require('react') as typeof import('react');

const ETAPAS = [{ etapa: 'a', rotulo: 'Arquivo' }, { etapa: 'b', rotulo: 'Abas' }, { etapa: 'c', rotulo: 'Prévia' }];

function montar(p: Partial<Parameters<typeof IndicadorDeEtapas<string>>[0]> = {}) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<IndicadorDeEtapas etapas={ETAPAS} atual="b" modo="nomes" rotuloDaLista="Etapas" {...p} />);
  });
  const texto = JSON.stringify(raiz.toJSON());
  const botoes = raiz.root.findAll((x) => typeof x.props.onPress === 'function' && typeof x.props.accessibilityLabel === 'string');
  return { raiz, texto, botoes: [...new Map(botoes.map((b) => [b.props.accessibilityLabel as string, b])).values()] };
}

describe('IndicadorDeEtapas', () => {
  it('o modo vem da largura: texto no celular, só os números no meio, os nomes quando cabem', () => {
    expect([599, 600, 899, 900].map((l) => modoDasEtapas(l))).toEqual(['texto', 'numeros', 'numeros', 'nomes']);
    expect([599, 600].map((l) => modoDasEtapas(l, true))).toEqual(['texto', 'nomes']);
  });

  it('estreito vira o texto "Etapa N de M · nome"', () => {
    expect(montar({ modo: 'texto' }).texto).toContain('Etapa 2 de 3 · Abas');
  });

  it('só números: o nome fica só na atual, e todas têm o nome acessível', () => {
    const { texto } = montar({ modo: 'numeros' });
    expect(texto).toContain('"Abas"');
    expect(texto).not.toContain('"Arquivo"');
    for (const nome of ['Etapa 1 de 3: Arquivo, concluída', 'Etapa 2 de 3: Abas', 'Etapa 3 de 3: Prévia']) expect(texto).toContain(`"${nome}"`);
  });

  it('com `aoAbrir`, só a feita é botão; `abreTodas` abre qualquer uma; sem ele ou nulo, nenhuma', () => {
    const aoAbrir = jest.fn();
    const { botoes } = montar({ aoAbrir });
    expect(botoes.map((b) => b.props.accessibilityLabel)).toEqual(['Etapa 1 de 3: Arquivo, concluída. Abrir esta etapa']);
    Renderer.act(() => botoes[0].props.onPress());
    expect(aoAbrir).toHaveBeenCalledWith('a');
    expect(montar({ aoAbrir, abreTodas: true }).botoes).toHaveLength(3);
    expect(montar().botoes).toHaveLength(0);
    expect(montar({ aoAbrir: null }).botoes).toHaveLength(0);
  });

  it('a situação informada vence a posição, e as pendências aparecem', () => {
    const { texto } = montar({ etapas: ETAPAS.map((e, i) => ({ ...e, situacao: i === 1 ? 'atual' as const : 'futura' as const, pendencias: i === 1 ? 7 : undefined })) });
    expect(texto).not.toContain('concluída');
    expect(texto).toContain('"7"');
  });
});
