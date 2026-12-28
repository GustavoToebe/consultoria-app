/**
 * Enquadramento de cada foto na imagem da comparação: zoom, centro e giro. Mesma conta do servidor (contrato do
 * `PedidoDeComparacao.ajustes`): gira primeiro (90° no sentido horário por passo); `w'`×`h'` são as dimensões depois do
 * giro; o quadro `qw`×`qh` é o lugar da foto na arte (`arteDaComparacao`); `s0 = max(qw/w', qh/h')` cobre o quadro e `sInt = min(qw/w', qh/h')`
 * mostra a foto inteira; o zoom é relativo a `s0`, na faixa `[sInt/s0, 3]`; a janela visível na foto girada mede
 * `qw/s × qh/s` (com `s = s0·zoom`) e o centro dela é a fração `centroX`, `centroY` da foto girada, preso para a janela
 * ficar dentro da foto no eixo em que cabe e fixo em 0,5 no eixo em que ela é maior que a foto (faixas pretas).
 * Modo `cobrir` (comparação): o zoom mínimo é 1, então nunca há faixa.
 */

export type Rotacao = 0 | 90 | 180 | 270;
export type Sentido = 'esquerda' | 'direita';

export interface Enquadramento {
  zoom: number;
  centroX: number;
  centroY: number;
  rotacao: Rotacao;
}

/** O que vai ao servidor, por foto. Foto sem item = cobrir centralizado sem giro. */
export interface AjusteDaFoto extends Enquadramento {
  fotoId: string;
}

export interface Tamanho {
  largura: number;
  altura: number;
}

/** Foto (tamanho natural, sem giro) e o quadro que ela ocupa no arquivo (px do arquivo de 1080 de largura). */
export interface Geometria {
  foto: Tamanho;
  quadro: Tamanho;
  /** Outros quadros em que a mesma foto sai (os três formatos: os que não estão na prévia); o ajuste vale em todos. */
  outrosQuadros?: readonly Tamanho[];
  /** Zoom mínimo 1: a foto sempre cobre o quadro (comparação). Desligado, vai até a foto inteira. */
  cobrir?: boolean;
}

/** Ponto no quadro em fração da largura e da altura (0 a 1). */
export interface Ponto {
  x: number;
  y: number;
}

