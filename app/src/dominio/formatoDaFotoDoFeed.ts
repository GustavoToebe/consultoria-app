/** Proporção (largura ÷ altura) das fotos de uma publicação da Comunidade na lista: a do feed do Instagram, 4:5. */
export const PROPORCAO_DA_FOTO_DO_POST = 4 / 5;
/** O bloco de fotos nunca passa desta fração da altura da janela (no celular, a foto não toma a tela toda). */
export const TETO_DAS_FOTOS = 0.7;

export interface GradeDaPublicacao { colunas: number; largura: number; altura: number }

/**
 * Grade das fotos de um post (0 a 4): uma foto ocupa a largura do cartão; duas e três ficam numa linha; quatro em 2×2. Toda
 * célula é 4:5 e o bloco inteiro (com os vãos) cabe em `TETO_DAS_FOTOS` da janela: passando, as células encolhem (e a grade
 * fica mais estreita que o cartão, alinhada à esquerda). Sem largura medida ou sem foto, nulo.
 */
export function gradeDaPublicacao(quantas: number, largura: number, alturaDaJanela: number, vao: number): GradeDaPublicacao | null {
  if (quantas <= 0 || largura <= 0) return null;
  const colunas = quantas <= 3 ? quantas : 2;
  const linhas = Math.ceil(quantas / colunas);
  const pelaLargura = (largura - vao * (colunas - 1)) / colunas;
  const alturaMaxima = alturaDaJanela > 0 ? (alturaDaJanela * TETO_DAS_FOTOS - vao * (linhas - 1)) / linhas : Number.POSITIVE_INFINITY;
  const larguraDaCelula = Math.max(1, Math.floor(Math.min(pelaLargura, alturaMaxima * PROPORCAO_DA_FOTO_DO_POST)));
  return { colunas, largura: larguraDaCelula, altura: Math.round(larguraDaCelula / PROPORCAO_DA_FOTO_DO_POST) };
}

/** Nome do botão de cada foto: "Ver foto da publicação de Ana" (uma) ou "Ver foto 2 de 3 da publicação de Ana". */
export const rotuloDaFotoDoPost = (indice: number, total: number, autor: string): string =>
  total > 1 ? `Ver foto ${indice + 1} de ${total} da publicação de ${autor}` : `Ver foto da publicação de ${autor}`;
