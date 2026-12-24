import type { CodigoDaPatente } from './comemoracaoDaPatente';

/**
 * A geometria da patente e dos enfeites (23/12), pura e em volta do centro (0, 0): o símbolo tem raio 48 e tudo em volta usa
 * a mesma medida. É a da prévia aprovada pelo Gustavo; quem pinta é `ui/Patente` e `ui/EnfeitesDaPatente`.
 */
export type Ponto = readonly [x: number, y: number];

/**
 * Forma de cada posto, para não depender da cor: lados e, do Ouro em diante, pontas rasas, sempre em número crescente.
 * `[pontas, raio de dentro]`; sem raio de dentro é um polígono.
 */
const FORMAS: Record<CodigoDaPatente, readonly [pontas: number, dentro?: number]> = {
  FERRO: [4], BRONZE: [5], PRATA: [6], OURO: [6, 40], PLATINA: [7, 40], DIAMANTE: [8, 39], MESTRE: [10, 40], LENDA: [14, 40],
};
const RAIO = 48;
/** O miolo liso do símbolo, onde fica o número. */
export const MIOLO = 0.68;

const n1 = (v: number) => Number(v.toFixed(2));
const polar = (angulo: number, raio: number): Ponto => [raio * Math.cos(angulo), raio * Math.sin(angulo)];

/** Os vértices, a partir do alto e no sentido do relógio. */
export function pontosDaPatente(codigo: CodigoDaPatente, escala = 1): Ponto[] {
  const [pontas, dentro] = FORMAS[codigo];
  const total = dentro ? pontas * 2 : pontas;
  return Array.from({ length: total }, (_, i) => polar((i / total) * 2 * Math.PI - Math.PI / 2, (dentro && i % 2 ? dentro : RAIO) * escala));
}

export const caminho = (pontos: readonly Ponto[]): string => `M${pontos.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}Z`;

/** Raio do maior círculo dentro da forma: o brilho que passa é cortado nele. */
export function raioDeDentro(codigo: CodigoDaPatente): number {
  const [pontas, dentro] = FORMAS[codigo];
  return dentro ?? RAIO * Math.cos(Math.PI / pontas);
}

/** As facetas da pedra lapidada: um triângulo por lado; `luz` vai de 1 (recebe a luz do alto, à esquerda) a -1 (sombra). */
export function facetas(codigo: CodigoDaPatente): { d: string; luz: number }[] {
  const p = pontosDaPatente(codigo);
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length];
    return { d: caminho([[0, 0], a, b]), luz: Math.cos(Math.atan2(a[1] + b[1], a[0] + b[0]) + 2.2) };
  });
}

/** As barras do número romano (I a III): desenho, para a imagem dos Stories não depender de fonte. */
export const barrasDoNumero = (divisao: number): number[] => Array.from({ length: divisao }, (_, i) => (i - (divisao - 1) / 2) * 8.4 - 2.4);

/** Estrela cheia; com 4 pontas e pouco miolo, a cintilação. */
export function estrela(x: number, y: number, raio: number, pontas = 5, dentro = 0.44): string {
  return caminho(Array.from({ length: pontas * 2 }, (_, k): Ponto => {
    const [dx, dy] = polar(-Math.PI / 2 + (k * Math.PI) / pontas, k % 2 ? raio * dentro : raio);
    return [x + dx, y + dy];
  }));
}
export const cintilacao = (raio: number): string => estrela(0, 0, raio, 4, 0.16);

// ---- Louros (lado direito; o esquerdo é o espelho) ----
const RAIO_DO_LOURO = 64;
export const FOLHA = 'M0 0Q7.5 -8 0 -19Q-7.5 -8 0 0Z';
const INICIO_DO_RAMO = 1.42;
const FIM_DO_RAMO = INICIO_DO_RAMO - 2.05;
export interface PecaDoLouro { x: number; y: number; ramo: string; folhas: readonly [graus: number, graus: number] }

