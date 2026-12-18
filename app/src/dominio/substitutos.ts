import type { Alimento, ItemDieta, SubstitutoDieta, UnidadeAlimento } from '../api/tipos';
import { numeroParaTela, SEM_DADO } from './formatos';
import { arredondarNoPasso, calcularTroca, MANTER_PADRAO, textoDoResto, type Manter, type Troca } from './trocaPorEquivalencia';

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

/** Arredonda no passo do substituto (5 g e ml, meia unidade em "un"), nunca abaixo de um passo: a mesma `arredondarNoPasso` da troca. */
const arredondar = (valor: number, unidade: string): number => arredondarNoPasso(valor, unidade as UnidadeAlimento, true);

/**
 * O macro que mais pesa nas kcal (P e C × 4, G × 9) entre os que os valores têm; empate fica com o primeiro de P, C, G.
 * Nulo sem nenhum macro. A proporção não depende da base: vale para o item da dieta e para os valores por 100 g.
 */
export function macroPredominante(v: Partial<Pick<Alimento, MacroDaKcal>>): MacroDaKcal | null {
  return MACROS
    .filter((m) => (v[m] ?? 0) > 0)
    .sort((a, b) => (v[b]! * KCAL_POR_GRAMA[b]) - (v[a]! * KCAL_POR_GRAMA[a]))[0] ?? null;
}

/**
 * A equivalência do substituto: a MESMA conta do "Trocar alimento" (`calcularTroca`, sem medida caseira e no passo de 5 g, que o substituto
 * mantém), mantendo `manter` (Calorias por padrão, pedido do Saraiva 18/12). `null` quando bloqueada (falta dado de um lado):
 * não se inventa equivalência (o treinador digita). Devolve a `Troca` inteira: quantidade, kcal e o que sobra do nutriente.
 */
export function equivalencia(item: ItemDieta, alimento: Alimento, manter: Manter = MANTER_PADRAO): Troca | null {
  const t = calcularTroca(item, alimento, manter, undefined, true);
  return t.bloqueio || t.quantidade == null ? null : t;
}

/** A quantidade de `equivalencia` (a que o substituto novo grava). */
export function calcularQuantidadeEquivalente(item: ItemDieta, alimento: Alimento, manter: Manter = MANTER_PADRAO): number | null {
  return equivalencia(item, alimento, manter)?.quantidade ?? null;
}

const arredondar2 = (v: number): number => Math.round(v * 100) / 100;

/** Substituto novo pelo alimento: a quantidade equivalente e a kcal dela; sem dado para calcular, ficam `null` ("—", o treinador digita). */
export function novoSubstituto(item: ItemDieta, alimento: Alimento, manter: Manter = MANTER_PADRAO): SubstitutoDieta {
  const t = equivalencia(item, alimento, manter);
  return {
    alimentoId: alimento.id,
    nome: alimento.nome,
    quantidade: t?.quantidade ?? null,
    unidade: t?.unidade ?? alimento.baseUnidade ?? 'g',
    kcal: t?.valores.kcal != null ? arredondar2(t.valores.kcal) : null,
    proteina: t?.valores.proteina != null ? arredondar2(t.valores.proteina) : null,
    carboidrato: t?.valores.carboidrato != null ? arredondar2(t.valores.carboidrato) : null,
    gordura: t?.valores.gordura != null ? arredondar2(t.valores.gordura) : null,
  };
}

const MEDIDAS = ['kcal', 'proteina', 'carboidrato', 'gordura'] as const;

/**
 * O treinador digitou outra quantidade: a kcal acompanha na mesma proporção (a quantidade e a kcal de antes). Sem as duas
 * de antes não há como saber, e a kcal some (o aluno vê só a quantidade).
 * shortcut: sem a kcal gravada não consulta a biblioteca, o "Recalcular pelas calorias" refaz; trocar se pedirem a kcal em todo substituto digitado.
 */
