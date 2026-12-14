import type { Alimento, ItemDieta, MedidaCaseira } from '../api/tipos';
import { numeroParaTela, SEM_DADO } from './formatos';

/**
 * Medida caseira do item da dieta (D4, lote 3A): "4 colheres de sopa (100 g)". `quantidade` é sempre o peso real em g ou
 * ml; a medida é só o jeito de mostrar. O app nunca inventa o peso de uma medida: ele vem da Biblioteca (curadoria da TACO
 * ou o treinador) ou o treinador o digita na linha.
 */

/** Mesmo teto do servidor (`ConteudoDieta.MEDIDA_CASEIRA_MAXIMO`). */
export const MEDIDA_CASEIRA_MAXIMO = 40;

/** Plural pela primeira palavra: "colher de sopa" → "colheres de sopa", "fatia" → "fatias", "porção" → "porções". */
export function pluralDaMedida(nome: string): string {
  const [primeira, ...resto] = nome.trim().split(' ');
  if (!primeira) return nome.trim();
  const plural = /ão$/.test(primeira) ? primeira.replace(/ão$/, 'ões')
    : /[rzs]$/.test(primeira) ? `${primeira}es`
      : /l$/.test(primeira) ? primeira.replace(/l$/, 'is')
        : `${primeira}s`;
  return [plural, ...resto].join(' ');
}

/** "4 colheres de sopa", "1 fatia", "0,5 xícara" (até 1 fica no singular). */
export function textoDaMedida(nome: string, qtd: number): string {
  return `${numeroParaTela(qtd)} ${qtd > 1 ? pluralDaMedida(nome) : nome.trim()}`;
}

/** Item com medida válida (nome e quantidade maior que zero). */
export const temMedida = (item: Pick<ItemDieta, 'medidaCaseira' | 'medidaCaseiraQtd'>): boolean =>
  !!item.medidaCaseira?.trim() && !!item.medidaCaseiraQtd && item.medidaCaseiraQtd > 0;

type ComQuantidade = Pick<ItemDieta, 'quantidade' | 'unidade' | 'medidaCaseira' | 'medidaCaseiraQtd'>;

/**
 * A quantidade em duas partes, para a etiqueta do aluno (número grande e o resto): "4" e "colheres de sopa (100 g)"; sem
 * medida, "100" e "g"; sem quantidade, "—" e nada.
 */
export function partesDaQuantidade(item: ComQuantidade): { numero: string; resto: string } {
  if (item.quantidade === null || item.quantidade === undefined) return { numero: SEM_DADO, resto: '' };
  const peso = `${numeroParaTela(item.quantidade)} ${item.unidade}`.trim();
  if (!temMedida(item)) return { numero: numeroParaTela(item.quantidade), resto: (item.unidade ?? '').trim() };
  const qtd = item.medidaCaseiraQtd!;
  return { numero: numeroParaTela(qtd), resto: `${qtd > 1 ? pluralDaMedida(item.medidaCaseira!) : item.medidaCaseira!.trim()} (${peso})` };
}

/** "100 g"; com medida, "4 colheres de sopa (100 g)"; sem quantidade, "—" (nunca zero inventado). */
export function textoDaQuantidade(item: ComQuantidade): string {
  const { numero, resto } = partesDaQuantidade(item);
  return resto ? `${numero} ${resto}` : numero;
}

/** Peso de uma medida do item (a quantidade ÷ quantas medidas), para editar só o número de medidas; `null` sem medida. */
export function pesoDaMedidaDoItem(item: ItemDieta): number | null {
  return temMedida(item) && item.quantidade ? item.quantidade / item.medidaCaseiraQtd! : null;
}

/**
 * Item com `qtd` medidas de `medida`: a quantidade vira o peso real (qtd × peso da medida, em 1 casa) na unidade da base do
 * alimento (g ou ml; sem alimento, a do item). Quem chama recalcula os valores pela quantidade nova.
 */
export function comMedidaCaseira(item: ItemDieta, medida: MedidaCaseira, qtd: number, alimento?: Alimento): ItemDieta {
  const unidade = alimento?.baseUnidade === 'ml' ? 'ml' : alimento?.baseUnidade === 'g' ? 'g' : item.unidade === 'ml' ? 'ml' : 'g';
  return { ...item, medidaCaseira: medida.nome.trim(), medidaCaseiraQtd: qtd, quantidade: Math.round(qtd * medida.quantidade * 10) / 10, unidade };
}

export const semMedidaCaseira = (item: ItemDieta): ItemDieta => ({ ...item, medidaCaseira: null, medidaCaseiraQtd: null });

/** Medidas que o editor oferece: as do alimento da biblioteca (só em g ou ml: a medida representa um peso). */
export function medidasDoAlimento(alimento: Alimento | undefined): MedidaCaseira[] {
  if (!alimento || (alimento.baseUnidade !== 'g' && alimento.baseUnidade !== 'ml')) return [];
  return alimento.medidasCaseiras ?? [];
}