/** Oito pares de folhas, de baixo para cima, cada um com o seu pedaço do ramo (em volta do próprio ponto). */
export const LOURO: readonly PecaDoLouro[] = Array.from({ length: 8 }, (_, k) => {
  const angulo = 1.32 - k * 0.265;
  const [x, y0] = polar(angulo, RAIO_DO_LOURO);
  const de = polar(k ? angulo + 0.265 : INICIO_DO_RAMO, RAIO_DO_LOURO);
  const ate = polar(k === 7 ? FIM_DO_RAMO : angulo, RAIO_DO_LOURO);
  const giro = (extra: number) => ((angulo - Math.PI / 2 + extra) * 180) / Math.PI;
  return {
    x, y: y0 + 2,
    ramo: `M${n1(de[0] - x)} ${n1(de[1] - y0)}A${RAIO_DO_LOURO} ${RAIO_DO_LOURO} 0 0 0 ${n1(ate[0] - x)} ${n1(ate[1] - y0)}`,
    folhas: [giro(-0.65), giro(0.75)],
  };
});

// ---- Asas (lado direito) ----
export const ORIGEM_DA_ASA: Ponto = [30, 14];
/** O ângulo da pena fechada, de onde todas se abrem. */
export const PENA_FECHADA = 0.55;
export interface Pena { d: string; comprimento: number; angulo: number }

/** `quantas` penas em leque; a primeira é a de baixo. Com mais de quatro, a asa também é maior. */
export function penas(quantas: number): Pena[] {
  return Array.from({ length: quantas }, (_, k) => {
    const l = (50 + k * 9) * (quantas > 4 ? 1.12 : 1);
    return { d: `M4 6Q${n1(l * 0.55)} 13 ${n1(l + 24)} -7Q${n1(l * 0.6)} -9 4 -7Z`, comprimento: l + 24, angulo: -0.02 - k * 0.235 };
  });
}

export const COROA = {
  corpo: 'M-23 6L-27 -15L-13 -4L0 -23L13 -4L27 -15L23 6ZM-23 8H23V12H-23Z',
  bolas: [[-27, -17], [0, -25], [27, -17]] as readonly Ponto[],
  raioDaBola: 3.4,
  /** Onde ela pousa e de quanto acima desce. */
  y: -50,
  descida: 46,
} as const;

/** Os cristais: posição e tamanho; cada um tem a metade direita na luz e a esquerda no claro. */
export const CRISTAIS: readonly (readonly [x: number, y: number, raio: number])[] = [
  [-84, -46, 12], [86, -40, 14], [-72, 58, 9], [76, 60, 10], [-104, 6, 8], [106, 14, 8],
];
export const metadeDoCristal = (r: number, lado: 1 | -1): string => caminho([[0, -r * 1.7], [lado * r * 0.8, -r * 0.3], [0, r * 1.7]]);

/** As cinco estrelas do Ouro, em arco por cima do símbolo. */
export const ESTRELAS_DO_OURO: readonly (readonly [x: number, y: number, raio: number])[] = ([
  [-0.95, 82, 8], [-0.45, 90, 11], [0, 94, 14], [0.45, 90, 11], [0.95, 82, 8],
] as const).map(([g, r, raio]) => [r * Math.sin(g), -r * Math.cos(g), raio] as const);

/** O anel de luz do Bronze e os doze pontos dele. */
export const RAIO_DO_ANEL = 60;
export const PONTOS_DO_ANEL: readonly Ponto[] = Array.from({ length: 12 }, (_, k) => polar((k * Math.PI) / 6 - Math.PI / 2, RAIO_DO_ANEL));

/** Chama de tamanho 1, em volta do ponto de onde sobe. */
export const CHAMA = 'M0 -1.5Q.75 .1 0 .6Q-.75 .1 0 -1.5Z';

const RAIOS_DE_LUZ: Record<CodigoDaPatente, number> = { FERRO: 6, BRONZE: 8, PRATA: 10, OURO: 12, PLATINA: 12, DIAMANTE: 14, MESTRE: 16, LENDA: 18 };
const ORDEM = Object.keys(RAIOS_DE_LUZ);
/** Até onde os raios chegam: a cada patente, um pouco mais. */
export const alcanceDosRaios = (codigo: CodigoDaPatente): number => 300 + ORDEM.indexOf(codigo) * 14;
/** Os raios de luz atrás do símbolo, num caminho só, com o raio pedido. */
export function raiosDeLuz(codigo: CodigoDaPatente, raio: number): string {
  const quantos = RAIOS_DE_LUZ[codigo];
  return Array.from({ length: quantos }, (_, k) => {
    const [g, meia] = [(k / quantos) * 2 * Math.PI, 0.075 * (k % 2 ? 1 : 0.6)];
    return caminho([[0, 0], polar(g - meia, raio), polar(g + meia, raio)]);
  }).join('');
}

