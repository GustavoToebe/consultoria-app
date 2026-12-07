import type { ModoDoTema } from '../tema/tokens';

/** Um retângulo arredondado dos cartões-fantasma das laterais. */
export interface CartaoFantasma {
  x: number;
  y: number;
  largura: number;
  altura: number;
  /** O do meio de cada coluna, na cor de destaque, com uma linha atravessando. */
  destaque: boolean;
}

export interface OpacidadesDoFundo {
  grade: number;
  marcador: number;
  cantoneira: number;
  fantasmaFundo: number;
  fantasmaBorda: number;
  destaqueFundo: number;
  destaqueBorda: number;
  linhaDoDestaque: number;
  brilho: number;
  almofadaCentro: number;
  almofadaMeio: number;
}

export interface DesenhoDoFundoDaEntrada {
  largura: number;
  altura: number;
  /** Posições das linhas da grade (x das verticais, y das horizontais). */
  verticais: number[];
  horizontais: number[];
  /** Cruzamentos da grade marcados com um "+". */
  marcadores: { x: number; y: number }[];
  /** As quatro cantoneiras ("⌐"), como caminhos SVG. */
  cantoneiras: string[];
  fantasmas: CartaoFantasma[];
  /** Brilho vermelho bem fraco no alto, no meio. */
  brilho: { cx: number; cy: number; rx: number; ry: number };
  /** Disco na cor do fundo atrás do formulário: apaga a grade onde ficam o título e os campos. */
  almofada: { cx: number; cy: number; rx: number; ry: number };
  opacidades: OpacidadesDoFundo;
}

/** Passo da grade (as linhas centralizadas na tela). */
export const PASSO_DA_GRADE = 180;
/** Abaixo disto (celular) só a grade, mais apagada: sem cartões, cantoneiras nem brilho. */
export const LARGURA_COMPACTA_DO_FUNDO = 600;
/** Os cartões-fantasma só aparecem com folga ao lado do formulário (440 px no meio). */
export const LARGURA_DOS_FANTASMAS = 1100;
const TAMANHO_DA_CANTONEIRA = 20;
const RECUO_DA_CANTONEIRA = 30;
const FANTASMA = { largura: 164, altura: 43, vao: 28 };

const arred = (n: number) => Math.round(n * 10) / 10;

function eixos(centro: number, limite: number): number[] {
  const resultado: number[] = [];
  const passos = Math.ceil(limite / PASSO_DA_GRADE);
  for (let k = -passos; k <= passos; k++) {
    const pos = centro + k * PASSO_DA_GRADE;
    if (pos > 0 && pos < limite) resultado.push(arred(pos));
  }
  return resultado;
}

export function opacidadesDoFundoDaEntrada(modo: ModoDoTema, compacta: boolean): OpacidadesDoFundo {
  const escuro = modo === 'ESCURO';
  const f = compacta ? 0.7 : 1;
  return {
    grade: (escuro ? 0.06 : 0.07) * f,
    marcador: (escuro ? 0.22 : 0.2) * f,
    cantoneira: escuro ? 0.28 : 0.25,
    fantasmaFundo: 0.03,
    fantasmaBorda: escuro ? 0.07 : 0.08,
    destaqueFundo: escuro ? 0.09 : 0.06,
    destaqueBorda: escuro ? 0.18 : 0.16,
    linhaDoDestaque: 0.12,
    brilho: escuro ? 0.12 : 0.06,
    almofadaCentro: escuro ? 0.9 : 0.88,
    almofadaMeio: escuro ? 0.55 : 0.5,
  };
}

/** Três cartões empilhados, centrados em (cx, cy). */
function colunaDeFantasmas(cx: number, cy: number): CartaoFantasma[] {
  const { largura, altura, vao } = FANTASMA;
  const topo = cy - (altura * 3 + vao * 2) / 2;
  return [0, 1, 2].map((i) => ({
    x: arred(cx - largura / 2),
    y: arred(topo + i * (altura + vao)),
    largura,
    altura,
    destaque: i === 1,
  }));
}

/**
 * Papel de parede das telas de entrada (escolhido em 07/12): grade técnica centralizada com "+" nos cruzamentos,
 * cantoneiras nos quatro cantos, um brilho vermelho bem fraco no alto e, em tela larga, três cartões-fantasma de cada lado
 * do formulário (o do meio na cor de destaque). Tudo dentro de `[0, largura] × [0, altura]`. Determinístico.
 */
export function desenhoDoFundoDaEntrada(larguraBruta: number, alturaBruta: number, modo: ModoDoTema): DesenhoDoFundoDaEntrada | null {
  const largura = Math.floor(larguraBruta);
  const altura = Math.floor(alturaBruta);
  if (!(largura > 0) || !(altura > 0)) return null;
  const compacta = largura < LARGURA_COMPACTA_DO_FUNDO;
  const cx = arred(largura / 2);
  const cy = arred(altura / 2);
  const verticais = eixos(cx, largura);
  const horizontais = eixos(cy, altura);
  const marcadores = verticais.flatMap((x) => horizontais.map((y) => ({ x, y })));

  const r = RECUO_DA_CANTONEIRA;
  const t = TAMANHO_DA_CANTONEIRA;
  const cantoneiras = compacta ? [] : [
    `M${r} ${r + t} L${r} ${r} L${r + t} ${r}`,
    `M${largura - r - t} ${r} L${largura - r} ${r} L${largura - r} ${r + t}`,
    `M${r} ${altura - r - t} L${r} ${altura - r} L${r + t} ${altura - r}`,
    `M${largura - r - t} ${altura - r} L${largura - r} ${altura - r} L${largura - r} ${altura - r - t}`,
  ];

  // Uma coluna de cartões no meio da faixa entre a borda e o formulário, a esquerda um pouco abaixo do centro e a direita
  // um pouco acima (como na prévia escolhida).
  const fantasmas = largura >= LARGURA_DOS_FANTASMAS && altura >= 520
    ? [
      ...colunaDeFantasmas(arred(largura * 0.19), arred(cy + PASSO_DA_GRADE * 0.28)),
      ...colunaDeFantasmas(arred(largura * 0.81), arred(cy - PASSO_DA_GRADE * 0.26)),
    ]
    : [];

  return {
    largura,
    altura,
    verticais,
    horizontais,
    marcadores,
    cantoneiras,
    fantasmas,
    brilho: compacta ? { cx, cy: 0, rx: 0, ry: 0 } : { cx, cy: arred(altura * 0.1), rx: arred(Math.min(largura * 0.22, 340)), ry: arred(Math.min(altura * 0.22, 220)) },
    almofada: { cx, cy, rx: arred(Math.min(largura / 2, 380)), ry: arred(Math.min(altura / 2, 400)) },
    opacidades: opacidadesDoFundoDaEntrada(modo, compacta),
  };
}
