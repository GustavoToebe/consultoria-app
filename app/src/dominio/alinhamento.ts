/**
 * "Alinhar corpos" e "Mexer nas duas juntas" do antes e depois (`docs/planos/antes-e-depois-alinhar.md`): só zoom, posição e
 * corte, nunca deformar o corpo. Vive só no app e vira `ajustes`; os pontos não vão ao servidor nem a log.
 */
import { rotuloNormalizado } from './comparacaoDeFotos';
import {
  fotoGirada,
  janelaNaFoto,
  limitarAjuste,
  PASSO_DO_TECLADO_LONGO,
  ZOOM_MAXIMO,
  type Enquadramento,
  type Ponto,
  type Rotacao,
  type Tamanho,
} from './enquadramento';

/** Base do pescoço e umbigo (ou cós do short), em fração da foto **sem giro**. */
export interface Marcas {
  pescoco: Ponto;
  referencia: Ponto;
}

export interface FotoMarcada {
  /** Tamanho natural, sem giro. */
  foto: Tamanho;
  rotacao: Rotacao;
  marcas: Marcas;
}

export interface Alinhamento {
  /** Um por foto, na ordem recebida. */
  ajustes: Enquadramento[];
  /** Nem no zoom máximo deu para igualar tudo. */
  aproximado: boolean;
}

/** Setas no ponto: 1% da foto; com Shift, 10%. */
export const PASSO_DO_PONTO = 0.01;
/** Do pescoço à referência, na vertical, no mínimo 5% da altura da foto girada. */
const DISTANCIA_MINIMA = 0.05;
const QUASE = 1e-6;

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Da foto sem giro para a foto girada (horário: (u, v) → (1 − v, u), a troca de `enquadramento`). */
export function girarPonto({ x, y }: Ponto, rotacao: Rotacao): Ponto {
  if (rotacao === 90) return { x: 1 - y, y: x };
  if (rotacao === 180) return { x: 1 - x, y: 1 - y };
  if (rotacao === 270) return { x: y, y: 1 - x };
  return { x, y };
}

/** Do toque na foto girada de volta para a foto sem giro, que é o que se guarda. */
export function desgirarPonto(p: Ponto, rotacao: Rotacao): Ponto {
  return girarPonto(p, ((360 - rotacao) % 360) as Rotacao);
}

/** Setas sobre o ponto, preso na foto. */
export function moverPonto(p: Ponto, direcaoX: -1 | 0 | 1, direcaoY: -1 | 0 | 1, shift: boolean): Ponto {
  const passo = shift ? PASSO_DO_TECLADO_LONGO : PASSO_DO_PONTO;
  return { x: entre(p.x + direcaoX * passo, 0, 1), y: entre(p.y + direcaoY * passo, 0, 1) };
}

/** A referência fica abaixo do pescoço, e não em cima dele, na foto como ela está girada. */
export function marcasServem({ pescoco, referencia }: Marcas, rotacao: Rotacao): boolean {
  return girarPonto(referencia, rotacao).y - girarPonto(pescoco, rotacao).y >= DISTANCIA_MINIMA - QUASE;
}

/** Texto do 2º ponto, pelo nome da pose (texto livre da pergunta). */
export function textoDaReferencia(rotuloDaPose: string): string {
  const palavras = rotuloNormalizado(rotuloDaPose).split(/[^a-z]+/);
  if (['costas', 'lado', 'lateral', 'perfil'].some((p) => palavras.includes(p))) return 'Toque no cós do short';
  return palavras.includes('frente') ? 'Toque no umbigo' : 'Toque no umbigo (de costas ou de lado, no cós do short)';
}

/**
 * Mesma distância vertical pescoço → referência (`D`, em px do quadro) e pescoço na mesma altura (`t`) em todas, com toda
 * foto cobrindo o quadro. Vale a menor escala comum; se falta área numa (cabeça cortada), todas aproximam e cortam na
 * mesma linha. Só a proporção do `quadro` importa. `null` = sem foto ou com pontos que não servem (`marcasServem`).
 */
