import type { ConteudoDieta, ExibicaoValores } from '../api/tipos';

/**
 * O que o aluno vê dos valores da dieta (D1 de 14/12): `COMPLETO` (kcal, macros e fibra), `SEM_KCAL` (macros e fibra, sem a
 * kcal) ou `SO_QUANTIDADES` (só os alimentos e as quantidades). Vale na tela do aluno, no Início, na prévia "Ver como o
 * aluno" e no PDF; o editor do treinador mostra sempre tudo. Ausente ou desconhecido = `COMPLETO`.
 */
export interface ValoresVisiveis {
  kcal: boolean;
  /** Proteína, carboidrato e gordura; sem eles, os totais (do dia, da refeição, da opção) e a legenda também somem. */
  macros: boolean;
  fibra: boolean;
}

export const EXIBICAO_PADRAO: ExibicaoValores = 'COMPLETO';

/** As três escolhas do editor, na ordem do mais para o menos. */
export const MODOS_DE_EXIBICAO: readonly { valor: ExibicaoValores; rotulo: string; descricao: string }[] = [
  { valor: 'COMPLETO', rotulo: 'Tudo', descricao: 'O aluno vê kcal, macros e fibra.' },
  { valor: 'SEM_KCAL', rotulo: 'Sem kcal', descricao: 'O aluno vê os macros e a fibra, sem as calorias.' },
  { valor: 'SO_QUANTIDADES', rotulo: 'Só quantidades', descricao: 'O aluno vê só os alimentos e as quantidades.' },
];

export const modoDaDieta = (c: Pick<ConteudoDieta, 'exibicaoValores'> | null | undefined): ExibicaoValores =>
  MODOS_DE_EXIBICAO.find((m) => m.valor === c?.exibicaoValores)?.valor ?? EXIBICAO_PADRAO;

export function valoresVisiveis(modo: ExibicaoValores | null | undefined): ValoresVisiveis {
  if (modo === 'SEM_KCAL') return { kcal: false, macros: true, fibra: true };
  if (modo === 'SO_QUANTIDADES') return { kcal: false, macros: false, fibra: false };
  return { kcal: true, macros: true, fibra: true };
}

/** Texto do aviso do editor quando o aluno não vê tudo ("Aluno vê sem kcal"); nulo no `COMPLETO`. */
export function avisoDoModoNoEditor(modo: ExibicaoValores | null | undefined): string | null {
  if (modo === 'SEM_KCAL') return 'Aluno vê sem kcal';
  if (modo === 'SO_QUANTIDADES') return 'Aluno vê só quantidades';
  return null;
}
