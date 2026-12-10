/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PreviaFolhaDocumento } from './PreviaFolhaDocumento';

jest.mock('../Texto', () => ({
  Texto: ({ children, style }: { children?: unknown; style?: unknown }) =>
    require('react').createElement(require('react-native').Text, { style }, children),
}));
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, modo: 'CLARO', fatorTexto: 1 }),
}));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const HTML = '<p>Veja <a href="https://exemplo.com/termos">os termos</a> aqui.</p>';

function montar(permitirLinks?: boolean): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<PreviaFolhaDocumento conteudo={HTML} permitirLinks={permitirLinks} />);
  });
  return r;
}

const links = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.accessibilityRole === 'link' && typeof n.type === 'string');
const temTexto = (r: ReactTestRenderer, texto: string) => JSON.stringify(r.toJSON()).includes(texto);

describe('PreviaFolhaDocumento: links', () => {
  it('por padrão o <a> https vira link tocável', () => {
    const r = montar();
    expect(links(r)).toHaveLength(1);
    expect(temTexto(r, 'os termos')).toBe(true);
  });

  it('com permitirLinks={false} o texto do link aparece sem ser link', () => {
    const r = montar(false);
    expect(links(r)).toHaveLength(0);
    expect(r.root.findAll((n) => typeof n.props.onPress === 'function')).toHaveLength(0);
    expect(temTexto(r, 'os termos')).toBe(true);
  });

  it('link e citação usam cores neutras do tema (sublinhado e borda), nunca a cor de ação', () => {
    const { ESCURO } = require('../../tema/tokens') as typeof import('../../tema/tokens');
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<PreviaFolhaDocumento conteudo={`${HTML}<blockquote><p>Citação</p></blockquote>`} />);
    });
    const estiloDe = (estilo: unknown) => Object.assign({}, ...[estilo].flat(3).filter(Boolean)) as Record<string, unknown>;
    const link = estiloDe(links(r)[0].props.style);
    expect(link.color).toBe(ESCURO.texto);
    expect(link.textDecorationLine).toBe('underline');
    const citacao = r.root.findAll((n) => typeof n.type === 'string' && estiloDe(n.props.style).borderLeftWidth === 3);
    expect(citacao.length).toBeGreaterThan(0);
    expect(estiloDe(citacao[0].props.style).borderLeftColor).toBe(ESCURO.bordaCampo);
  });
});

describe('PreviaFolhaDocumento: formato', () => {
  const TEXTO = 'Contrato de Ana <b> Teste, com a Consultoria.';
  const montarCom = (formato?: 'HTML' | 'TEXTO') => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<PreviaFolhaDocumento conteudo={TEXTO} formato={formato} />);
    });
    return r;
  };

  it('com o formato TEXTO da API o "<b>" do nome aparece como foi digitado, sem virar HTML', () => {
    expect(temTexto(montarCom('TEXTO'), 'Ana <b> Teste')).toBe(true);
  });

  it('sem formato (editores) decide pelo texto, e com HTML desenha a marcação', () => {
    expect(temTexto(montarCom(), 'Ana <b> Teste')).toBe(false);
    expect(temTexto(montarCom('HTML'), 'Ana <b> Teste')).toBe(false);
  });
});
