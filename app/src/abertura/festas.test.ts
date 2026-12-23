import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { CHAVE_MODO_DA_ABERTURA, coresDaAbertura, festaDoInstante, FUNDO_CLARO, lerModoGuardado, TEXTOS_DA_FESTA } from './festas';
import { VARIACOES_DE_CARREGAMENTO } from './medidas';

const em = (iso: string) => Date.parse(iso);
/** Os instantes que o Gustavo decidiu, em Brasília, e o que vale em cada um. */
const CASOS: [string, ReturnType<typeof festaDoInstante>][] = [
  ['2026-12-23T12:00:00-03:00', 'natal'],
  ['2026-12-27T23:59:59-03:00', 'natal'],
  ['2026-12-28T00:00:00-03:00', 'ano-novo'],
  ['2027-01-04T23:59:59-03:00', 'ano-novo'],
  ['2027-01-05T00:00:00-03:00', null],
  ['2027-12-25T12:00:00-03:00', null],
  ['2026-11-30T23:59:59-03:00', null],
];

describe('festaDoInstante', () => {
  it.each(CASOS)('%s → %s', (iso, festa) => {
    expect(festaDoInstante(em(iso))).toBe(festa);
  });
});

describe('modo e cores', () => {
  it('só aceita os dois modos guardados', () => {
    expect(lerModoGuardado('CLARO')).toBe('CLARO');
    expect(lerModoGuardado('ESCURO')).toBe('ESCURO');
    expect(lerModoGuardado('claro')).toBeNull();
    expect(lerModoGuardado(null)).toBeNull();
  });
  it('o escuro é sempre o fundo da abertura nativa; o claro muda com a festa', () => {
    for (const festa of [null, 'natal', 'ano-novo'] as const) expect(coresDaAbertura('ESCURO', festa).fundo).toBe('#0A0A0A');
    expect(coresDaAbertura('CLARO', null).fundo).toBe(FUNDO_CLARO.normal);
    expect(coresDaAbertura('CLARO', 'natal').fundo).toBe(FUNDO_CLARO.natal);
  });
});

/** Roda o `public/abertura-tema.js` de verdade num navegador de mentira. */
function rodarNaWeb({ agora, guardado = null, aparelhoClaro = false }: { agora: number; guardado?: string | null; aparelhoClaro?: boolean }) {
  const atributos: Record<string, string> = {};
  const meta = { content: '#0A0A0A', setAttribute(_: string, v: string) { this.content = v; } };
  const svg = { href: '/favicon.svg', setAttribute(_: string, v: string) { this.href = v; }, remove: jest.fn() };
  const ico = { remove: jest.fn() };
  const raiz = { style: { background: '#0A0A0A' }, setAttribute: (n: string, v: string) => { atributos[n] = v; } };
  const chaves: string[] = [];
  const documento = {
    documentElement: raiz,
    querySelector: (s: string) => (s.startsWith('meta') ? meta : svg),
    querySelectorAll: () => [ico, svg],
  };
  runInNewContext(readFileSync(join(__dirname, '../../public/abertura-tema.js'), 'utf8'), {
    document: documento,
    window: { matchMedia: () => ({ matches: aparelhoClaro }), navigator: {} },
    localStorage: { getItem: (k: string) => { chaves.push(k); return guardado; } },
    Date: { now: () => agora, parse: Date.parse },
  });
  return { atributos, fundo: raiz.style.background, themeColor: meta.content, icone: svg.href, semIco: ico.remove.mock.calls.length > 0, chaves };
}

describe('public/abertura-tema.js', () => {
  it.each(CASOS)('%s: a mesma festa do app (%s), com o ícone da aba dela', (iso, festa) => {
    const r = rodarNaWeb({ agora: em(iso) });
    expect(r.atributos['data-festa'] ?? null).toBe(festa);
    expect(r.icone).toBe(festa ? `/favicon-${festa}.svg` : '/favicon.svg');
    expect(r.semIco).toBe(festa !== null);
    expect(r.chaves).toEqual([CHAVE_MODO_DA_ABERTURA]);
  });
  it('claro ou escuro: vale o que o app guardou e, sem ele, o aparelho', () => {
    const agora = em('2027-02-01T12:00:00-03:00');
    const claro = (r: ReturnType<typeof rodarNaWeb>) => r.atributos['data-modo'] === 'claro';
    expect(claro(rodarNaWeb({ agora }))).toBe(false);
    expect(claro(rodarNaWeb({ agora, aparelhoClaro: true }))).toBe(true);
    expect(claro(rodarNaWeb({ agora, aparelhoClaro: true, guardado: 'ESCURO' }))).toBe(false);
    expect(claro(rodarNaWeb({ agora, guardado: 'CLARO' }))).toBe(true);
  });
  it('o fundo e a cor da barra do navegador são os do app em cada festa', () => {
    for (const [iso, chave] of [['2026-12-24T12:00:00-03:00', 'natal'], ['2026-12-30T12:00:00-03:00', 'ano-novo'], ['2027-02-01T12:00:00-03:00', 'normal']] as const) {
      const r = rodarNaWeb({ agora: em(iso), guardado: 'CLARO' });
      expect([r.fundo, r.themeColor]).toEqual([FUNDO_CLARO[chave], FUNDO_CLARO[chave]]);
      expect(rodarNaWeb({ agora: em(iso) }).fundo).toBe('#0A0A0A');
    }
  });
});

describe('index.html × festas', () => {
  const html = readFileSync(join(__dirname, '../../public/index.html'), 'utf8');
  it('tem os textos, os fundos e as variações das duas festas', () => {
    for (const t of Object.values(TEXTOS_DA_FESTA)) for (const texto of [t.saudacao, t.demora, ...t.frases]) expect(html).toContain(`>${texto}<`);
    for (const fundo of Object.values(FUNDO_CLARO)) expect(html).toContain(`--ab-fundo:${fundo}`);
    VARIACOES_DE_CARREGAMENTO.forEach((_, i) => expect(html).toContain(`data-v="${i}"`));
  });
  it('o tema é decidido antes do estilo e do corpo (sem piscar) e não há script no meio do HTML', () => {
    expect(html.indexOf('src="/abertura-tema.js"')).toBeGreaterThan(html.indexOf('name="theme-color"'));
    expect(html.indexOf('src="/abertura-tema.js"')).toBeLessThan(html.indexOf('id="abertura-estilo"'));
    expect(html).not.toMatch(/<script(?![^>]*src=)/);
  });
});
