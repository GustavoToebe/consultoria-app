/**
 * Tarjas do "Ajustar foto" (cobrir rosto e partes íntimas antes do envio; `docs/planos/cobrir-foto-14-12.md`). A tarja
 * vive em frações (0..1) do quadro de saída, o mesmo retângulo que a prévia mostra: o que fica embaixo dela na tela é o
 * que sai coberto no arquivo. A pintura nos pixels (no aparelho, antes de qualquer envio) usa `emPixels`.
 */

export type TipoDeTarja = 'rosto' | 'intimas';

export interface Tarja {
  id: string;
  tipo: TipoDeTarja;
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
 * Tarja nova no lugar sugerido (sem detecção automática): rosto em cima ao centro, um pouco mais alto que largo;
 * partes íntimas no meio, mais larga que alta. `proporcao` = largura ÷ altura do quadro (para o formato sair igual em
 * retrato e paisagem).
 */
export function novaTarja(tipo: TipoDeTarja, id: string, proporcao: number): Tarja {
  const p = Number.isFinite(proporcao) && proporcao > 0 ? proporcao : 3 / 4;
  const largura = tipo === 'rosto' ? 0.34 : 0.42;
  // Altura em fração do quadro para a forma na tela: rosto 1,25 × a largura; partes íntimas 0,6 ×.
  const altura = largura * p * (tipo === 'rosto' ? 1.25 : 0.6);
  const centroY = tipo === 'rosto' ? 0.04 + altura / 2 : 0.5;
  return limitarTarja({ id, tipo, largura, altura, x: (1 - largura) / 2, y: centroY - altura / 2 });
}

export function moverTarja(t: Tarja, dx: number, dy: number): Tarja {
  return limitarTarja({ ...t, x: t.x + dx, y: t.y + dy });
}

/** Alça do canto de baixo à direita: o canto de cima fica parado e o tamanho para na borda do quadro. */
export function redimensionarTarja(t: Tarja, dLargura: number, dAltura: number): Tarja {
  return limitarTarja({
    ...t,
    largura: entre(t.largura + dLargura, LADO_MINIMO, 1 - t.x),
    altura: entre(t.altura + dAltura, LADO_MINIMO, 1 - t.y),
  });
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

export function redimensionarPelaTela(t: Tarja, dx: number, dy: number, caixa: { largura: number; altura: number }): Tarja {
  if (caixa.largura <= 0 || caixa.altura <= 0) return t;
  return redimensionarTarja(t, dx / caixa.largura, dy / caixa.altura);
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

/** Nome da tarja para o leitor e os botões ("Tarja do rosto", "Tarja 2 das partes íntimas"). */
export function rotuloDaTarja(tarjas: readonly Tarja[], t: Tarja): string {
  const doTipo = tarjas.filter((o) => o.tipo === t.tipo);
  const n = doTipo.length > 1 ? ` ${doTipo.indexOf(t) + 1}` : '';
  return t.tipo === 'rosto' ? `Tarja${n} do rosto` : `Tarja${n} das partes íntimas`;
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
