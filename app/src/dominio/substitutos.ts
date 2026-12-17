import type { Alimento, ItemDieta, SubstitutoDieta } from '../api/tipos';
import { numeroParaTela, SEM_DADO } from './formatos';

/**
 * Substitutos do alimento (D3, lote 3A): até 6 por item, um nível só. O editor sugere a quantidade equivalente e o treinador
 * pode mudá-la; o aluno vê "pode trocar por". Substituto nunca soma em nada (dia, refeição, lista de compras): só o item
 * principal conta.
 */

/** Mesmo teto do servidor (`ConteudoDieta.SUBSTITUTOS_MAXIMO`). */
export const SUBSTITUTOS_MAXIMO = 6;

const KCAL_POR_GRAMA = { proteina: 4, carboidrato: 4, gordura: 9 } as const;
export type MacroDaKcal = keyof typeof KCAL_POR_GRAMA;
const MACROS: MacroDaKcal[] = ['proteina', 'carboidrato', 'gordura'];

/** Passo do arredondamento: 5 em g e ml, meia unidade em "un". */
const passo = (unidade: string) => (unidade === 'un' ? 0.5 : 5);

/** Arredonda ao passo, nunca abaixo de um passo (a equivalência nunca vira zero). */
function arredondar(valor: number, unidade: string): number {
  const p = passo(unidade);
  return Math.max(p, Math.round(valor / p) * p);
}

/**
 * O macro que mais pesa nas kcal (P e C × 4, G × 9) entre os que os valores têm; empate fica com o primeiro de P, C, G.
 * Nulo sem nenhum macro. A proporção não depende da base: vale para o item da dieta e para os valores por 100 g.
 */
export function macroPredominante(v: Partial<Pick<Alimento, MacroDaKcal>>): MacroDaKcal | null {
  return MACROS
    .filter((m) => (v[m] ?? 0) > 0)
    .sort((a, b) => (v[b]! * KCAL_POR_GRAMA[b]) - (v[a]! * KCAL_POR_GRAMA[a]))[0] ?? null;
}

/** Pelo que a quantidade equivalente foi calculada: o macro predominante do item ou, sem ele no substituto, a kcal. */
export type BaseDaEquivalencia = MacroDaKcal | 'kcal';

/** Quantidade exata pela base escolhida; sem valores positivos nos dois lados, não há equivalência. */
export function quantidadePelaBase(item: ItemDieta, alimento: Alimento, base: BaseDaEquivalencia): number | null {
  const antes = item[base];
  const depois = alimento[base];
  const porcao = alimento.baseQuantidade;
  return antes != null && antes > 0 && depois != null && depois > 0 && porcao != null && porcao > 0
    ? (antes / depois) * porcao : null;
}

/**
 * Quantidade do `alimento` que dá o mesmo que o item: pelo macro dominante do item (o que mais pesa nas kcal, P e C × 4, G
 * × 9) quando o substituto tem esse macro; senão pela kcal. Arredonda a 5 g (ou meia unidade). `null` quando falta dado em
 * qualquer lado: não se inventa equivalência (o treinador digita). Devolve também a `base` da conta.
 */
export function equivalencia(item: ItemDieta, alimento: Alimento): { quantidade: number; base: BaseDaEquivalencia } | null {
  const unidade = alimento.baseUnidade ?? 'g';
  const base = alimento.baseQuantidade;
  if (!base || base <= 0) return null;
  const dominante = macroPredominante(item);
  const alvo = dominante && (alimento[dominante] ?? 0) > 0 ? { doItem: item[dominante]!, porBase: alimento[dominante]!, base: dominante as BaseDaEquivalencia }
    : (item.kcal ?? 0) > 0 && (alimento.kcal ?? 0) > 0 ? { doItem: item.kcal!, porBase: alimento.kcal!, base: 'kcal' as const }
      : null;
  const quantidade = alvo ? quantidadePelaBase(item, alimento, alvo.base) : null;
  return alvo && quantidade != null ? { quantidade: arredondar(quantidade, unidade), base: alvo.base } : null;
}

/** A quantidade de `equivalencia` (a que o substituto novo grava). */
export function calcularQuantidadeEquivalente(item: ItemDieta, alimento: Alimento): number | null {
  return equivalencia(item, alimento)?.quantidade ?? null;
}

