import type { Alimento, CatalogoAlimento, ConteudoDieta, PaginaCatalogo, UnidadeAlimento } from '../api/tipos';
import { temTracoNaLinha } from './catalogo';
import { inteiroComMilhar, SEM_DADO } from './formatos';

/**
 * A TACO como base de leitura direta (17/12, `docs/planos/taco-biblioteca-base.md`): a dieta usa um item do catálogo sem
 * copiá-lo para a biblioteca (o item da dieta guarda `alimentoId` = id do catálogo). Quem já importou mantém a cópia
 * ("Baseado na TACO", origem `CATALOGO`); "Duplicar para editar" é a importação. Kcal e carboidrato como na tabela oficial:
 * nada aqui recalcula valor, e nulo continua nulo ("—").
 */

export const CITACAO_DA_TACO = 'TACO 4ª ed., NEPA/UNICAMP, 2011';
export const SELO_DA_TACO = 'TACO';
export const SELO_BASEADO_NA_TACO = 'Baseado na TACO';
export const NOTA_DO_CARBOIDRATO_DA_TACO = 'Alimentos da TACO: carboidrato e calorias como na tabela oficial (o carboidrato inclui a fibra).';
/** Origem do alimento montado a partir da TACO (não existe na biblioteca: é só de leitura). */
export const ORIGEM_DA_TACO = 'TACO';
/** A seção da TACO só busca a partir de 2 letras e mostra até 30. */
export const BUSCA_MINIMA_DA_TACO = 2;
export const LIMITE_DA_TACO = 30;

/** O texto da fonte é o da TACO ("TACO 4ª ed. (2011), …"); o catálogo também tem o Batel Grill, que não é. */
export const fonteDaTaco = (fonte: string | null | undefined): boolean => (fonte ?? '').trim().toUpperCase().startsWith('TACO');

/** O alimento que a dieta usa: id, valores, fatores, grupo e medidas do item do catálogo; nulo continua nulo. */
export function alimentoDaTaco(c: CatalogoAlimento): Alimento {
  return {
    id: c.id,
    nome: c.nome,
    baseQuantidade: c.baseQuantidade,
    baseUnidade: c.baseUnidade as UnidadeAlimento,
    kcal: c.kcal,
    proteina: c.proteina,
    carboidrato: c.carboidrato,
    gordura: c.gordura,
    fibra: c.fibra ?? null,
    tracos: c.tracos,
    gramasPorUnidade: null,
    fonte: CITACAO_DA_TACO,
    origem: ORIGEM_DA_TACO,
    fatorCorrecao: c.fatorCorrecao,
    fatorCoccao: c.fatorCoccao,
    grupo: c.grupo,
    medidasCaseiras: c.medidasCaseiras ?? [],
  };
}

/** Alimento lido direto da TACO (montado por `alimentoDaTaco`). */
export const ehDaTaco = (a: Pick<Alimento, 'origem'>): boolean => a.origem === ORIGEM_DA_TACO;
/** Cópia da TACO na biblioteca da consultoria (importada do catálogo). */
export const baseadoNaTaco = (a: Pick<Alimento, 'origem' | 'fonte'>): boolean => a.origem === 'CATALOGO' && fonteDaTaco(a.fonte);

/**
 * Um valor com a marca da fonte: "Tr" quando o nutriente está em `tracos` (o valor vem 0), "—" quando é nulo, senão o
 * número formatado. Nunca 0 por ausência.
 */
export function valorComMarca(valor: number | null | undefined, traco: boolean, formatar: (v: number) => string): string {
  if (traco) return 'Tr';
  return valor === null || valor === undefined ? SEM_DADO : formatar(valor);
}

/** Sódio em mg, sem casas ("1.234 mg"); "Tr" e "—" pela marca. */
export const sodioNaTela = (c: Pick<CatalogoAlimento, 'sodio' | 'tracos'>): string =>
  valorComMarca(c.sodio, c.tracos.includes('sodio'), (v) => `${inteiroComMilhar(Math.round(v))} mg`);

/** O que a seção da TACO mostra de uma busca: só os itens da TACO, até `LIMITE_DA_TACO`, e quantos casaram. */
export function tacoDaBusca(pagina: PaginaCatalogo<CatalogoAlimento>): { itens: CatalogoAlimento[]; total: number } {
  const taco = pagina.itens.filter((c) => fonteDaTaco(c.fonte));
  // shortcut: o que passou da página de 200 conta como TACO (a API não filtra por fonte); trocar por um filtro de fonte na API se o Batel incomodar.
  const total = taco.length + Math.max(0, pagina.total - pagina.itens.length);
  return { itens: taco.slice(0, LIMITE_DA_TACO), total };
}

/** Chave do cache da sessão de um item da TACO já lido (escolhido na folha ou pedido pelo editor). */
export const chaveDoItemDaTaco = (id: string) => `taco:item:${id}`;

/**
 * Os ids de alimento que a dieta usa (raiz e variações, todas as opções, e os substitutos), sem repetir e em ordem: o
 * editor busca na TACO os que não estão na biblioteca. Item manual não tem alimento.
 */
export function idsDosAlimentosDaDieta(c: Pick<ConteudoDieta, 'refeicoes' | 'variacoes'>): string[] {
  const ids = new Set<string>();
  for (const refeicoes of [c.refeicoes, ...c.variacoes.map((v) => v.refeicoes)]) {
    for (const i of refeicoes.flatMap((r) => r.opcoes.flatMap((o) => o.itens))) {
      if (!i.manual && i.alimentoId) ids.add(i.alimentoId);
      for (const s of i.substitutos ?? []) if (s.alimentoId) ids.add(s.alimentoId);
    }
  }
  return [...ids].sort();
}

/** A rota `por-ids` aceita até 100 de uma vez. */
export const LOTE_DOS_IDS_DA_TACO = 100;
export function emLotes<T>(itens: readonly T[], tamanho = LOTE_DOS_IDS_DA_TACO): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}

/** Na linha com sódio (só a TACO o mostra), o "Tr" do sódio também acende a legenda. */
export const temTracoNaLinhaComSodio = (a: { tracos: readonly string[] }): boolean => temTracoNaLinha(a) || a.tracos.includes('sodio');
