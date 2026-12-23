/**
 * Os `@keyframes` das prévias aprovadas (`carregamento/*.html` do zip do Gustavo), copiados como dado: cada trilha é a lista
 * `[fração, valor]` de uma propriedade, com a curva da `animation-timing-function`. Como no CSS, a curva vale para cada
 * intervalo entre dois quadros, não para a animação inteira. Sem `react-native` nem Reanimated: as funções são worklets
 * puras, testadas no Node.
 */
import { TEMPO } from './medidas';

/** `cubic-bezier(x1, y1, x2, y2)`. */
export type Curva = readonly [number, number, number, number];

export const CURVA = {
  linear: [0, 0, 1, 1],
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
  /** `cubic-bezier(.3,1.4,.5,1)` do Empilhar (passa do ponto e volta). */
  quica: [0.3, 1.4, 0.5, 1],
} as const satisfies Record<string, Curva>;

export type Quadro = readonly [fracao: number, valor: number];
export type Trilha = { readonly quadros: readonly Quadro[]; readonly curva: Curva };

/** Valor de `cubic-bezier` em `x` (0..1), como o navegador: acha o `t` da curva em x e devolve o y. */
export function curvar(curva: Curva, x: number): number {
  'worklet';
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const [x1, y1, x2, y2] = curva;
  if (x1 === y1 && x2 === y2) return x;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const xDe = (t: number) => ((ax * t + bx) * t + cx) * t;
  let t = x;
  for (let i = 0; i < 8; i++) {
    const erro = xDe(t) - x;
    if (Math.abs(erro) < 1e-6) return ((ay * t + by) * t + cy) * t;
    const derivada = (3 * ax * t + 2 * bx) * t + cx;
    if (Math.abs(derivada) < 1e-6) break;
    t -= erro / derivada;
  }
  // Newton não convergiu: bissecção.
  let baixo = 0;
  let alto = 1;
  t = x;
  for (let i = 0; i < 30; i++) {
    const valor = xDe(t);
    if (Math.abs(valor - x) < 1e-6) break;
    if (valor < x) baixo = t;
    else alto = t;
    t = (baixo + alto) / 2;
  }
  return ((ay * t + by) * t + cy) * t;
}

/** Valor da trilha na fração `f` (antes do primeiro quadro = o primeiro; depois do último = o último). */
export function amostrar(trilha: Trilha, f: number): number {
  'worklet';
  const q = trilha.quadros;
  if (f <= q[0][0]) return q[0][1];
  for (let i = 1; i < q.length; i++) {
    if (f <= q[i][0]) {
      const [f0, v0] = q[i - 1];
      const [f1, v1] = q[i];
      if (v0 === v1 || f1 === f0) return v1;
      return v0 + (v1 - v0) * curvar(trilha.curva, (f - f0) / (f1 - f0));
    }
  }
  return q[q.length - 1][1];
}

const trilha = (curva: Curva, ...quadros: Quadro[]): Trilha => ({ curva, quadros });

// ── Aberturas ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Uma abertura: a prévia roda `duracaoS` em laço e o `sai` começa em `fim`. No app, 0 → `fim` vira `TEMPO.aberturaMs` e
 * roda uma vez (`fracaoNaPrevia`); o `sai` é a saída, separada. Atrasos (`animation-delay`) em segundos da prévia.
 */
