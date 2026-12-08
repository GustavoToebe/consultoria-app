import { espaco } from '../tema/tokens';

/**
 * Arranjo de Configurações › Aviso para quem sumiu (08/12, regra "sem faixa vazia" por dentro), pela largura útil MEDIDA da
 * área do item (`useAreaDaTela().largura`, ao lado do menu e da lista de Configurações; nunca a janela nem a faixa). São três
 * cartões curtos: "Quando avisar", "Texto do aviso" e a prévia "Como o aluno vê". Até 07/12 a prévia ficava numa coluna
 * própria, fixa ao rolar, com 1/2,2 da área: uma notificação de ~130 px de altura numa coluna de até 1400 px, com o resto da
 * coluna vazio. Agora os cartões da mesma linha têm a mesma altura e a prévia para na largura de uma notificação de celular:
 * - `pilha` (abaixo de 952): um cartão embaixo do outro, a prévia por último (o desenho do celular, como sempre foi);
 * - `previaAoLado` (952 a 1527): "Quando avisar" na largura toda e, embaixo, o texto com a prévia ao lado (um terço da área,
 *   de 360 a 440): quem escreve o texto vê a notificação na mesma linha;
 * - `linha` (1528 ou mais): os três numa linha só, os dois do formulário dividindo o que a prévia (440) deixa.
 */
export const VAO_DO_AVISO = espaco(3);
/** A prévia é uma notificação de celular: de 360 a 440 px; o resto da largura vai para os cartões do formulário. */
export const PREVIA_DO_AVISO = { minimo: 360, maximo: 440 } as const;
/** Menor largura útil com a prévia ao lado do texto: o texto com 568, o vão e a prévia mínima (a mesma medida de 07/12). */
export const AREA_DO_AVISO_COM_PREVIA_AO_LADO = 952;
/** Cada cartão do formulário na linha única não fica abaixo disto (a linha "Dias sem registro" com o seletor ao lado, sem apertar). */
export const CARTAO_MINIMO_DO_AVISO_NA_LINHA = 520;
export const AREA_DO_AVISO_EM_LINHA = 2 * CARTAO_MINIMO_DO_AVISO_NA_LINHA + PREVIA_DO_AVISO.maximo + 2 * VAO_DO_AVISO;

export type ArranjoDoAviso =
  | { tipo: 'pilha' }
  | { tipo: 'previaAoLado'; previa: number }
  | { tipo: 'linha'; previa: number };

/** Sem medida (0) é `pilha`, que nunca estoura. */
export function arranjoDoAviso(largura: number): ArranjoDoAviso {
  const util = Math.floor(largura);
  if (!(util >= AREA_DO_AVISO_COM_PREVIA_AO_LADO)) return { tipo: 'pilha' };
  if (util >= AREA_DO_AVISO_EM_LINHA) return { tipo: 'linha', previa: PREVIA_DO_AVISO.maximo };
  const previa = Math.min(PREVIA_DO_AVISO.maximo, Math.max(PREVIA_DO_AVISO.minimo, Math.round((util - VAO_DO_AVISO) / 3)));
  return { tipo: 'previaAoLado', previa };
}
