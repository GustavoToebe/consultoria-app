import type { Alimento, ConteudoDieta, ItemDieta } from '../api/tipos';
import { aplicarReceitaDeDieta, normalizarDieta, recalcularItem } from './dieta';
import { secoesDaDieta } from './variacoesDaDieta';

/**
 * "Trazer dieta de PDF" (formato conhecido): a API devolve a dieta lida, com os alimentos que ela achou na biblioteca já
 * ligados (`alimentoId`) e sem kcal nem macros; aqui entram só as refeições e as variações no plano aberto (como "Usar
 * modelo de dieta": o resto fica), os valores vêm da biblioteca pela mesma conta do editor (`recalcularItem`) e o objetivo
 * e a água do PDF só entram onde o plano ainda não tem. O que a API não achou na biblioteca fica como item manual, sem kcal:
 * nunca se inventa valor, e o editor já avisa o que falta antes de publicar.
 */
export function trazerDietaDePdf(atual: ConteudoDieta, lida: ConteudoDieta, alimentos: Alimento[]): ConteudoDieta {
  const aplicada = aplicarReceitaDeDieta(atual, lida);
  const porId = new Map(alimentos.map((a) => [a.id, a]));
  const comValores = (refeicoes: ConteudoDieta['refeicoes']): ConteudoDieta['refeicoes'] => refeicoes.map((r) => ({
    ...r,
    opcoes: r.opcoes.map((o) => ({
      ...o,
      itens: o.itens.map((i) => (i.alimentoId ? recalcularItem(i, porId.get(i.alimentoId)) : i)),
    })),
  }));
  const doPdf = normalizarDieta(lida);
  return {
    ...aplicada,
    refeicoes: comValores(aplicada.refeicoes),
    variacoes: aplicada.variacoes.map((v) => ({ ...v, refeicoes: comValores(v.refeicoes) })),
    objetivo: atual.objetivo?.trim() ? atual.objetivo : doPdf.objetivo,
    aguaLitros: atual.aguaLitros ?? doPdf.aguaLitros,
  };
}

export interface ResumoDaDietaLida {
  refeicoes: number;
  variacoes: number;
  itens: number;
  /** Itens que a API não achou na biblioteca (ficam manuais, sem kcal). */
  semBiblioteca: number;
}

const itensDe = (c: ConteudoDieta): ItemDieta[] =>
  secoesDaDieta(c).flatMap((s) => s.refeicoes.flatMap((r) => r.opcoes.flatMap((o) => o.itens)));

export function resumoDaDietaLida(lida: ConteudoDieta): ResumoDaDietaLida {
  const dieta = normalizarDieta(lida);
  const itens = itensDe(dieta);
  return {
    refeicoes: secoesDaDieta(dieta).reduce((n, s) => n + s.refeicoes.length, 0),
    variacoes: dieta.variacoes.length,
    itens: itens.length,
    semBiblioteca: itens.filter((i) => !i.alimentoId).length,
  };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** A prévia da folha: o que foi lido e o que o treinador ainda precisa resolver. */
export function textoDoResumoDaDietaLida(r: ResumoDaDietaLida): string[] {
  const linhas = [`Lemos ${plural(r.refeicoes, 'refeição', 'refeições')} e ${plural(r.itens, 'alimento', 'alimentos')}${r.variacoes ? `, em ${plural(r.variacoes, 'variação', 'variações')} por dia` : ''}.`];
  if (r.semBiblioteca > 0) {
    linhas.push(`${plural(r.semBiblioteca, 'alimento não está', 'alimentos não estão')} na sua biblioteca e ${r.semBiblioteca === 1 ? 'fica' : 'ficam'} sem kcal: troque pelo da biblioteca ou informe os valores no editor.`);
  }
  return linhas;
}

/** Texto da recusa 422 do servidor ("use a importação assistida") ou erro genérico: a tela mostra a mensagem da API. */
export const AJUDA_DA_DIETA_DE_PDF = 'O PDF no formato que o Overtraining conhece é lido na hora. PDF de outro modelo, Word e foto passam pela leitura da importação assistida e podem demorar.';