export type ReceitaDaAbertura = {
  readonly duracaoS: number;
  readonly fim: number;
  /** Opacidade da grade (fundo inteiro: brilho, linhas, "+", blocos). */
  readonly grade: Trilha;
  readonly simbolo: { readonly y?: Trilha; readonly x?: Trilha; readonly escala: Trilha };
  readonly barras?: {
    readonly atrasosS: readonly [number, number, number];
    readonly origem: 'centro' | 'esquerda';
    readonly escalaX?: Trilha;
    readonly y?: Trilha;
    readonly opacidade?: Trilha;
  };
  readonly nome: {
    readonly lugar: 'embaixo' | 'ao lado';
    readonly opacidade: Trilha;
    readonly y?: Trilha;
    readonly x?: Trilha;
    /** `letter-spacing` em em. */
    readonly espacamentoEm?: Trilha;
  };
  /** Faixa de luz que corre pelas barras (Brilho): `translateX` em px. */
  readonly luz?: Trilha;
  /** Ondas que saem do símbolo (Pulsar). */
  readonly onda?: { readonly atrasosS: readonly [number, number]; readonly opacidade: Trilha; readonly escala: Trilha };
};

/** O `sobe` das quatro aberturas que terminam empilhadas: o símbolo encolhe a 0,44 e sobe 46 px. */
const sobe = (de: number, ate: number) => ({
  y: trilha(CURVA.easeInOut, [0, 0], [de, 0], [ate, -46], [1, -46]),
  escala: trilha(CURVA.easeInOut, [0, 1], [de, 1], [ate, 0.44], [1, 0.44]),
});
const gradeDe = (de: number, ate: number) => trilha(CURVA.easeInOut, [0, 0], [de, 0], [ate, 1], [1, 1]);
const nomeQueSobe = (de: number, ate: number) => ({
  lugar: 'embaixo' as const,
  opacidade: trilha(CURVA.easeOut, [0, 0], [de, 0], [ate, 1], [1, 1]),
  y: trilha(CURVA.easeOut, [0, 8], [de, 8], [ate, 0], [1, 0]),
});

export const ABERTURAS = {
  /** abertura-1-pulso.html (3,6 s; `sai` em 86%). */
  pulso: {
    duracaoS: 3.6,
    fim: 0.86,
    grade: gradeDe(0.4, 0.6),
    simbolo: sobe(0.3, 0.48),
    barras: {
      atrasosS: [0, 0.1, 0.2],
      origem: 'centro',
      escalaX: trilha(CURVA.easeInOut, [0, 1], [0.1, 1], [0.16, 1.18], [0.22, 1], [1, 1]),
    },
    nome: nomeQueSobe(0.42, 0.58),
  },
  /** abertura-2-empilhar.html (3,8 s; `sai` em 87%). */
  empilhar: {
    duracaoS: 3.8,
    fim: 0.87,
    grade: gradeDe(0.45, 0.65),
    simbolo: sobe(0.4, 0.56),
    barras: {
      atrasosS: [0, 0.12, 0.24],
      origem: 'centro',
      y: trilha(CURVA.quica, [0, 0], [0.08, 0], [0.14, -140], [0.28, 0], [1, 0]),
      opacidade: trilha(CURVA.quica, [0, 1], [0.08, 1], [0.14, 0], [0.28, 1], [1, 1]),
    },
    nome: nomeQueSobe(0.5, 0.64),
  },
  /** abertura-3-desenhar.html (3,8 s; `sai` em 87%). */
  desenhar: {
    duracaoS: 3.8,
    fim: 0.87,
    grade: gradeDe(0.45, 0.65),
    simbolo: sobe(0.4, 0.56),
    barras: {
      atrasosS: [0, 0.1, 0.2],
      origem: 'esquerda',
      escalaX: trilha(CURVA.easeInOut, [0, 1], [0.08, 1], [0.16, 0], [0.32, 1], [1, 1]),
    },
    nome: {
      lugar: 'embaixo',
      opacidade: trilha(CURVA.easeOut, [0, 0], [0.5, 0], [0.66, 1], [1, 1]),
      espacamentoEm: trilha(CURVA.easeOut, [0, 0.7], [0.5, 0.7], [0.66, 0.28], [1, 0.28]),
    },
  },
  /** abertura-4-brilho.html (3,8 s; `sai` em 87%). Termina lado a lado: símbolo a 0,3 e 107 px à esquerda, nome à direita. */
  brilho: {
    duracaoS: 3.8,
    fim: 0.87,
    grade: gradeDe(0.45, 0.65),
    simbolo: {
      x: trilha(CURVA.easeInOut, [0, 0], [0.38, 0], [0.56, -107], [1, -107]),
      escala: trilha(CURVA.easeInOut, [0, 1], [0.38, 1], [0.56, 0.3], [1, 0.3]),
    },
    luz: trilha(CURVA.easeInOut, [0, 0], [0.08, 0], [0.34, 250], [1, 250]),
    nome: {
      lugar: 'ao lado',
      opacidade: trilha(CURVA.easeOut, [0, 0], [0.5, 0], [0.66, 1], [1, 1]),
      x: trilha(CURVA.easeOut, [0, -24], [0.5, -24], [0.66, 0], [1, 0]),
    },
  },
  /** abertura-5-pulsar.html (3,8 s; `sai` em 87%). */
  pulsar: {
    duracaoS: 3.8,
    fim: 0.87,
    grade: gradeDe(0.45, 0.65),
    simbolo: {
      y: trilha(CURVA.easeInOut, [0, 0], [0.4, 0], [0.56, -46], [1, -46]),
      escala: trilha(
        CURVA.easeInOut,
        [0, 1], [0.08, 1], [0.13, 1.08], [0.18, 1], [0.23, 1.1], [0.3, 1], [0.4, 1], [0.56, 0.44], [1, 0.44],
      ),
    },
    onda: {
      atrasosS: [0, 0.23],
      opacidade: trilha(CURVA.easeOut, [0, 0], [0.12, 0], [0.14, 0.6], [0.38, 0], [1, 0]),
      escala: trilha(CURVA.easeOut, [0, 0.6], [0.12, 0.6], [0.14, 0.7], [0.38, 1.9], [1, 1.9]),
    },
    nome: nomeQueSobe(0.5, 0.64),
  },
} as const satisfies Record<string, ReceitaDaAbertura>;

