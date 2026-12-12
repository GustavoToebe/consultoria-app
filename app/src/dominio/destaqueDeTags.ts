import { PADRAO_TAG, type TagLayout } from './tagsDeLayout';

/**
 * Trechos do texto de um layout para o destaque das `#TAGS#` no editor (Editar layout, 11/12): o texto corrido, a tag que o
 * tipo de layout oferece (`tag`) e a que ele não oferece (`desconhecida`, sublinhada em âmbar; é a mesma que a validação
 * recusa ao salvar, pelo mesmo `PADRAO_TAG`). Tag colada a texto ("Olá#PESSOA.NOME#!") conta, como no envio.
 * `inicio` é a posição no texto (para o destaque da tag recém-inserida).
 */
export type TipoDoTrecho = 'texto' | 'tag' | 'desconhecida';
export interface TrechoDoTexto { texto: string; tipo: TipoDoTrecho; inicio: number }

export function trechosComTags(texto: string, permitidas: readonly TagLayout[]): TrechoDoTexto[] {
  if (!texto) return [];
  const conhecidas = new Set(permitidas.map((t) => t.codigo));
  const trechos: TrechoDoTexto[] = [];
  let ultimo = 0;
  for (const m of texto.matchAll(new RegExp(PADRAO_TAG.source, 'g'))) {
    const inicio = m.index;
    if (inicio > ultimo) trechos.push({ texto: texto.slice(ultimo, inicio), tipo: 'texto', inicio: ultimo });
    trechos.push({ texto: m[0], tipo: conhecidas.has(m[0]) ? 'tag' : 'desconhecida', inicio });
    ultimo = inicio + m[0].length;
  }
  if (ultimo < texto.length) trechos.push({ texto: texto.slice(ultimo), tipo: 'texto', inicio: ultimo });
  return trechos;
}
