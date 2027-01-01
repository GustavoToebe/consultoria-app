import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { anoDaVirada, CHAVE_MODO_DA_ABERTURA, coresDaAbertura, festaDoInstante, FUNDO_CLARO, lerModoGuardado, textosDaFesta, trocarIconeDaAba } from './festas';
import { VARIACOES_DE_CARREGAMENTO } from './medidas';

const em = (iso: string) => Date.parse(iso);
/** Os instantes que o Gustavo decidiu, em Brasília, e o que vale em cada um. */
const CASOS: [string, ReturnType<typeof festaDoInstante>][] = [
  ['2026-12-23T12:00:00-03:00', 'natal'],
  ['2026-12-27T23:59:59-03:00', 'natal'],
  ['2026-12-28T00:00:00-03:00', 'ano-novo'],
  ['2027-01-04T23:59:59-03:00', 'ano-novo'],
  ['2027-01-05T00:00:00-03:00', null],
  // Todo ano (01/01/2027).
  ['2027-12-25T12:00:00-03:00', 'natal'],
  ['2028-01-04T23:59:59-03:00', 'ano-novo'],
  ['2028-01-05T00:00:00-03:00', null],
  ['2026-11-30T23:59:59-03:00', null],
];

describe('festaDoInstante', () => {
  it.each(CASOS)('%s → %s', (iso, festa) => {
    expect(festaDoInstante(em(iso))).toBe(festa);
  });
});

describe('anoDaVirada', () => {
  it('é o ano que começa, antes e depois da meia-noite de Brasília', () => {
    expect(anoDaVirada(em('2027-12-28T00:00:00-03:00'))).toBe(2028);
    expect(anoDaVirada(em('2027-12-31T23:59:59-03:00'))).toBe(2028);
    expect(anoDaVirada(em('2028-01-01T00:00:00-03:00'))).toBe(2028);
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
  // Os textos da abertura que levam o ano; o script os troca quando o documento termina de ler.
  const textos = ['2027', 'Fechando 2026…', 'Feliz 2027!'].map((nodeValue) => ({ nodeValue }));
  const documento = {
    documentElement: raiz,
    addEventListener: (_: string, fazer: () => void) => fazer(),
    getElementById: () => ({}),
    createTreeWalker: () => { let i = 0; return { nextNode: () => textos[i++] ?? null }; },
    querySelector: (s: string) => (s.startsWith('meta') ? meta : svg),
    querySelectorAll: () => [ico, svg],
  };
  runInNewContext(readFileSync(join(__dirname, '../../public/abertura-tema.js'), 'utf8'), {
    document: documento,
    window: { matchMedia: () => ({ matches: aparelhoClaro }), navigator: {} },
    localStorage: { getItem: (k: string) => { chaves.push(k); return guardado; } },
    Date: class extends Date { static now() { return agora; } },
  });
  const mexeuNoIcone = svg.href !== '/favicon.svg' || svg.remove.mock.calls.length > 0 || ico.remove.mock.calls.length > 0;
  return { atributos, fundo: raiz.style.background, themeColor: meta.content, mexeuNoIcone, chaves, textos: textos.map((t) => t.nodeValue) };
}

describe('public/abertura-tema.js', () => {
  it('na virada de outro ano, os anos escritos no index.html andam junto; em 2027 ficam como estão', () => {
    expect(rodarNaWeb({ agora: em('2027-12-30T12:00:00-03:00') }).textos).toEqual(['2028', 'Fechando 2027…', 'Feliz 2028!']);
    expect(rodarNaWeb({ agora: em('2026-12-30T12:00:00-03:00') }).textos).toEqual(['2027', 'Fechando 2026…', 'Feliz 2027!']);
  });
  it.each(CASOS)('%s: a mesma festa do app (%s), sem mexer no ícone da aba', (iso, festa) => {
    const r = rodarNaWeb({ agora: em(iso) });
    expect(r.atributos['data-festa'] ?? null).toBe(festa);
    expect(r.mexeuNoIcone).toBe(false);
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

/** `<head>` de mentira com os três ícones do index.html: devolve o que o navegador usaria (`rel="icon"`). */
function cabecalho() {
  type Link = { atributos: Record<string, string>; setAttribute: (n: string, v: string) => void; remove: () => void };
  const links: Link[] = [];
  const novo = (atributos: Record<string, string> = {}): Link => {
    const l: Link = { atributos, setAttribute: (n, v) => { l.atributos[n] = v; }, remove: () => { links.splice(links.indexOf(l), 1); } };
    return l;
  };
  for (const href of ['/favicon.ico', '/favicon.svg', '/icon-192.png']) links.push(novo({ rel: 'icon', href }));
  const doc = {
    querySelector: () => links.find((l) => 'data-da-festa' in l.atributos) ?? null,
    querySelectorAll: () => links.filter((l) => l.atributos.rel!.startsWith('icon')),
    createElement: () => novo(),
    head: { appendChild: (l: Link) => links.push(l) },
  } as unknown as Document;
  return { doc, usados: () => links.filter((l) => l.atributos.rel === 'icon').map((l) => l.atributos.href) };
}

describe('ícone da aba', () => {
  const normais = ['/favicon.ico', '/favicon.svg', '/icon-192.png'];
  it('sem login fica o normal; com login entra o da festa; ao sair, o normal volta', () => {
    const { doc, usados } = cabecalho();
    trocarIconeDaAba(doc, null);
    expect(usados()).toEqual(normais);
    trocarIconeDaAba(doc, 'natal');
    expect(usados()).toEqual(['/favicon-natal.svg']);
    trocarIconeDaAba(doc, 'ano-novo');
    expect(usados()).toEqual(['/favicon-ano-novo.svg']);
    trocarIconeDaAba(doc, null);
    expect(usados()).toEqual(normais);
  });
});

describe('index.html × festas', () => {
  const html = readFileSync(join(__dirname, '../../public/index.html'), 'utf8');
  it('tem os textos, os fundos e as variações das duas festas', () => {
    for (const t of Object.values(textosDaFesta(2027))) for (const texto of [t.saudacao, t.demora, ...t.frases]) expect(html).toContain(`>${texto}<`);
    for (const fundo of Object.values(FUNDO_CLARO)) expect(html).toContain(`--ab-fundo:${fundo}`);
    VARIACOES_DE_CARREGAMENTO.forEach((_, i) => expect(html).toContain(`data-v="${i}"`));
  });
  it('o Google vê ícone estável, a descrição e nenhuma frase do carregamento', () => {
    expect(html).toContain('<link rel="icon" href="/favicon.ico" sizes="48x48" />');
    expect(html).toContain('<link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png" />');
    expect(html).toContain('<meta name="description" content="Entre no Overtraining: treino, dieta, acompanhamento e cobrança da sua consultoria em um só lugar." />');
    expect(html).toContain('<div id="abertura" data-nosnippet>');
    expect(html).not.toContain('noindex');
  });
  it('o tema é decidido antes do estilo e do corpo (sem piscar) e não há script no meio do HTML', () => {
    expect(html.indexOf('src="/abertura-tema.js"')).toBeGreaterThan(html.indexOf('name="theme-color"'));
    expect(html.indexOf('src="/abertura-tema.js"')).toBeLessThan(html.indexOf('id="abertura-estilo"'));
    expect(html).not.toMatch(/<script(?![^>]*src=)/);
  });
});
