import type { DocumentoDoPdf } from './secoesDoPdf';

/**
 * Quantas prévias o editor dos PDFs mostra e quais (`/treinador/documentos/personalizar`, 28/11), pela largura medida da
 * ÁREA DE PRÉVIA (não da janela nem da área de conteúdo): três lado a lado de 2400 px em diante, duas de 1500 a 2400 e uma
 * abaixo. Desde 22/12 são seis documentos, então cada coluna tem sempre a escolha do que mostra. Sem React nem plataforma.
 */

/** O documento de cada coluna, da esquerda para a direita; as que não cabem agora guardam o seu para quando couberem. */
export type EscolhidosNaPrevia = readonly [DocumentoDoPdf, DocumentoDoPdf, DocumentoDoPdf];

/** Enquanto ninguém escolheu. */
export const ESCOLHIDOS_PADRAO: EscolhidosNaPrevia = ['treino', 'dieta', 'mobilidade'];
/** A partir desta largura da área de prévia, duas prévias. */
export const AREA_DAS_DUAS_PREVIAS = 1500;
/** A partir desta, três. */
export const AREA_DAS_TRES_PREVIAS = 2400;

export function previasDaLargura(area: number, escolhidos: EscolhidosNaPrevia = ESCOLHIDOS_PADRAO): DocumentoDoPdf[] {
  return escolhidos.slice(0, area >= AREA_DAS_TRES_PREVIAS ? 3 : area >= AREA_DAS_DUAS_PREVIAS ? 2 : 1);
}

/**
 * Escolher `documento` na coluna `lado`: o mesmo documento nunca fica em duas. Escolher o que outra coluna mostra TROCA as
 * duas (a outra passa a mostrar o que esta tinha), em vez de apagar a opção: nada fica desabilitado com motivo para ler.
 */
export function escolherNaPrevia(escolhidos: EscolhidosNaPrevia, lado: number, documento: DocumentoDoPdf): EscolhidosNaPrevia {
  const daColuna = escolhidos[lado];
  const trocar = (d: DocumentoDoPdf) => (d === daColuna ? documento : d === documento ? daColuna : d);
  return [trocar(escolhidos[0]), trocar(escolhidos[1]), trocar(escolhidos[2])];
}

/** Abrir as seções de um documento traz a prévia dele: se já está à vista (`colunas`), nada muda; senão, entra na primeira. */
export function mostrarNaPrevia(escolhidos: EscolhidosNaPrevia, colunas: number, documento: DocumentoDoPdf): EscolhidosNaPrevia {
  return escolhidos.slice(0, colunas).includes(documento) ? escolhidos : escolherNaPrevia(escolhidos, 0, documento);
}
