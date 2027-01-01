import type { Fonte } from '../api/tipos';
import dados from './largurasDasFontes.json';

/**
 * Descrição de uma imagem para redes sociais, igual ao pacote `arte` da API: medidas, fundo e elementos na ordem do desenho.
 * A prévia (`arte/PreviaDaArte`) desenha esta descrição na tela e o servidor (`RenderizadorDeArte`) desenha a mesma no JPEG;
 * `paridade-arte/arte-casos.json` trava os dois. Medidas em px do arquivo; cores em `#RRGGBB` (cor de arquivo, não de tela).
 */
export type FormatoDaArte = 'QUADRADO' | 'FEED' | 'STORIES';
/** `TEXTO` é a letra do app; `TEXTO_LEVE` e `SERIFADA`, só dos posts; as outras são as do nome da consultoria. */
export type FonteDaArte = Fonte | 'TEXTO' | 'TEXTO_LEVE' | 'SERIFADA';

export const LARGURA_DA_ARTE = 1080;
/** Raio do desfoque na prévia, em px da arte: parecido com o que a miniatura do servidor (`FotoDaArte.desfocada`) dá. */
export const DESFOQUE_DA_ARTE = 40;
/** O preto sobre o desfoque (o `SOMBRA_DO_DESFOQUE` do servidor). */
export const SOMBRA_DO_DESFOQUE = 'rgba(0,0,0,0.55)';
export const ALTURAS: Record<FormatoDaArte, number> = { QUADRADO: 1080, FEED: 1350, STORIES: 1920 };
export const FORMATOS_DA_ARTE: readonly FormatoDaArte[] = ['QUADRADO', 'FEED', 'STORIES'];

export interface Retangulo {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export type ElementoDaArte =
  | { tipo: 'forma'; lugar: Retangulo; cor: string; raio: number }
  /** Luz difusa atrás de tudo: degradê radial na elipse do lugar, da cor no meio (`opacidade` em %) até sumir na borda. */
  | { tipo: 'halo'; lugar: Retangulo; cor: string; opacidade: number }
  | { tipo: 'foto'; lugar: Retangulo; raio: number; indice: number }
  /** A foto `indice` inteira (girada, sem zoom nem centro) cobrindo o lugar, desfocada e escurecida: é fundo. */
  | { tipo: 'desfoque'; lugar: Retangulo; indice: number }
  | { tipo: 'logo'; lugar: Retangulo; alinhar?: Alinhamento }
  /**
   * Linha pelos pontos (contados do canto do `lugar`), com pontas e cantos redondos; com `cheio`, fecha e preenche. Os pontos podem
   * passar do lugar e da arte.
   */
  | { tipo: 'traco'; lugar: Retangulo; pontos: { x: number; y: number }[]; cor: string; espessura: number; cheio: boolean; brilho?: BrilhoDaArte }
  | TextoDaArte;

export type Alinhamento = 'ESQUERDA' | 'DIREITA';

/**
 * Brilho em volta das letras ou de um traço: `camadas` contornos da cor, um sobre o outro, cada um com a `opacidade` em %; o mais largo passa
 * `raio` px do desenho da letra. Sem desfoque: a tela e o arquivo fazem a mesma conta.
 */
export interface BrilhoDaArte { cor: string; raio: number; camadas: number; opacidade: number }

/**
 * No meio do lugar, ou encostado num lado com `alinhar`: o maior tamanho entre `minimo` e `maximo` que cabe em até `linhas`.
 * `entrelinha`, em centésimos do tamanho, troca a altura de linha.
 */
export interface TextoDaArte {
  tipo: 'texto';
  lugar: Retangulo;
  texto: string;
  fonte: FonteDaArte;
  cor: string;
  maximo: number;
  minimo: number;
  linhas: number;
  alinhar?: Alinhamento;
  entrelinha?: number;
  brilho?: BrilhoDaArte;
}

export interface Arte {
  largura: number;
  altura: number;
  fundo: string;
  elementos: ElementoDaArte[];
}

/** `base` é a linha de base, em px da arte. `cortado`: nem no menor tamanho coube, e o fim virou reticências. */
export interface TextoAjustado {
  tamanho: number;
  linhas: { texto: string; base: number }[];
  cortado: boolean;
}

const ENTRELINHA = 115;
export const entrelinhaDoTexto = (t: TextoDaArte): number => t.entrelinha ?? ENTRELINHA;
const PASSO = 2;
const RETICENCIAS = '…';

const posicoes = new Map([...dados.caracteres].map((c, i) => [c, i]));
const fontes: Record<FonteDaArte, { capitular: number; larguras: number[] }> = dados.fontes;

function larguraDaLetra(letra: string, fonte: FonteDaArte): number {
  const i = posicoes.get(letra);
  return i === undefined ? 0 : fontes[fonte].larguras[i];
}

/** Largura do texto em milésimos do tamanho da fonte (sem kerning, como no arquivo). */
export function larguraDoTexto(texto: string, fonte: FonteDaArte): number {
  let soma = 0;
  for (const letra of texto) soma += larguraDaLetra(letra, fonte);
  return soma;
}

/** Toda letra existe na fonte (emoji e outros alfabetos, não). */
export function escreveNaFonte(texto: string, fonte: FonteDaArte): boolean {
  return [...texto].every((letra) => larguraDaLetra(letra, fonte) > 0);
}

/** Espaços repetidos, quebras de linha e o espaço rígido viram um espaço só. */
export function limparTexto(texto: string): string {
  return texto.replace(/[\s\u00a0]+/g, ' ').trim();
}

const cabe = (linha: string, t: TextoDaArte, tamanho: number) => larguraDoTexto(linha, t.fonte) * tamanho <= t.lugar.largura * 1000;

/** Linhas cheias da esquerda para a direita; `null` se uma palavra sozinha não cabe. */
function quebrar(palavras: readonly string[], t: TextoDaArte, tamanho: number): string[] | null {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of palavras) {
    if (!cabe(palavra, t, tamanho)) return null;
    const junta = atual ? `${atual} ${palavra}` : palavra;
    if (cabe(junta, t, tamanho)) atual = junta;
    else {
      linhas.push(atual);
      atual = palavra;
    }
  }
  return [...linhas, atual];
}

