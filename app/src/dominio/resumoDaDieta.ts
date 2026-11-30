import type { ConteudoDieta } from '../api/tipos';
import { numeroParaTela } from './formatos';
import { diasSemVariacao, textoDosDiasCurtos } from './variacoesDaDieta';

/**
 * Resumo da "Configuração do plano" da dieta, à vista também com o cartão recolhido (30/11): como a semana está dividida e a
 * água por dia. "Mesma dieta todos os dias · Água —" sem variação e sem água; "2 variações por dia · Dom sem dieta · Água
 * 2,5 L" com variações e um dia descoberto. Água vazia é "—" (nunca zero).
 */
export function resumoDaConfiguracaoDaDieta(c: ConteudoDieta): string {
  const n = c.variacoes.length;
  const semana = n === 0 ? 'Mesma dieta todos os dias' : n === 1 ? '1 variação por dia' : `${n} variações por dia`;
  const semDia = diasSemVariacao(c);
  const descobertos = semDia.length ? `${textoDosDiasCurtos(semDia)} sem dieta` : null;
  const agua = c.aguaLitros == null ? 'Água —' : `Água ${numeroParaTela(c.aguaLitros, 1)} L`;
  return [semana, descobertos, agua].filter(Boolean).join(' · ');
}
