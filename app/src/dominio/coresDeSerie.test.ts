import type { Tema } from '../api/tipos';
import { contraste, CHAVES_DE_IDENTIFICACAO, coresDeIdentificacao, paletaDe } from '../tema/tokens';
import {
  avaliarCorDoTipo, corDeIdentificacaoDoTipo, derivarCorDoTipo, ehHexDeCor, marcadorDoTipoDeSerie, normalizarHex, PALETA_DALTONICA, PALETA_DE_TIPOS,
} from './coresDeSerie';
import { avaliarMarca } from './paletas';

const TEMAS: readonly Tema[] = ['ESCURO', 'MEIA_NOITE', 'AMEIXA', 'OCEANO', 'CLARO', 'AREIA', 'LAVANDA', 'CEU', 'ROSA'];
// Prontas mais os extremos que mais forçam a derivação (claríssima, escuríssima, amarela, cinza do meio).
const AMOSTRAS = [...PALETA_DE_TIPOS.map((p) => p.cor), '#FFFF00', '#000000', '#FFFFFF', '#808080', '#00FFFF', '#FF00FF'];

describe('HEX', () => {
  it('valida e normaliza #RRGGBB', () => {
    expect(ehHexDeCor('#a1B2c3')).toBe(true);
    for (const v of ['a1b2c3', '#abc', '#abcdefg', '', null, 12, undefined]) expect(ehHexDeCor(v)).toBe(false);
    expect(normalizarHex('  #a1b2c3 ')).toBe('#A1B2C3');
    expect(normalizarHex('#abc')).toBeNull();
    expect(normalizarHex(null)).toBeNull();
  });
});