/** Gorro ou chapéu da festa no Empilhar: some com as barras e cai por cima delas quando as três já pousaram. */
export const CHAPEU_CAI = {
  y: trilha(CURVA.quica, [0, -157], [0.28, -157], [0.4, 0], [1, 0]),
  opacidade: trilha(CURVA.easeOut, [0, 0], [0.28, 0], [0.34, 1], [1, 1]),
} as const;

/** Progresso do app (0..1 em `TEMPO.aberturaMs`) → fração da prévia de uma peça com `atrasoS` de atraso. */
export function fracaoNaPrevia(receita: ReceitaDaAbertura, progresso: number, atrasoS = 0): number {
  'worklet';
  return progresso * receita.fim - atrasoS / receita.duracaoS;
}

/** Saída (o `sai` das prévias: `ease-in`, opacidade 1 → 0 e zoom 1 → `TEMPO.saidaZoom`). */
export const SAIDA = {
  opacidade: trilha(CURVA.easeIn, [0, 1], [1, 0]),
  escala: trilha(CURVA.easeIn, [0, 1], [1, TEMPO.saidaZoom]),
} as const;

// ── Fases ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type Fase = 'barras' | 'animando' | 'carregando' | 'saindo';
export type EventoDaAbertura = 'variacaoEscolhida' | 'animacaoAcabou';

/** Fase guardada: barras → (variação lida) animando → (acabou) carregando. */
export function proximaFase(fase: Fase, evento: EventoDaAbertura): Fase {
  if (fase === 'barras' && evento === 'variacaoEscolhida') return 'animando';
  if (fase === 'animando' && evento === 'animacaoAcabou') return 'carregando';
  return fase;
}

/**
 * Fase mostrada: com movimento reduzido nada anima (animando já é o logo final, carregando); com o app pronto, carregando
 * vira saindo. O `pronto` que chega durante a animação não muda a fase: acelera (`duracaoRestante`) e, no fim, sai.
 */
