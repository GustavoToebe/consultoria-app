import type { Alimento, ItemDieta, MedidaCaseira } from '../api/tipos';
import { mascaraDeNumero, numeroDaTela, numeroParaTela, SEM_DADO } from './formatos';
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

/** Adjetivos que, depois do complemento, ainda concordam com o núcleo ("colher de servir cheia" → "colheres de servir cheias"). */
const ADJETIVOS_DO_NUCLEO = new Set([
  'cheia', 'cheio', 'rasa', 'raso', 'nivelada', 'nivelado', 'grande', 'média', 'médio', 'pequena', 'pequeno', 'generosa', 'generoso',
]);

/**
 * Plural da medida: flexionam o núcleo e o que concorda com ele até a preposição ("colher de sopa" → "colheres de sopa",
 * "copo americano" → "copos americanos", "pão francês" → "pães franceses", "pastel" → "pastéis") e, depois do complemento, só
 * os adjetivos de tamanho e de quão cheia ("colher de servir cheia" → "colheres de servir cheias").
 * shortcut: outro adjetivo depois do complemento não flexiona; acrescentar a `ADJETIVOS_DO_NUCLEO` se a curadoria trouxer.
 */
export function pluralDaMedida(nome: string): string {
  const palavras = nome.trim().split(/\s+/);
  if (!palavras[0]) return nome.trim();
  // Um número ou um parêntese ("(chá)") também encerra o que flexiona.
  const ate = palavras.findIndex((p, i) => !/^[A-Za-zÀ-ÿ]/.test(p) || (i > 0 && PREPOSICOES.has(p.toLowerCase())));
  const fim = ate === -1 ? palavras.length : ate;
  return palavras.map((p, i) => (i < fim || ADJETIVOS_DO_NUCLEO.has(p.toLowerCase()) ? pluralDaPalavra(p) : p)).join(' ');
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
  'colher de sopa', 'colher de chá', 'colher de sobremesa', 'colher de servir cheia', 'xícara', 'copo', 'concha', 'escumadeira', 'fatia', 'unidade',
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

// ——— Janela "Medida caseira" do editor da dieta (19/12) ———

/** Mesmo teto do servidor (`BibliotecaService`: até 12 medidas por alimento). */
export const MEDIDAS_POR_ALIMENTO_MAXIMO = 12;
/** Passo do "−"/"+" de "Quantas medidas": meia medida, e nunca abaixo dela. */
export const PASSO_DAS_MEDIDAS = 0.5;

/** O que se digita nos números da medida: só algarismos e uma vírgula, até 2 casas (letra nem entra no campo). */
export const mascaraDaMedida = (texto: string): string => mascaraDeNumero(texto, 2);

/** Texto do campo → número: "1," (a meio caminho de "1,5") já vale 1; vazio ou só "," = `null`. */
export function numeroDaMedida(texto: string): number | null {
  return numeroDaTela(mascaraDaMedida(texto).replace(/,$/, '')) ?? null;
}

/** "−"/"+" de meia em meia medida, encaixando no múltiplo de ½ (1,3 + → 1,5); mínimo ½. Vazio parte de 1. */
export function passoDaQuantidade(atual: number | null, sentido: 1 | -1): number {
  if (atual === null || atual <= 0) return 1;
  const meias = atual / PASSO_DAS_MEDIDAS;
  const proximo = (sentido === 1 ? Math.floor(meias + 1e-9) + 1 : Math.ceil(meias - 1e-9) - 1) * PASSO_DAS_MEDIDAS;
  return Math.max(PASSO_DAS_MEDIDAS, proximo);
}

const chaveDaMedida = (nome: string) => nome.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const mesmoNome = (m: MedidaCaseira, nome: string) =>
  chaveDaMedida(m.nome) === chaveDaMedida(nome) || chaveDaMedida(nomeDaMedidaNoItem(m)) === chaveDaMedida(nome);

/** A medida do alimento com este nome (sem acento, caixa e espaços sobrando) e este peso; `null` se não há. */
export function medidaCadastrada(medidas: readonly MedidaCaseira[], nome: string, peso: number | null): MedidaCaseira | null {
  return medidas.find((m) => mesmoNome(m, nome) && m.quantidade === peso) ?? null;
}

/** O alimento já tem uma medida com este nome (o servidor não aceita dois nomes iguais, mesmo com outro peso). */
export const temMedidaComONome = (medidas: readonly MedidaCaseira[], nome: string): boolean => medidas.some((m) => mesmoNome(m, nome));

/** As medidas do alimento com a nova no fim (nome sem espaços sobrando, peso em 2 casas), para gravar no alimento. */
export function medidasComANova(medidas: readonly MedidaCaseira[], nome: string, peso: number): MedidaCaseira[] {
  return [...medidas, { nome: nome.replace(/\s+/g, ' ').trim(), quantidade: Math.round(peso * 100) / 100 }];
}

/** O que falta para "Usar medida" (dito embaixo do botão desabilitado); `null` quando nada falta. */
export function faltaDaMedida(nome: string, peso: number | null, quantas: number | null): string | null {
  const semNome = !nome.trim();
  const semPeso = peso === null || peso <= 0;
  if (semNome && semPeso) return 'Falta: nome e peso da medida';
  if (semNome) return 'Falta: nome da medida';
  if (semPeso) return 'Falta: peso da medida';
  if (quantas === null || quantas <= 0) return 'Falta: quantas medidas';
  return null;
}

/** A conta da prévia: "2 × 45 g = 90 g" (o total é a quantidade que o item grava, já arredondada). */
export const contaDaMedida = (quantas: number, peso: number, total: number, unidade: string): string =>
  `${numeroParaTela(quantas)} × ${numeroParaTela(peso)} ${unidade} = ${numeroParaTela(total)} ${unidade}`;