describe('paleta pronta e trava de contraste', () => {
  it('toda cor pronta passa a trava e é HEX válido', () => {
    expect(PALETA_DE_TIPOS.length).toBeGreaterThanOrEqual(10);
    for (const p of PALETA_DE_TIPOS) {
      expect(ehHexDeCor(p.cor)).toBe(true);
      for (const t of TEMAS) expect(avaliarCorDoTipo(p.cor, t).bloqueia).toBeNull();
    }
  });

  it('recusa formato inválido e cor que não segura o texto branco, com o motivo; é a régua da marca', () => {
    expect(avaliarCorDoTipo('vermelho', 'CLARO').bloqueia).toMatch(/#RRGGBB/);
    expect(avaliarCorDoTipo('#FFFF00', 'CLARO').bloqueia).toMatch(/difícil de ler/);
    for (const hex of ['#FFFF00', '#2563EB', '#A16207', '#000000']) for (const t of TEMAS) expect(avaliarCorDoTipo(hex, t)).toEqual(avaliarMarca(hex, t));
  });
});

describe('derivarCorDoTipo', () => {
  it('o tom legível passa 4,5:1 (7:1 no contraste alto) sobre as superfícies e o fundo do selo em todos os temas', () => {
    for (const t of TEMAS) {
      const { cores, variante } = paletaDe(t);
      for (const alto of [false, true]) {
        const alvo = alto ? 7 : 4.5;
        for (const hex of AMOSTRAS) {
          const { cor, fundo } = derivarCorDoTipo(hex, cores, variante, alto);
          for (const s of [cores.superficie, cores.superficie2, cores.superficie3, cores.sobre, fundo]) {
            expect(`${t} ${hex} ${alto} ${contraste(cor, s) >= alvo}`).toBe(`${t} ${hex} ${alto} true`);
          }
        }
      }
    }
  });

  it('cor que já é legível no tema fica como está; no claro escurece e no escuro clareia', () => {
    const claro = paletaDe('CLARO');
    const escuro = paletaDe('ESCURO');
    expect(derivarCorDoTipo('#1F2937', claro.cores, claro.variante).cor).toBe('#1F2937');
    expect(contraste(derivarCorDoTipo('#FFFF00', claro.cores, claro.variante).cor, '#000000')).toBeLessThan(contraste('#FFFF00', '#000000'));
    expect(contraste(derivarCorDoTipo('#4F46E5', escuro.cores, escuro.variante).cor, '#FFFFFF')).toBeLessThan(contraste('#4F46E5', '#FFFFFF'));
  });

  it('HEX inválido não derruba: vira cinza legível', () => {
    const { cores, variante } = paletaDe('CLARO');
    expect(contraste(derivarCorDoTipo('xyz', cores, variante).cor, cores.superficie)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('corDeIdentificacaoDoTipo', () => {
  const { cores, variante } = paletaDe('AREIA');
  const identificacao = coresDeIdentificacao(cores, variante);

  it('chave usa a identificação do tema; HEX é derivado; sem cor é null', () => {
    expect(corDeIdentificacaoDoTipo('INDIGO', identificacao, cores, variante)).toBe(identificacao.INDIGO);
    expect(corDeIdentificacaoDoTipo('#C62828', identificacao, cores, variante)).toEqual(derivarCorDoTipo('#C62828', cores, variante));
    expect(corDeIdentificacaoDoTipo(null, identificacao, cores, variante)).toBeNull();
  });
});

// Simulação de daltonismo (Machado et al. 2009, severidade 1) em RGB linear; distância CIE76.
const SIMULACAO: Record<string, number[][]> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const linear = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
function labSimulado(hex: string, m: number[][] | null): number[] {
  const n = parseInt(hex.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(linear);
  const [r, g, b] = m ? m.map((l) => Math.min(1, Math.max(0, l[0] * rgb[0] + l[1] * rgb[1] + l[2] * rgb[2]))) : rgb;
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const distancia = (a: string, b: string, m: number[][] | null) => Math.hypot(...labSimulado(a, m).map((v, i) => v - labSimulado(b, m)[i]));

describe('paleta daltônica', () => {
  it('tem as cinco chaves e cada par se distingue (ΔE ≥ 20) na visão normal, protanopia, deuteranopia e tritanopia', () => {
    expect(Object.keys(PALETA_DALTONICA).sort()).toEqual([...CHAVES_DE_IDENTIFICACAO].sort());
    const cores = CHAVES_DE_IDENTIFICACAO.map((c) => PALETA_DALTONICA[c]);
    for (const [nome, m] of [['normal', null], ...Object.entries(SIMULACAO)] as [string, number[][] | null][]) {
      for (let i = 0; i < cores.length; i += 1) {
        for (let j = i + 1; j < cores.length; j += 1) {
          const d = distancia(cores[i], cores[j], m);
          expect(`${nome} ${cores[i]} ${cores[j]} ${d >= 20}`).toBe(`${nome} ${cores[i]} ${cores[j]} true`);
        }
      }
    }
  });

  it('depois de derivada para cada tema continua legível', () => {
    for (const t of TEMAS) {
      const { cores, variante } = paletaDe(t);
      for (const chave of CHAVES_DE_IDENTIFICACAO) {
        expect(contraste(derivarCorDoTipo(PALETA_DALTONICA[chave], cores, variante).cor, cores.superficie)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('marcadorDoTipoDeSerie', () => {
  it('os cinco tipos padrão têm letra e forma próprias, todas diferentes', () => {
    const marcadores = ['WARM_UP', 'FEEDER', 'WORKING', 'TOP_SET', 'BACK_OFF'].map((c) => marcadorDoTipoDeSerie(c, null));
    expect(marcadores.map((m) => m?.letra)).toEqual(['A', 'F', 'W', 'T', 'B']);
    expect(new Set(marcadores.map((m) => m?.forma)).size).toBe(5);
  });

  it('tipo do treinador herda a forma do papel e leva a inicial do nome; "Outro" é pílula', () => {
    expect(marcadorDoTipoDeSerie('PESADA', 'TRABALHO', 'pesada')).toEqual({ letra: 'P', forma: 'LOSANGO' });
    expect(marcadorDoTipoDeSerie('PESADA', 'TRABALHO')).toEqual({ letra: 'W', forma: 'LOSANGO' });
    expect(marcadorDoTipoDeSerie('ALONGAR', 'OUTRO', 'Álong')).toEqual({ letra: 'Á', forma: 'PILULA' });
    expect(marcadorDoTipoDeSerie('ALONGAR', 'OUTRO')).toEqual({ letra: '•', forma: 'PILULA' });
  });

  it('sem código nem papel não há marcador; nome de objeto herdado não vira tipo padrão', () => {
    expect(marcadorDoTipoDeSerie(null, null)).toBeNull();
    expect(marcadorDoTipoDeSerie(undefined, undefined, 'x')).toBeNull();
    expect(marcadorDoTipoDeSerie('constructor', undefined)).toEqual({ letra: '•', forma: 'PILULA' });
  });
});