export interface Janela {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export const ZOOM_MAXIMO = 3;
/** Botões e `+`/`−` do teclado: passos de 25%. */
export const PASSO_DO_ZOOM = 0.25;
/** Setas: 2% do quadro; com Shift, 10%. */
export const PASSO_DO_TECLADO = 0.02;
export const PASSO_DO_TECLADO_LONGO = 0.1;
/** Abaixo disso o zoom é igual (arredondamento do gesto). */
const QUASE = 1e-6;

export function ajustePadrao(): Enquadramento {
  return { zoom: 1, centroX: 0.5, centroY: 0.5, rotacao: 0 };
}

export function ehPadrao(e: Enquadramento): boolean {
  return e.rotacao === 0 && Math.abs(e.zoom - 1) < QUASE && Math.abs(e.centroX - 0.5) < QUASE && Math.abs(e.centroY - 0.5) < QUASE;
}

export function fotoGirada(foto: Tamanho, rotacao: Rotacao): Tamanho {
  return rotacao === 90 || rotacao === 270 ? { largura: foto.altura, altura: foto.largura } : foto;
}

function escalas(foto: Tamanho, rotacao: Rotacao, quadro: Tamanho) {
  const g = fotoGirada(foto, rotacao);
  const a = quadro.largura / g.largura;
  const b = quadro.altura / g.altura;
  return { cobrir: Math.max(a, b), inteira: Math.min(a, b), girada: g };
}

export function limitesDoZoom(largura: number, altura: number, rotacao: Rotacao, qw: number, qh: number): { minimo: number; maximo: number } {
  const { cobrir, inteira } = escalas({ largura, altura }, rotacao, { largura: qw, altura: qh });
  return { minimo: inteira / cobrir, maximo: ZOOM_MAXIMO };
}

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Prende o centro num eixo: dentro da foto se a janela cabe; 0,5 se ela é maior que a foto. */
function centroNoEixo(centro: number, janela: number, foto: number): number {
  if (janela >= foto - QUASE) return 0.5;
  const metade = janela / foto / 2;
  return entre(centro, metade, 1 - metade);
}

function normalizarRotacao(r: number): Rotacao {
  const n = (((Math.round(r / 90) * 90) % 360) + 360) % 360;
  return n as Rotacao;
}

export function limitarAjuste(e: Enquadramento, g: Geometria): Enquadramento {
  return limitarEmTodos(e, g.foto, [g.quadro, ...(g.outrosQuadros ?? [])], g.cobrir);
}

/**
 * Prende contra vários quadros de uma vez (os três formatos: cada quadro tem uma altura):
 * o zoom mínimo é o maior dos mínimos e o centro tem de valer em todos. Os intervalos do centro contêm 0,5, então prender
 * um depois do outro dá a interseção.
 */
export function limitarEmTodos(e: Enquadramento, foto: Tamanho, quadros: readonly Tamanho[], cobrir = false): Enquadramento {
  const rotacao = normalizarRotacao(e.rotacao);
  if (foto.largura <= 0 || foto.altura <= 0 || quadros.length === 0) return { ...e, rotacao };
  const minimo = zoomMinimo(foto, rotacao, quadros, cobrir);
  const zoom = entre(Number.isFinite(e.zoom) ? e.zoom : 1, minimo, ZOOM_MAXIMO);
  let centroX = Number.isFinite(e.centroX) ? e.centroX : 0.5;
  let centroY = Number.isFinite(e.centroY) ? e.centroY : 0.5;
  for (const quadro of quadros) {
    const { cobrir, girada } = escalas(foto, rotacao, quadro);
    const s = cobrir * zoom;
    centroX = centroNoEixo(centroX, quadro.largura / s, girada.largura);
    centroY = centroNoEixo(centroY, quadro.altura / s, girada.altura);
  }
  return { zoom, centroX, centroY, rotacao };
}

/** Retângulo visível, em px da foto girada (pode passar da foto no eixo em que a janela é maior: faixas pretas). */
export function janelaNaFoto(e: Enquadramento, g: Geometria): Janela {
  const { cobrir, girada } = escalas(g.foto, e.rotacao, g.quadro);
  const s = cobrir * e.zoom;
  const largura = g.quadro.largura / s;
  const altura = g.quadro.altura / s;
  return { x: e.centroX * girada.largura - largura / 2, y: e.centroY * girada.altura - altura / 2, largura, altura };
}

/** Aproxima (fator > 1) ou afasta mantendo parado o ponto da foto que está sob o dedo ou o ponteiro. */
export function zoomNoPonto(e: Enquadramento, g: Geometria, ponto: Ponto, fator: number): Enquadramento {
  const { cobrir, girada } = escalas(g.foto, e.rotacao, g.quadro);
  const zoom = limitarAjuste({ ...e, zoom: e.zoom * fator }, g).zoom;
  const antes = cobrir * e.zoom;
  const depois = cobrir * zoom;
  // Ponto da foto sob o ponteiro: centro + deslocamento no quadro / escala. Ele fica no mesmo lugar do quadro.
  const dx = (ponto.x - 0.5) * g.quadro.largura;
  const dy = (ponto.y - 0.5) * g.quadro.altura;
  const px = e.centroX * girada.largura + dx / antes;
  const py = e.centroY * girada.altura + dy / antes;
  return limitarAjuste({ ...e, zoom, centroX: (px - dx / depois) / girada.largura, centroY: (py - dy / depois) / girada.altura }, g);
}

/** Arrastar: a foto acompanha o dedo; `dx`, `dy` em px do quadro (do arquivo). */
export function moverPorPixels(e: Enquadramento, g: Geometria, dx: number, dy: number): Enquadramento {
  const { cobrir, girada } = escalas(g.foto, e.rotacao, g.quadro);
  const s = cobrir * e.zoom;
  return limitarAjuste({ ...e, centroX: e.centroX - dx / s / girada.largura, centroY: e.centroY - dy / s / girada.altura }, g);
}

/** Tocar ou clicar: o ponto tocado vai ao centro do quadro. */
export function centralizarEm(e: Enquadramento, g: Geometria, ponto: Ponto): Enquadramento {
  return moverPorPixels(e, g, (0.5 - ponto.x) * g.quadro.largura, (0.5 - ponto.y) * g.quadro.altura);
}

export function girar(rotacao: Rotacao, sentido: Sentido): Rotacao {
  return normalizarRotacao(rotacao + (sentido === 'direita' ? 90 : -90));
}

/** O mesmo ajuste girado 90°: o centro gira junto (horário: (u, v) → (1 − v, u); anti-horário: (u, v) → (v, 1 − u)). */
function girado(e: Enquadramento, sentido: Sentido): Enquadramento {
  return {
    ...e,
    rotacao: girar(e.rotacao, sentido),
    centroX: sentido === 'direita' ? 1 - e.centroY : e.centroY,
    centroY: sentido === 'direita' ? e.centroX : 1 - e.centroX,
  };
}

/** Gira mantendo no centro o mesmo ponto da foto (o centro gira junto) e o zoom. */
export function girarAjuste(e: Enquadramento, g: Geometria, sentido: Sentido): Enquadramento {
  return limitarAjuste(girado(e, sentido), g);
}

export function passoDoTeclado(shift: boolean): number {
  return shift ? PASSO_DO_TECLADO_LONGO : PASSO_DO_TECLADO;
}

/** Setas: a foto anda como no arrastar, `passoDoTeclado` do quadro por toque. */
export function moverPorTeclado(e: Enquadramento, g: Geometria, direcaoX: -1 | 0 | 1, direcaoY: -1 | 0 | 1, shift: boolean): Enquadramento {
  const passo = passoDoTeclado(shift);
  return moverPorPixels(e, g, direcaoX * passo * g.quadro.largura, direcaoY * passo * g.quadro.altura);
}

/** Botões e `+`/`−`: um passo de 25% a partir do zoom atual, no centro do quadro. */
export function zoomPorPasso(e: Enquadramento, g: Geometria, direcao: -1 | 1): Enquadramento {
  return limitarAjuste({ ...e, zoom: e.zoom + direcao * PASSO_DO_ZOOM }, g);
}

/** Zoom mínimo que vale em todos os quadros: o do quadro mais exigente (a foto inteira cabe nele). */
export function zoomMinimo(foto: Tamanho, rotacao: Rotacao, quadros: readonly Tamanho[], cobrir = false): number {
  if (cobrir || foto.largura <= 0 || foto.altura <= 0 || quadros.length === 0) return 1;
  return Math.max(...quadros.map((q) => limitesDoZoom(foto.largura, foto.altura, rotacao, q.largura, q.altura).minimo));
}

/** Controle deslizante: vai direto a um zoom, no centro do quadro, preso aos limites. */
export function zoomEm(e: Enquadramento, g: Geometria, zoom: number): Enquadramento {
  return limitarAjuste({ ...e, zoom }, g);
}

/** Roda do mouse e pinça do trackpad (que chega como roda com Ctrl): cada 100 px de roda ≈ ×1,4. */
export function fatorDaRoda(deltaY: number): number {
  return Math.exp(-deltaY / 300);
}

export function textoDoZoom(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}

/**
 * Os ajustes do pedido: só fotos do pedido, já presos aos quadros em que saem, e só os que mudam algo (sem item = padrão).
 * Foto sem tamanho conhecido vai como está (o servidor prende de novo).
 */
export function ajustesDoPedido(
  ajustes: Readonly<Record<string, Enquadramento>>,
  fotos: readonly { fotoId: string; quadros: readonly Tamanho[] }[],
  tamanhos: Readonly<Record<string, Tamanho>>,
  cobrir = false,
): AjusteDaFoto[] {
  const vistos = new Set<string>();
  const saida: AjusteDaFoto[] = [];
  for (const { fotoId, quadros } of fotos) {
    const ajuste = ajustes[fotoId];
    if (!ajuste || vistos.has(fotoId)) continue;
    vistos.add(fotoId);
    const tamanho = tamanhos[fotoId];
    const preso = tamanho ? limitarEmTodos(ajuste, tamanho, quadros, cobrir) : cobrir ? { ...ajuste, zoom: Math.max(1, ajuste.zoom) } : ajuste;
    if (!ehPadrao(preso)) saida.push({ fotoId, ...preso });
  }
  return saida;
}

// ---------------------------------------------------------------------------------------------------------------------
// Quadro = a própria foto (ajuste da foto no envio da atualização): o quadro tem as medidas da foto girada, então o zoom
// mínimo é 1 (a foto inteira, sem faixa), aproximar recorta na mesma proporção e girar troca retrato e paisagem. O
// recorte é aplicado no aparelho (`recorteFinal`): só o que está no quadro sai do celular.

export function geometriaNoFormato(foto: Tamanho, rotacao: Rotacao): Geometria {
  return { foto, quadro: fotoGirada(foto, rotacao) };
}

/** Quadro de medida própria que a foto sempre cobre (o cartão do treino): zoom de 1 (sem faixa) a 3 e o centro dentro da foto. */
export function limitarCobrindo(e: Enquadramento, foto: Tamanho, quadro: Tamanho): Enquadramento {
  return limitarAjuste({ ...e, zoom: Math.max(1, Number.isFinite(e.zoom) ? e.zoom : 1) }, { foto, quadro });
}

/** Gira 90° no modo "quadro = a foto": o quadro gira junto, o centro acompanha e o zoom fica. */
export function girarNoFormato(e: Enquadramento, foto: Tamanho, sentido: Sentido): Enquadramento {
  const novo = girado(e, sentido);
  return limitarAjuste(novo, geometriaNoFormato(foto, novo.rotacao));
}

/** O que aplicar na foto (nesta ordem): girar `rotacao` graus no sentido horário e recortar o retângulo, em px da foto girada. */
export interface Recorte {
  rotacao: Rotacao;
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/**
 * Recorte final no modo "quadro = a foto": a janela visível em px inteiros, presa dentro da foto girada depois de
 * arredondar (um pixel fora e o recorte falha no Android). `null` = sem ajuste: a foto vai como está, sem reencodar.
 * Com `quadro` (medida própria, sempre coberta), recorta sempre, também sem ajuste: a proporção sai a do quadro.
 */
export function recorteFinal(e: Enquadramento, foto: Tamanho, quadro?: Tamanho): Recorte | null {
  if (!(foto.largura > 0) || !(foto.altura > 0)) return null;
  const rotacao = normalizarRotacao(e.rotacao);
  const g = quadro ? { foto, quadro } : geometriaNoFormato(foto, rotacao);
  const preso = quadro ? limitarCobrindo({ ...e, rotacao }, foto, quadro) : limitarAjuste({ ...e, rotacao }, g);
  if (!quadro && ehPadrao(preso)) return null;
  const j = janelaNaFoto(preso, g);
  const { largura, altura } = fotoGirada(foto, rotacao);
  const x0 = entre(Math.round(j.x), 0, largura - 1);
  const y0 = entre(Math.round(j.y), 0, altura - 1);
  const x1 = entre(Math.round(j.x + j.largura), x0 + 1, largura);
  const y1 = entre(Math.round(j.y + j.altura), y0 + 1, altura);
  return { rotacao, originX: x0, originY: y0, width: x1 - x0, height: y1 - y0 };
}
