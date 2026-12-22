import type { ConteudoDieta, ConteudoTreino } from '../api/tipos';
import { MODOS_DE_EXIBICAO, modoDaDieta } from './exibicaoDosValores';
import { numeroParaTela } from './formatos';
import { diasSemVariacao, textoDosDiasCurtos } from './variacoesDaDieta';

/**
 * O resumo da "Configuração do plano" recolhida, em chips (22/12): uma coisa por chip, com o ícone dela. Só o que existe vira
 * chip (sem objetivo ou sem água, o chip não aparece), menos a metodologia do treino, cuja falta o treinador precisa ver.
 */
export type TipoDoChip = 'objetivo' | 'metodologia' | 'agua' | 'aluno' | 'semana' | 'semDieta' | 'orientacoes';
export interface ChipDaConfiguracao {
  tipo: TipoDoChip;
  texto: string;
  /** O que o leitor de tela e a dica dizem quando o ícone é que explica o chip ("5 L" com a gota: "Água por dia: 5 L"). */
  nome?: string;
}

/** O objetivo aceita 200 letras; no chip, o começo basta (o texto inteiro está no campo). */
const LIMITE_DO_CHIP = 40;
const curto = (texto: string) => (texto.length > LIMITE_DO_CHIP ? `${texto.slice(0, LIMITE_DO_CHIP - 1).trimEnd()}…` : texto);
const doObjetivo = (objetivo: string | null | undefined): ChipDaConfiguracao[] => (objetivo?.trim() ? [{ tipo: 'objetivo', texto: curto(objetivo.trim()) }] : []);

/** [objetivo] [2,25 L] [Tudo] [Mesma dieta todos os dias | 2 variações por dia] e, se sobra dia, [Dom sem dieta]. */
export function resumoDaDieta(c: ConteudoDieta): ChipDaConfiguracao[] {
  const n = c.variacoes.length;
  const semDia = diasSemVariacao(c);
  const modo = MODOS_DE_EXIBICAO.find((m) => m.valor === modoDaDieta(c))!.rotulo;
  return [
    ...doObjetivo(c.objetivo),
    ...(c.aguaLitros == null ? [] : [{ tipo: 'agua' as const, texto: `${numeroParaTela(c.aguaLitros)} L`, nome: `Água por dia: ${numeroParaTela(c.aguaLitros)} L` }]),
    { tipo: 'aluno', texto: modo, nome: `O que o aluno vê: ${modo.toLowerCase()}` },
    { tipo: 'semana', texto: n === 0 ? 'Mesma dieta todos os dias' : n === 1 ? '1 variação por dia' : `${n} variações por dia` },
    ...(semDia.length ? [{ tipo: 'semDieta' as const, texto: `${textoDosDiasCurtos(semDia)} sem dieta` }] : []),
  ];
}

/** [objetivo] [Metodologia: Padrão | Sem metodologia]; no modo Simples não há metodologia. */
export function resumoDoTreino(c: Pick<ConteudoTreino, 'objetivo' | 'metodologia'>, simples = false): ChipDaConfiguracao[] {
  return [
    ...doObjetivo(c.objetivo),
    ...(simples ? [] : [{ tipo: 'metodologia' as const, texto: c.metodologia ? curto(`Metodologia: ${c.metodologia.nome}`) : 'Sem metodologia' }]),
  ];
}

export const resumoDaMobilidade = (orientacoes: string): ChipDaConfiguracao[] =>
  [{ tipo: 'orientacoes', texto: orientacoes.trim() ? 'Com orientações' : 'Sem orientações' }];

/**
 * Sugestões do Objetivo: os já usados na consultoria que contêm o que foi digitado (sem acento nem caixa), até `limite`. O que
 * já está escrito igual no campo não se sugere de novo.
 */
export function sugestoesDeObjetivo(usados: readonly string[], digitado: string | null | undefined, limite = 4): string[] {
  const simples = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  const busca = simples(digitado ?? '');
  return usados.filter((u) => simples(u).includes(busca) && simples(u) !== busca).slice(0, limite);
}