/** Substituto novo pelo alimento: a quantidade equivalente; sem dado para calcular, fica `null` ("—", o treinador digita). */
export function novoSubstituto(item: ItemDieta, alimento: Alimento): SubstitutoDieta {
  return {
    alimentoId: alimento.id,
    nome: alimento.nome,
    quantidade: calcularQuantidadeEquivalente(item, alimento),
    unidade: alimento.baseUnidade ?? 'g',
  };
}

/** O alimento pode entrar como substituto do item: ainda cabe e não é o próprio nem um que já está. */
export function podeSubstituir(item: ItemDieta, alimento: Alimento): boolean {
  const lista = item.substitutos ?? [];
  return lista.length < SUBSTITUTOS_MAXIMO && alimento.id !== item.alimentoId && !lista.some((s) => s.alimentoId === alimento.id);
}

/**
 * A quantidade do item mudou: cada substituto acompanha na mesma proporção (o que o treinador ajustou continua ajustado),
 * arredondado ao passo. Sem as duas quantidades, fica como está.
 */
export function escalarSubstitutos(substitutos: SubstitutoDieta[] | undefined, antes: number | null, depois: number | null): SubstitutoDieta[] | undefined {
  if (!substitutos?.length || !antes || !depois || antes === depois) return substitutos;
  return substitutos.map((s) => (s.quantidade ? { ...s, quantidade: arredondar((s.quantidade * depois) / antes, s.unidade) } : s));
}

type QuantidadeESubstitutos = Pick<ItemDieta, 'quantidade' | 'unidade' | 'substitutos'>;
const retrato = (i: ItemDieta): QuantidadeESubstitutos => ({ quantidade: i.quantidade, unidade: i.unidade, substitutos: i.substitutos });

/** A escala da edição em curso: a base (de quando ela começou) e o que a última mudança gravou. */
export interface EscalaEmCurso { base: QuantidadeESubstitutos; gravado: QuantidadeESubstitutos }

const mesmosSubstitutos = (a: SubstitutoDieta[] | undefined, b: SubstitutoDieta[] | undefined): boolean =>
  (a?.length ?? 0) === (b?.length ?? 0)
  && (a ?? []).every((s, i) => s.alimentoId === b![i].alimentoId && s.nome === b![i].nome && s.quantidade === b![i].quantidade && s.unidade === b![i].unidade);

/**
 * A quantidade do item mudou (tecla a tecla ou pela medida caseira): os substitutos de `novo` saem da base de quando a edição
 * começou, nunca do valor da tecla anterior, para o arredondamento não acumular (100 → "2", "20", "200" leva 110 a 220, não
 * a 500). A base continua enquanto `atual` é o que a última mudança gravou; mexer à mão num substituto (ou desfazer, trocar o
 * alimento) começa outra. Trocar a unidade (2 un → 2 unidades de 50 g = 100 g, pela medida) não é proporção: os substitutos
 * ficam e a base recomeça no item novo. Devolve o item e a escala para a próxima mudança.
 */
export function escalarNaEdicao(emCurso: EscalaEmCurso | null, atual: ItemDieta, novo: ItemDieta): [ItemDieta, EscalaEmCurso] {
  const continua = emCurso !== null && emCurso.gravado.quantidade === atual.quantidade && emCurso.gravado.unidade === atual.unidade
    && mesmosSubstitutos(emCurso.gravado.substitutos, atual.substitutos);
  const base = continua ? emCurso.base : retrato(atual);
  if (novo.unidade !== base.unidade) return [novo, { base: retrato(novo), gravado: retrato(novo) }];
  const substitutos = escalarSubstitutos(base.substitutos, base.quantidade, novo.quantidade);
  const item = substitutos ? { ...novo, substitutos } : novo;
  return [item, { base, gravado: retrato(item) }];
}

/** "Macarrão cozido · 120 g"; sem quantidade, "Macarrão cozido · —". */
export const textoDoSubstituto = (s: SubstitutoDieta): string =>
  `${s.nome.trim() || 'Alimento'} · ${s.quantidade ? `${numeroParaTela(s.quantidade)} ${s.unidade}` : SEM_DADO}`;

