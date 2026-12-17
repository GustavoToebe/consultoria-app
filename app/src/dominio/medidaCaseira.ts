import type { Alimento, ItemDieta, MedidaCaseira } from '../api/tipos';
import { numeroParaTela, SEM_DADO } from './formatos';
import { grupoDoTexto, gruposDoCampo } from './gruposDaLista';

/**
 * Medida caseira do item da dieta (D4, lote 3A): "4 colheres de sopa (100 g)". `quantidade` é sempre o peso real em g ou
 * ml; a medida é só o jeito de mostrar. O app nunca inventa o peso de uma medida: ele vem da Biblioteca (curadoria da TACO
 * ou o treinador) ou o treinador o digita na linha.
 */

/** Mesmo teto do servidor (`ConteudoDieta.MEDIDA_CASEIRA_MAXIMO`). */
export const MEDIDA_CASEIRA_MAXIMO = 160;

/** Plurais de "-ão" que não fazem "-ões". */
const PLURAL_IRREGULAR: Record<string, string> = { pão: 'pães', mão: 'mãos', cão: 'cães', alemão: 'alemães' };
/** O que liga o núcleo ao complemento ("colher de sopa"): dali em diante nada flexiona. */
const PREPOSICOES = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'sem', 'para', 'em', 'no', 'na', 'a', 'à', 'ao']);
const TEM_ACENTO = /[áéíóúâêô]/;

/** Plural de uma palavra pelas regras comuns do português (o suficiente para nomes de medida). */
function pluralDaPalavra(p: string): string {
  const minuscula = p.toLowerCase();
  if (PLURAL_IRREGULAR[minuscula]) return PLURAL_IRREGULAR[minuscula];
  if (/ão$/.test(p)) return p.replace(/ão$/, 'ões');
  if (/ês$/.test(p)) return p.replace(/ês$/, 'eses');
  if (/[sx]$/.test(p)) return p; // lápis, tórax: já valem no plural
  if (/[rz]$/.test(p)) return `${p}es`;
  if (/m$/.test(p)) return p.replace(/m$/, 'ns');
  // Oxítona em -el/-ol ganha acento (pastel → pastéis, lençol → lençóis); a que já tem acento não (móvel → móveis).
  if (/el$/.test(p)) return p.replace(/el$/, TEM_ACENTO.test(p) ? 'eis' : 'éis');
  if (/ol$/.test(p)) return p.replace(/ol$/, TEM_ACENTO.test(p) ? 'ois' : 'óis');
  if (/il$/.test(p)) return TEM_ACENTO.test(p) ? p.replace(/il$/, 'eis') : p.replace(/il$/, 'is');
  if (/[aou]l$/.test(p)) return p.replace(/l$/, 'is');
  return `${p}s`;
}

/**
 * Plural da medida: flexionam o núcleo e o que concorda com ele até a preposição ("colher de sopa" → "colheres de sopa",
 * "copo americano" → "copos americanos", "pão francês" → "pães franceses", "pastel" → "pastéis").
 * shortcut: adjetivo depois do complemento ("colher de chá cheia") não flexiona; trocar se a curadoria trouxer nomes assim.
 */
export function pluralDaMedida(nome: string): string {
  const palavras = nome.trim().split(/\s+/);
  if (!palavras[0]) return nome.trim();
  // Um número ou um parêntese ("(chá)") também encerra o que flexiona.
  const ate = palavras.findIndex((p, i) => !/^[A-Za-zÀ-ÿ]/.test(p) || (i > 0 && PREPOSICOES.has(p.toLowerCase())));
  const fim = ate === -1 ? palavras.length : ate;
  return palavras.map((p, i) => (i < fim ? pluralDaPalavra(p) : p)).join(' ');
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

/** Unidade do peso da medida: a da base do alimento (g ou ml); sem alimento (ou base em un), a do item, ml ou g. */
export const unidadeDaMedida = (item: Pick<ItemDieta, 'unidade'>, alimento?: Alimento): 'g' | 'ml' =>
  alimento?.baseUnidade === 'ml' ? 'ml' : alimento?.baseUnidade === 'g' ? 'g' : item.unidade === 'ml' ? 'ml' : 'g';

/**
 * Item com `qtd` medidas de `medida`: a quantidade vira o peso real (qtd × peso da medida, em 1 casa) na unidade da medida
 * (`unidadeDaMedida`). Quem chama recalcula os valores pela quantidade nova.
 */
export function comMedidaCaseira(item: ItemDieta, medida: MedidaCaseira, qtd: number, alimento?: Alimento): ItemDieta {
  const unidade = unidadeDaMedida(item, alimento);
  const precisao = medida.descricao ? 100 : 10;
  return { ...item, medidaCaseira: nomeDaMedidaNoItem(medida), medidaCaseiraQtd: qtd, quantidade: Math.round(qtd * medida.quantidade * precisao) / precisao, unidade };
}

/** Descrição da porção composta acompanha o snapshot; os itens existentes mantêm o nome gravado. */
export const nomeDaMedidaNoItem = (medida: MedidaCaseira): string =>
  medida.nome === 'porção' && medida.descricao ? `porção (${medida.descricao})` : medida.nome.trim();

export const semMedidaCaseira = (item: ItemDieta): ItemDieta => ({ ...item, medidaCaseira: null, medidaCaseiraQtd: null });

/** Medidas que o editor oferece: as do alimento da biblioteca (só em g ou ml: a medida representa um peso). */
export function medidasDoAlimento(alimento: Alimento | undefined): MedidaCaseira[] {
  if (!alimento || (alimento.baseUnidade !== 'g' && alimento.baseUnidade !== 'ml')) return [];
  return alimento.medidasCaseiras ?? [];
}

/** Nomes sugeridos no campo do nome da medida (só o nome: o peso é sempre do treinador). */
export const MEDIDAS_CASEIRAS_PADRAO: readonly string[] = [
  'colher de sopa', 'colher de chá', 'colher de sobremesa', 'xícara', 'copo', 'concha', 'escumadeira', 'fatia', 'unidade',
  'pedaço', 'porção', 'pegador', 'punhado', 'pote', 'scoop',
];

/**
 * Sugestões do nome da medida: os nomes já gravados em qualquer alimento da biblioteca (na forma gravada) e os padrão, sem
 * repetir (sem acento, caixa e espaços sobrando), em ordem alfabética; o texto atual, se novo, no topo. A mesma regra do
 * campo Grupo (`gruposDoCampo`): o nome novo fica no banco com o alimento e volta aqui pelos dados.
 */
export function sugestoesDeMedida(alimentos: readonly Pick<Alimento, 'medidasCaseiras'>[], atual: string): string[] {
  return gruposDoCampo(alimentos.flatMap((a) => (a.medidasCaseiras ?? []).map((m) => m.nome)), MEDIDAS_CASEIRAS_PADRAO, atual);
}

/** O texto digitado na busca: a sugestão com o mesmo nome (sem acento e sem caixa) ou o texto como medida nova. */
export const medidaDoTexto = grupoDoTexto;
