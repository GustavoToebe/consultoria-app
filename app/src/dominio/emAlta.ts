import type { ItemEmAlta, RedeEmAlta } from '../api/posts';
import { dataCurta, dataParaTela, somarDias } from './formatos';
import { LIMITES_DO_POST } from './post';

/** "Em alta" e "Trazer um link ou print" dos Posts. Sem tela aqui. */

export const NOME_DA_REDE: Record<RedeEmAlta, string> = { YOUTUBE: 'YouTube', INSTAGRAM: 'Instagram', TIKTOK: 'TikTok' };

export function subtituloDoEmAlta(itens: readonly ItemEmAlta[]): string {
  const equipe = itens.some((i) => i.origem === 'EQUIPE');
  const youtube = itens.some((i) => i.origem === 'YOUTUBE');
  const de = equipe ? (youtube ? 'Escolhidos pela equipe do Overtraining e vídeos curtos do YouTube' : 'Escolhido pela equipe do Overtraining') : 'Vídeos curtos do YouTube';
  return `${de}, com o link do original.`;
}

/** Só com vídeo do YouTube na lista; a data é a da busca que está ali, que pode não ser a de hoje. */
export function rodapeDoEmAlta(data: string, hoje: string): string {
  const quando = data === hoje ? 'hoje' : data === somarDias(hoje, -1) ? 'ontem' : `em ${dataParaTela(data)}`;
  return `Vídeos curtos mais vistos da semana no YouTube. Atualizado ${quando}.`;
}

/** A terceira linha do cartão. */
export const linhaDoItem = (item: ItemEmAlta): string =>
  item.origem === 'EQUIPE' ? `Escolhido pela equipe em ${dataCurta(item.data)}` : `${item.canal} · ${dataCurta(item.data)}`;

/** Sob o título da folha. A data do vídeo é a da publicação no YouTube. */
export const subtituloDoItem = (item: ItemEmAlta): string =>
  item.origem === 'EQUIPE' ? `${NOME_DA_REDE[item.rede]} · escolhido em ${dataCurta(item.data)}`
    : `${NOME_DA_REDE[item.rede]} · ${item.canal} · publicado em ${dataCurta(item.data)}`;

const VERSAO_PROPRIA = 'Faça a minha própria versão, sem copiar o original.';

/** O pedido do Over: o texto e, por último, a instrução de não copiar, que o corte nunca tira. */
export function ideiaDeReferencia(partes: readonly (string | null | undefined)[]): string {
  const corpo = partes.map((p) => p?.trim()).filter(Boolean).join('\n').slice(0, LIMITES_DO_POST.ideia - VERSAO_PROPRIA.length - 1).trim();
  return corpo ? `${corpo}\n${VERSAO_PROPRIA}` : VERSAO_PROPRIA;
}

export const enderecoComOver = (ideia: string) => `/treinador/posts/novo?over=1&ideia=${encodeURIComponent(ideia)}` as const;

/** Do vídeo do YouTube vai só o texto do Overtraining: o título é do canal e não se copia. */
export function enderecoDoItem(item: ItemEmAlta, comOver: boolean) {
  const daEquipe = item.origem === 'EQUIPE';
  if (comOver) return enderecoComOver(ideiaDeReferencia([daEquipe ? item.titulo : null, item.porQue, item.comoAdaptar]));
  return daEquipe ? `/treinador/posts/novo?ideia=${encodeURIComponent(item.titulo)}` as const : '/treinador/posts/novo' as const;
}

export interface EntradaDaReferencia { link: string; nota: string; temPrint: boolean }

/**
 * O que "Criar a minha versão" faz: `PRINT` e `LINK` vão à IA e gastam créditos; `DIRETO` leva só o texto da pessoa ao Over, sem
 * gastar. O print vale mais que o link; `null` = nada para trabalhar.
 */
export function caminhoDaReferencia({ link, nota, temPrint }: EntradaDaReferencia): 'PRINT' | 'LINK' | 'DIRETO' | null {
  if (temPrint) return 'PRINT';
  if (link.trim()) return 'LINK';
  return nota.trim() ? 'DIRETO' : null;
}

/** Recusas do link que não cobram nada: com um texto da pessoa, o Over segue só com ele. */
export const LINK_SEM_LEITURA: readonly string[] = ['REFERENCIA_PEDE_PRINT', 'REFERENCIA_NAO_LIDA'];