export function comQuantidadeDoSubstituto(s: SubstitutoDieta, quantidade: number | null): SubstitutoDieta {
  if (s.kcal == null) return { ...s, quantidade };
  const escalado: SubstitutoDieta = { ...s, quantidade };
  for (const m of MEDIDAS) {
    if (s[m] != null) escalado[m] = s.quantidade && quantidade ? arredondar2((s[m]! * quantidade) / s.quantidade) : null;
  }
  return escalado;
}

/** A quantidade salva não é a que as calorias dariam hoje (substituto antigo ou digitado). Sem alimento na biblioteca ou sem dado, não dá para saber: falso. */
export function foraDoPadraoDeCalorias(item: ItemDieta, s: SubstitutoDieta, alimento: Alimento | undefined): boolean {
  const e = alimento ? equivalencia(item, alimento) : null;
  return e !== null && (e.quantidade !== s.quantidade || e.unidade !== s.unidade);
}

/** Algum substituto do item está fora do padrão de calorias: mostra o "Recalcular pelas calorias". */
export function algumForaDoPadrao(item: ItemDieta, biblioteca: Alimento[]): boolean {
  return (item.substitutos ?? []).some((s) => foraDoPadraoDeCalorias(item, s, biblioteca.find((a) => a.id === s.alimentoId)));
}

/** "Recalcular pelas calorias" (decisão do treinador): cada substituto com alimento na biblioteca e dado sai refeito; o resto fica como está. */
export function recalcularPelasCalorias(item: ItemDieta, biblioteca: Alimento[]): SubstitutoDieta[] {
  return (item.substitutos ?? []).map((s) => {
    const alimento = biblioteca.find((a) => a.id === s.alimentoId);
    return alimento && equivalencia(item, alimento) ? novoSubstituto(item, alimento) : s;
  });
}

/** "≈ mesmas calorias" (< 5 kcal) ou "diferença de +8 kcal" do substituto contra o item; nulo sem a kcal de um dos dois. */
export function textoDaDiferencaDoSubstituto(item: ItemDieta, s: SubstitutoDieta): string | null {
  return item.kcal == null || s.kcal == null ? null : textoDoResto({ resto: { nutriente: 'kcal', valor: s.kcal - item.kcal } });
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
  return substitutos.map((s) => (s.quantidade ? comQuantidadeDoSubstituto(s, arredondar((s.quantidade * depois) / antes, s.unidade)) : s));
}

type QuantidadeESubstitutos = Pick<ItemDieta, 'quantidade' | 'unidade' | 'substitutos'>;
const retrato = (i: ItemDieta): QuantidadeESubstitutos => ({ quantidade: i.quantidade, unidade: i.unidade, substitutos: i.substitutos });

/** A escala da edição em curso: a base (de quando ela começou) e o que a última mudança gravou. */
export interface EscalaEmCurso { base: QuantidadeESubstitutos; gravado: QuantidadeESubstitutos }

const mesmosSubstitutos = (a: SubstitutoDieta[] | undefined, b: SubstitutoDieta[] | undefined): boolean =>
  (a?.length ?? 0) === (b?.length ?? 0)
  && (a ?? []).every((s, i) => s.alimentoId === b![i].alimentoId && s.nome === b![i].nome && s.quantidade === b![i].quantidade && s.unidade === b![i].unidade && (s.kcal ?? null) === (b![i].kcal ?? null));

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

/** "Macarrão cozido · 120 g"; sem quantidade, "Macarrão cozido · —". Com `comKcal` (aluno, modo que mostra kcal) e a kcal gravada: "· 154 kcal". */
export const textoDoSubstituto = (s: SubstitutoDieta, comKcal = false): string =>
  `${s.nome.trim() || 'Alimento'} · ${s.quantidade ? `${numeroParaTela(s.quantidade)} ${s.unidade}` : SEM_DADO}${comKcal && s.kcal != null ? ` · ${numeroParaTela(s.kcal, 0)} kcal` : ''}`;

