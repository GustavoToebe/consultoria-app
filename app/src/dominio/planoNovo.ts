import type { PropostaDoPlano, SituacaoDaProposta } from '../api/tipos';
import type { GrupoDeSeries } from './agrupamento';
import { TEXTOS_DA_PROPOSTA } from './agente';
import { contarPlano } from './contagemDoTreino';
import { normalizarDieta } from './dieta';
import { resumoDoBloco } from './editorDeTreino';
import { normalizarTreino } from './editorTreino';
import { plural } from './formatos';

/**
 * Plano novo montado pelo Over (passo A4 de `docs/planos/over-do-treinador-24-12.md`): o que a prévia lê do conteúdo que o
 * servidor mandou. Nada é calculado nem completado aqui: valor ausente vira "—".
 */

/** Quantos itens ainda esperam a escolha da pessoa: com algum, o servidor não aplica. */
export const escolhasPendentes = (p: Pick<PropostaDoPlano, 'novo'>): number => p.novo?.naoEncontrados.length ?? 0;

export function seloDaProposta(p: Pick<PropostaDoPlano, 'novo' | 'desfeita'>, situacao: SituacaoDaProposta): { texto: string; tipo: 'neutro' | 'atencao' | 'sucesso' } {
  if (p.desfeita) return { texto: 'Desfeita', tipo: 'neutro' };
  const n = situacao === 'ABERTA' ? escolhasPendentes(p) : 0;
  const { selo, tom } = TEXTOS_DA_PROPOSTA[situacao];
  return n ? { texto: `${n === 1 ? 'Falta' : 'Faltam'} ${plural(n, 'escolha', 'escolhas')}`, tipo: 'atencao' } : { texto: selo, tipo: tom };
}

/** A linha de situação: o plano novo cria um rascunho à parte, e a mudança mexe no que já existe. */
export function textoDaProposta(p: Pick<PropostaDoPlano, 'novo' | 'desfeita'>, situacao: SituacaoDaProposta): string {
  if (!p.novo) return p.desfeita ? 'O rascunho voltou ao que era.' : TEXTOS_DA_PROPOSTA[situacao].texto;
  if (p.desfeita) return 'O rascunho que esta proposta criou foi arquivado. O plano atual do aluno não mudou.';
  if (situacao === 'ABERTA') return 'Nada foi gravado. Aplicar cria um rascunho novo na pasta aberta mais nova do aluno, sem mexer no plano atual. O aluno não vê antes de você publicar.';
  return situacao === 'APLICADA' ? 'O rascunho novo está na pasta do aluno. Ele só vê depois que você publicar.' : TEXTOS_DA_PROPOSTA[situacao].texto;
}

/** "4 sessões · 22 exercícios · 68 séries" ou "5 refeições · 18 itens". */
export function resumoDoPlanoNovo(p: Pick<PropostaDoPlano, 'novo'>): string {
  if (p.novo?.treino) {
    const c = contarPlano(normalizarTreino(p.novo.treino));
    return [plural(c.sessoes, 'sessão', 'sessões'), plural(c.exercicios, 'exercício', 'exercícios'), plural(c.series, 'série', 'séries')].join(' · ');
  }
  const { refeicoes } = normalizarDieta(p.novo?.dieta);
  return [plural(refeicoes.length, 'refeição', 'refeições'), plural(refeicoes.reduce((n, r) => n + (r.opcoes[0]?.itens.length ?? 0), 0), 'item', 'itens')].join(' · ');
}

/** "3 × 8 a 12 reps · Descanso 1 min 30 s · Carga —". `carga` já vem escrita (`cargaDoBloco`, a coluna Carga do editor). */
export function linhaDoBloco(grupo: GrupoDeSeries, config: Parameters<typeof resumoDoBloco>[1], carga: string): string {
  const r = resumoDoBloco(grupo, config);
  // No editor, série sem repetições é "por tempo"; na prévia, o que falta é que o Over não as definiu.
  const semReps = grupo.series.every((s) => s.repsMin == null && s.repsMax == null && !s.amrap && !s.tecnica && !s.cardio);
  return [`${r.quantidade} × ${semReps ? '— reps' : r.repeticoes}`, r.tecnica, `Descanso ${r.descanso}`, carga === 'Carga de trabalho' ? carga : `Carga ${carga}`].filter(Boolean).join(' · ');
}