/** No menor tamanho: as linhas que cabem, e na última o que cabe com reticências. */
function cortar(palavras: readonly string[], t: TextoDaArte): string[] {
  const maximo = Math.max(1, Math.min(t.linhas, Math.floor((t.lugar.altura * 100) / (t.minimo * entrelinhaDoTexto(t)))));
  const linhas: string[] = [];
  let i = 0;
  while (linhas.length < maximo - 1 && i < palavras.length && cabe(palavras[i], t, t.minimo)) {
    let linha = palavras[i++];
    while (i < palavras.length && cabe(`${linha} ${palavras[i]}`, t, t.minimo)) linha += ` ${palavras[i++]}`;
    linhas.push(linha);
  }
  let resto = palavras.slice(i).join(' ');
  while (resto && !cabe(resto + RETICENCIAS, t, t.minimo)) resto = resto.slice(0, -1).trimEnd();
  return [...linhas, resto + RETICENCIAS];
}

/** Onde cada linha sai: a mesma conta de `TextoDaArte.ajustar` no servidor. */
export function ajustarTexto(t: TextoDaArte): TextoAjustado {
  const palavras = limparTexto(t.texto).split(' ');
  let tamanho = t.maximo;
  let linhas: string[] | null = null;
  for (; tamanho >= t.minimo; tamanho -= PASSO) {
    linhas = quebrar(palavras, t, tamanho);
    if (linhas && linhas.length <= t.linhas && linhas.length * tamanho * entrelinhaDoTexto(t) <= t.lugar.altura * 100) break;
    linhas = null;
  }
  const cortado = linhas === null;
  const prontas = linhas ?? cortar(palavras, t);
  if (cortado) tamanho = t.minimo;
  const alturaDaLinha = (tamanho * entrelinhaDoTexto(t)) / 100;
  const topo = t.lugar.y + (t.lugar.altura - prontas.length * alturaDaLinha) / 2;
  const ateABase = alturaDaLinha / 2 + (fontes[t.fonte].capitular * tamanho) / 2000;
  return { tamanho, linhas: prontas.map((texto, i) => ({ texto, base: topo + i * alturaDaLinha + ateABase })), cortado };
}

/** Os lugares das fotos, na ordem dos índices. */
export function lugaresDasFotos(arte: Arte): Retangulo[] {
  return arte.elementos.flatMap((e) => (e.tipo === 'foto' ? [e] : [])).sort((a, b) => a.indice - b.indice).map((e) => e.lugar);
}