export function alinhar(quadro: Tamanho, fotos: readonly FotoMarcada[]): Alinhamento | null {
  if (fotos.length === 0 || !fotos.every((f) => marcasServem(f.marcas, f.rotacao))) return null;
  const { largura: W, altura: H } = quadro;
  const corpos = fotos.map(({ foto, rotacao, marcas }) => {
    const { largura, altura: h } = fotoGirada(foto, rotacao);
    const p = girarPonto(marcas.pescoco, rotacao);
    const q = girarPonto(marcas.referencia, rotacao);
    const s0 = Math.max(W / largura, H / h);
    const d = (q.y - p.y) * h;
    const py = p.y * h;
    // `a` e `b`: o que há de foto acima e abaixo do pescoço, medido em distâncias pescoço → referência.
    return { foto, rotacao, h, s0, d, py, a: py / d, b: (h - py) / d, centroX: (p.x + q.x) / 2 };
  });
  const A = Math.min(...corpos.map((c) => c.a));
  const B = Math.min(...corpos.map((c) => c.b));
  const minimo = Math.max(...corpos.map((c) => c.s0 * c.d), H / (A + B));
  const maximo = ZOOM_MAXIMO * Math.min(...corpos.map((c) => c.s0 * c.d));
  const D = Math.min(minimo, maximo);
  const escalados = corpos.map((c) => {
    const zoom = entre(D / (c.s0 * c.d), 1, ZOOM_MAXIMO);
    return { ...c, zoom, s: c.s0 * zoom };
  });
  const media = escalados.reduce((soma, c) => soma + H / 2 + (c.py - c.h / 2) * c.s, 0) / escalados.length;
  const [menor, maior] = [H - D * B, D * A];
  const t = menor > maior ? (menor + maior) / 2 : entre(media, menor, maior);
  return {
    ajustes: escalados.map((c) => limitarAjuste(
      { zoom: c.zoom, centroX: c.centroX, centroY: (c.py + (H / 2 - t) / c.s) / c.h, rotacao: c.rotacao },
      { foto: c.foto, quadro, cobrir: true },
    )),
    aproximado: minimo > maximo + QUASE,
  };
}

export interface FotoNoQuadro {
  foto: Tamanho;
  ajuste: Enquadramento;
}

/** O grupo como uma foto só: a interseção dos retângulos das fotos no quadro, e a faixa do fator comum. */
function grupo(quadro: Tamanho, fotos: readonly FotoNoQuadro[]) {
  const itens = fotos.map(({ foto, ajuste }) => {
    const g = { foto, quadro, cobrir: true };
    const e = limitarAjuste(ajuste, g);
    const janela = janelaNaFoto(e, g);
    const s = quadro.largura / janela.largura;
    const girada = fotoGirada(foto, e.rotacao);
    const x = -janela.x * s;
    const y = -janela.y * s;
    return { e, g, s, girada, x, y, direita: x + girada.largura * s, baixo: y + girada.altura * s };
  });
  const comum = {
    x: Math.max(...itens.map((i) => i.x)),
    y: Math.max(...itens.map((i) => i.y)),
    direita: Math.min(...itens.map((i) => i.direita)),
    baixo: Math.min(...itens.map((i) => i.baixo)),
  };
  return {
    itens,
    comum,
    minimo: Math.max(...itens.map((i) => 1 / i.e.zoom), quadro.largura / (comum.direita - comum.x), quadro.altura / (comum.baixo - comum.y)),
    maximo: Math.min(...itens.map((i) => ZOOM_MAXIMO / i.e.zoom)),
  };
}

/**
 * Faixa do fator de zoom que o grupo aceita a partir de agora (1 = como está). Para o deslizante e os botões: o zoom de uma
 * foto vai de `zoom × minimo` a `zoom × maximo`.
 */
export function limitesJuntas(quadro: Tamanho, fotos: readonly FotoNoQuadro[]): { minimo: number; maximo: number } {
  const { minimo, maximo } = grupo(quadro, fotos);
  return { minimo, maximo };
}

/**
 * Mexe todas juntas: o mesmo `fator` e o mesmo deslocamento (`dx`, `dy` em px do quadro, como no arrastar), só até onde
 * todas ainda cobrem o quadro. Escala e altura relativas não mudam. `ponto` (fração do quadro, o da pinça ou do ponteiro)
 * é o que fica parado no zoom. Um ajuste por foto, na ordem.
 */
export function moverJuntas(
  quadro: Tamanho, fotos: readonly FotoNoQuadro[],
  { fator = 1, dx = 0, dy = 0, ponto = { x: 0.5, y: 0.5 } }: { fator?: number; dx?: number; dy?: number; ponto?: Ponto },
): Enquadramento[] {
  if (fotos.length === 0) return [];
  const { itens, comum, minimo, maximo } = grupo(quadro, fotos);
  const f = entre(fator, minimo, maximo);
  const [meioX, meioY] = [quadro.largura / 2, quadro.altura / 2];
  // Zoom num ponto = zoom no centro mais um deslocamento, calculado com o fator já preso (no limite, nada escorrega).
  const x = entre(dx + (1 - f) * (ponto.x - 0.5) * quadro.largura, quadro.largura - (meioX + f * (comum.direita - meioX)), -(meioX + f * (comum.x - meioX)));
  const y = entre(dy + (1 - f) * (ponto.y - 0.5) * quadro.altura, quadro.altura - (meioY + f * (comum.baixo - meioY)), -(meioY + f * (comum.y - meioY)));
  return itens.map(({ e, g, s, girada }) => limitarAjuste({
    ...e,
    zoom: e.zoom * f,
    centroX: e.centroX - x / (s * f) / girada.largura,
    centroY: e.centroY - y / (s * f) / girada.altura,
  }, g));
}
