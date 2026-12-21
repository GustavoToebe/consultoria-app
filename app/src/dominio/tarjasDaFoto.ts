/**
 * Tarjas do "Ajustar foto" ("Cobrir área" antes do envio; `docs/planos/cobrir-foto-14-12.md`, pedido 18 de 15/12). A tarja
 * vive em frações (0..1) do quadro de saída, o mesmo retângulo que a prévia mostra: o que fica embaixo dela na tela é o
 * que sai coberto no arquivo. A pintura nos pixels (no aparelho, antes de qualquer envio) usa `emPixels`.
 */

export interface Tarja {
  id: string;
  /** Canto de cima à esquerda e tamanho, em frações do quadro. */
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export interface RetanguloEmPixels {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/** Menor lado da tarja (fração do quadro): dá para pegar com o dedo e nunca some. */
export const LADO_MINIMO = 0.06;
export const MAXIMO_DE_TARJAS = 12;
/** Setas: 2% do quadro (Shift: 10%), como o enquadramento. */
export const PASSO_DA_TARJA = 0.02;
export const PASSO_DA_TARJA_LONGO = 0.1;
/** `+`/`−`: 10% maior ou menor, em volta do centro. */
export const FATOR_DO_TAMANHO = 1.1;
const LIMITE_DO_DESFAZER = 50;


const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Tamanho entre o mínimo e o quadro inteiro, e a tarja inteira dentro do quadro (empurra para dentro, não corta). */
export function limitarTarja(t: Tarja): Tarja {
  const largura = entre(t.largura, LADO_MINIMO, 1);
  const altura = entre(t.altura, LADO_MINIMO, 1);
  return { ...t, largura, altura, x: entre(t.x, 0, 1 - largura), y: entre(t.y, 0, 1 - altura) };
}

/**
 * Tarja desenhada com o dedo: do ponto onde o arrasto começou (`a`) ao ponto atual (`b`), em frações do quadro, em
 * qualquer direção. Nunca menor que o mínimo e sempre dentro do quadro. Sem detecção automática: quem decide é a pessoa.
 */
export function tarjaDesenhada(id: string, a: { x: number; y: number }, b: { x: number; y: number }): Tarja {
  const x0 = entre(Math.min(a.x, b.x), 0, 1);
  const y0 = entre(Math.min(a.y, b.y), 0, 1);
  const x1 = entre(Math.max(a.x, b.x), 0, 1);
  const y1 = entre(Math.max(a.y, b.y), 0, 1);
  return limitarTarja({ id, x: x0, y: y0, largura: x1 - x0, altura: y1 - y0 });
}

/**
 * "Adicionar tarja" (sem arrastar, WCAG 2.5.7): quadrada na tela, no centro do quadro. `proporcao` = largura ÷ altura do
 * quadro (para sair quadrada em retrato e em paisagem).
 */
export function tarjaNoCentro(id: string, proporcao: number): Tarja {
  const p = Number.isFinite(proporcao) && proporcao > 0 ? proporcao : 3 / 4;
  const largura = 0.3;
  const altura = largura * p;
  return limitarTarja({ id, largura, altura, x: (1 - largura) / 2, y: (1 - altura) / 2 });
}

export function moverTarja(t: Tarja, dx: number, dy: number): Tarja {
  return limitarTarja({ ...t, x: t.x + dx, y: t.y + dy });
}

/** Canto que se arrasta: no = em cima à esquerda, ne = em cima à direita, so = embaixo à esquerda, se = embaixo à direita. */
export type CantoDaTarja = 'no' | 'ne' | 'so' | 'se';

/** Alça de um canto: o canto oposto fica parado; o arrastado para na borda do quadro e no tamanho mínimo. */
export function redimensionarPeloCanto(t: Tarja, canto: CantoDaTarja, dx: number, dy: number): Tarja {
  const direita = t.x + t.largura;
  const baixo = t.y + t.altura;
  const esquerdo = canto === 'no' || canto === 'so';
  const deCima = canto === 'no' || canto === 'ne';
  const x0 = esquerdo ? entre(t.x + dx, 0, direita - LADO_MINIMO) : t.x;
  const x1 = esquerdo ? direita : entre(direita + dx, t.x + LADO_MINIMO, 1);
  const y0 = deCima ? entre(t.y + dy, 0, baixo - LADO_MINIMO) : t.y;
  const y1 = deCima ? baixo : entre(baixo + dy, t.y + LADO_MINIMO, 1);
  return limitarTarja({ ...t, x: x0, y: y0, largura: x1 - x0, altura: y1 - y0 });
}

/** Teclado (`+`/`−`): muda o tamanho em volta do centro. */
export function escalarTarja(t: Tarja, fator: number): Tarja {
  const largura = entre(t.largura * fator, LADO_MINIMO, 1);
  const altura = entre(t.altura * fator, LADO_MINIMO, 1);
  return limitarTarja({ ...t, largura, altura, x: t.x + (t.largura - largura) / 2, y: t.y + (t.altura - altura) / 2 });
}

export function moverTarjaPorTeclado(t: Tarja, direcaoX: -1 | 0 | 1, direcaoY: -1 | 0 | 1, longo: boolean): Tarja {
  const passo = longo ? PASSO_DA_TARJA_LONGO : PASSO_DA_TARJA;
  return moverTarja(t, direcaoX * passo, direcaoY * passo);
}

/** Arrasto na tela (px da tela) para frações do quadro, pelo tamanho do quadro na tela. */
export function moverPelaTela(t: Tarja, dx: number, dy: number, caixa: { largura: number; altura: number }): Tarja {
  if (caixa.largura <= 0 || caixa.altura <= 0) return t;
  return moverTarja(t, dx / caixa.largura, dy / caixa.altura);
}

export function redimensionarPelaTela(t: Tarja, canto: CantoDaTarja, dx: number, dy: number, caixa: { largura: number; altura: number }): Tarja {
  if (caixa.largura <= 0 || caixa.altura <= 0) return t;
  return redimensionarPeloCanto(t, canto, dx / caixa.largura, dy / caixa.altura);
}

/**
 * Retângulo da tarja em pixels da imagem final. Arredonda para FORA (começo para baixo, fim para cima): a borda nunca
 * deixa uma linha da foto descoberta. Sempre dentro da imagem.
 */
export function emPixels(t: Tarja, largura: number, altura: number): RetanguloEmPixels {
  // A folga tira só o ruído do ponto flutuante (0,3 × 100 = 30,000000000000004 não vira 31).
  const abaixo = (v: number) => Math.floor(v + 1e-9);
  const acima = (v: number) => Math.ceil(v - 1e-9);
  const x0 = entre(abaixo(t.x * largura), 0, largura);
  const y0 = entre(abaixo(t.y * altura), 0, altura);
  const x1 = entre(acima((t.x + t.largura) * largura), 0, largura);
  const y1 = entre(acima((t.y + t.altura) * altura), 0, altura);
  return { x: x0, y: y0, largura: Math.max(0, x1 - x0), altura: Math.max(0, y1 - y0) };
}

/** As tarjas em pixels, sem as vazias. */
export function retangulosParaPintar(tarjas: readonly Tarja[], largura: number, altura: number): RetanguloEmPixels[] {
  return tarjas.map((t) => emPixels(t, largura, altura)).filter((r) => r.largura > 0 && r.altura > 0);
}

/** Nome da tarja para o leitor e os botões ("Tarja 1", "Tarja 2"), pela ordem na foto. */
export function rotuloDaTarja(tarjas: readonly Tarja[], t: Tarja): string {
  return `Tarja ${tarjas.findIndex((o) => o.id === t.id) + 1}`;
}

/** Histórico do desfazer: cada mudança terminada (pôr, soltar o arrasto, tecla, remover) é um passo. */
export interface HistoricoDeTarjas {
  atual: readonly Tarja[];
  anteriores: readonly (readonly Tarja[])[];
}

export const historicoVazio = (): HistoricoDeTarjas => ({ atual: [], anteriores: [] });

export function registrar(h: HistoricoDeTarjas, novas: readonly Tarja[]): HistoricoDeTarjas {
  if (novas === h.atual) return h;
  return { atual: novas, anteriores: [...h.anteriores, h.atual].slice(-LIMITE_DO_DESFAZER) };
}

export function desfazer(h: HistoricoDeTarjas): HistoricoDeTarjas {
  if (!h.anteriores.length) return h;
  return { atual: h.anteriores[h.anteriores.length - 1], anteriores: h.anteriores.slice(0, -1) };
}

export const podeDesfazer = (h: HistoricoDeTarjas) => h.anteriores.length > 0;

/** Troca uma tarja da lista (mesmo id). */
export function trocarTarja(tarjas: readonly Tarja[], nova: Tarja): Tarja[] {
  return tarjas.map((t) => (t.id === nova.id ? nova : t));
}

export function semTarja(tarjas: readonly Tarja[], id: string): Tarja[] {
  return tarjas.filter((t) => t.id !== id);
}