export function faseVisivel(fase: Fase, { pronto, reduzido }: { pronto: boolean; reduzido: boolean }): Fase {
  const semAnimar = reduzido && fase === 'animando' ? 'carregando' : fase;
  return pronto && semAnimar === 'carregando' ? 'saindo' : semAnimar;
}

/**
 * Quanto falta da animação (ms) a partir do `progresso` atual. Pronto antes do fim: o resto cabe em
 * `TEMPO.aceleradaMs` (se já faltava menos, segue no ritmo normal), então a abertura nunca passa de `TEMPO.aberturaMs`.
 */
export function duracaoRestante(progresso: number, pronto: boolean): number {
  const normal = Math.max(0, 1 - progresso) * TEMPO.aberturaMs;
  return pronto ? Math.min(normal, TEMPO.aceleradaMs) : normal;
}

// ── Carregamentos (em laço, com a duração real das prévias) ─────────────────────────────────────────────────────────────

/** Fração (0..1) de um laço de `cicloMs` com `atrasoMs`, no regime contínuo da prévia (o laço já rodando). */
export function fracaoDoLaco(ms: number, cicloMs: number, atrasoMs = 0): number {
  'worklet';
  const local = (ms - atrasoMs) % cicloMs;
  return (local < 0 ? local + cicloMs : local) / cicloMs;
}

/** `pisca` dos blocos do fundo (2,4 s, ease-in-out). O atraso de cada bloco vem de `blocosDeCanto`. */
export const PISCA = { cicloMs: 2400, opacidade: trilha(CURVA.easeInOut, [0, 1], [0.5, 0.4], [1, 1]) } as const;

/** carregamento-1-base: `corre` (1,4 s, ease-in-out), em larguras da barra que corre (40% do trilho). */
export const CORRE = { cicloMs: 1400, atrasosMs: [0], x: trilha(CURVA.easeInOut, [0, -1], [1, 2.5]) } as const;

/** carregamento-2-anilhas: `entra` (2,4 s, ease-out), atrasos de .3 s e .6 s. */
export const ENTRA = {
  cicloMs: 2400,
  atrasosMs: [0, 300, 600],
  opacidade: trilha(CURVA.easeOut, [0, 0], [0.12, 1], [0.8, 1], [1, 0]),
} as const;

/** carregamento-3-batimento: `ecg` (1,8 s, linear) sobre `stroke-dasharray: 300`. */
export const ECG = {
  cicloMs: 1800,
  atrasosMs: [0],
  traco: 300,
  deslocamento: trilha(CURVA.linear, [0, 300], [0.7, 0], [1, 0]),
  opacidade: trilha(CURVA.linear, [0, 1], [0.7, 1], [1, 0]),
} as const;

/** carregamento-4-frases: `frase` (8 s, ease-in-out), uma a cada 2 s; o pontinho acende no primeiro quarto (`step-end`). */
export const FRASE = {
  cicloMs: 8000,
  atrasosMs: [0, 2000, 4000, 6000],
  opacidade: trilha(CURVA.easeInOut, [0, 0], [0.04, 1], [0.22, 1], [0.25, 0], [1, 0]),
  y: trilha(CURVA.easeInOut, [0, 6], [0.04, 0], [0.22, 0], [0.25, -6], [1, 0]),
  pontoAceso: 0.25,
} as const;

/** carregamento-5-contador: `acende` (2,4 s, ease-out), atrasos de .4 s. `apaga` 0 = marca, 1 = apagado. */
export const ACENDE = {
  cicloMs: 2400,
  atrasosMs: [0, 400, 800, 1200],
  apaga: trilha(CURVA.easeOut, [0, 0], [0.15, 0], [0.7, 0], [1, 1]),
  escala: trilha(CURVA.easeOut, [0, 1.15], [0.15, 1], [1, 1]),
} as const;