// ---- Partículas e pedaços: sorteio com semente fixa, para a cena ser sempre a mesma ----
function sorte(semente: number): () => number {
  let s = semente;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const varios = <T>(semente: number, quantos: number, um: (r: () => number, k: number) => T): T[] => {
  const r = sorte(semente);
  return Array.from({ length: quantos }, (_, k) => um(r, k));
};

/** Riscos de luz puxados para o centro: ângulo, segundo em que partem e de quão longe. */
export const riscos = (quantos: number) => varios(3, quantos, (r) => ({ angulo: r() * 2 * Math.PI, inicio: 0.3 + r() * 0.5, raio: 110 + r() * 120 }));
/** Estrelinhas de quatro pontas em volta do símbolo. */
export const cintilacoes = (quantos: number) => varios(12, quantos, (r) => {
  const [angulo, raio] = [r() * 2 * Math.PI, 95 + r() * 80];
  const fase = r() * 2;
  return { x: raio * Math.cos(angulo), y: raio * Math.sin(angulo) * 0.85, fase, raio: 5 + r() * 7 };
});
/** Pontos de luz que sobem devagar. */
export const pontosDeLuz = (quantos: number) => varios(31, quantos, (r, k) => ({ x: (r() - 0.5) * 330, velocidade: 0.16 + r() * 0.2, fase: r(), raio: 1.2 + r() * 1.6, k }));
/** As chamas da Lenda, atrás do símbolo. */
export const chamas = (quantos: number) => varios(4, quantos, (r, k) => ({ x: (r() - 0.5) * 150, velocidade: 0.5 + r() * 0.6, fase: r(), tamanho: 9 + r() * 9, brasa: k % 3 === 0 }));

/** As nove rachaduras, do centro para fora, em três levas (cada uma cresce inteira, por escala). */
export function rachaduras(): string[] {
  const r = sorte(8);
  const levas = ['', '', ''];
  for (let k = 0; k < 9; k++) {
    const g = (k / 9) * 2 * Math.PI + 0.2;
    const linha = [1, 2, 3].map((s) => polar(g + (r() - 0.5) * 0.7, 17 * s)).map(([x, y]) => `L${n1(x)} ${n1(y)}`).join('');
    levas[k % 3] += `M0 0${linha}`;
  }
  return levas;
}

/** O maior número de pedaços: o símbolo antigo conta no limite de partículas do aparelho fraco. */
const MAXIMO_DE_PEDACOS = 20;
export interface Pedaco { d: string; claro: boolean; angulo: number; velocidade: number; giro: number }
/** O símbolo antigo quebrado: dois pedaços por lado (um só quando são muitos lados), cada um com seu rumo e giro. */
export function pedacos(codigo: CodigoDaPatente): Pedaco[] {
  const p = pontosDaPatente(codigo);
  const partes = p.length * 2 <= MAXIMO_DE_PEDACOS ? [0.45 * 0.5, 0.45 * 1.5] : [0.45 * 1.3];
  return p.flatMap((a, k) => {
    const b = p[(k + 1) % p.length];
    return partes.map((f, m) => ({
      d: caminho([[0, 0], [a[0] * f, a[1] * f], [b[0] * f, b[1] * f]]),
      claro: partes.length > 1 ? m === 1 : k % 2 === 1,
      angulo: Math.atan2(a[1] + b[1], a[0] + b[0]) + (m - 0.5) * 0.5,
      velocidade: 250 + ((k * 37 + m * 53) % 90),
      giro: k % 2 ? 7 : -6,
    }));
  });
}

// ---- Curvas, usadas na thread de UI (de 0 a 1) ----
export const parte = (agora: number, inicio: number, duracao: number): number => {
  'worklet';
  return Math.min(1, Math.max(0, (agora - inicio) / duracao));
};
export const saindo = (x: number): number => {
  'worklet';
  return 1 - (1 - x) ** 3;
};
export const entrando = (x: number): number => {
  'worklet';
  return x ** 3;
};
export const macia = (x: number): number => {
  'worklet';
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
};
/** Passa um pouco do fim e volta: o quique. */
export const pulo = (x: number): number => {
  'worklet';
  return 1 + 2.9 * (x - 1) ** 3 + 1.9 * (x - 1) ** 2;
};
