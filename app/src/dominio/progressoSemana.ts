import type { DiaDeTreino, Sessao, TreinoAtual } from '../api/tipos';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { normalizarTreino } from './editorTreino';
import { diaDaSemanaIso, somarDias } from './formatos';
import { daSemana, quantasSemanas, semanaSugerida } from './semanasDoTreino';
export function periodoDaSemana(hoje: string) {
 const inicio = somarDias(hoje, 1 - diaDaSemanaIso(hoje));
 return { inicio, fim: somarDias(inicio, 6) };
}
/**
 * Cada sessão conta uma vez; registro local desmarcado sobrepõe a versão do histórico. Sem nada previsto (plano sem dia
 * fixo), `total` é 0 e `feitas` são os treinos registrados na semana, um por sessão e dia.
 */
export function progressoSemana(treino: TreinoAtual | null, hoje: string, locais: RegistroLocal[], historico: DiaDeTreino[] = []) {
 if (!treino) return null;
 const { inicio } = periodoDaSemana(hoje);
 const registros = new Map<string, boolean>();
 for (const dia of historico) for (const sessao of dia.sessoes) {
  if (sessao.planoVersaoId !== treino.versaoId) continue;
  for (const e of sessao.exercicios) for (const s of e.series) registros.set(`${sessao.sessaoUid}|${s.serieUid}|${dia.data}`, s.concluida);
 }
 for (const r of locais) {
  if (r.planoVersaoId === treino.versaoId && r.situacao !== 'FALHOU') registros.set(`${r.sessaoUid}|${r.serieUid}|${r.data}`, r.concluida);
 }
 const conteudo = normalizarTreino(treino.conteudo);
 const contar = (sessoes: Sessao[]) => {
  let total = 0, feitas = 0;
  for (const s of sessoes) {
   if (s.tipo !== 'TREINO' || !s.diaSemana) continue;
   const data = somarDias(inicio, s.diaSemana - 1);
   if ((treino.inicio && data < treino.inicio) || (treino.fim && data > treino.fim)) continue;
   total++;
   if (data <= hoje && s.exercicios.some(e => e.series.some(serie => registros.get(`${s.uid}|${serie.uid}|${data}`)))) feitas++;
  }
  return { feitas, total };
 };
 // Treino por semanas: vale a semana do plano com mais sessões feitas nesta semana; empate (ou nada feito), a sugerida
 // pela data (a mesma regra do XP na API).
 const n = quantasSemanas(conteudo);
 const sugerida = semanaSugerida(n, treino.inicio, hoje);
 let melhor = contar(daSemana(conteudo, sugerida).sessoes);
 for (let w = 0; w < n; w++) {
  const c = contar(daSemana(conteudo, w).sessoes);
  if (c.feitas > melhor.feitas) melhor = c;
 }
 if (melhor.total) return melhor;
 const treinos = new Set(Array.from({ length: n }, (_, w) => daSemana(conteudo, w).sessoes).flat().filter(s => s.tipo === 'TREINO').map(s => s.uid));
 const feitos = new Set<string>();
 for (const [chave, concluida] of registros) {
  const [sessaoUid, , data] = chave.split('|');
  if (concluida && treinos.has(sessaoUid) && data >= inicio && data <= hoje) feitos.add(`${sessaoUid}|${data}`);
 }
 return { feitas: feitos.size, total: 0 };
}

/**
 * Semana completa (Engajamento 0.6, P5): todos os treinos com dia fixo desta semana têm registro. É a mesma conta do "Sua
 * semana"; plano sem dia fixo (nada previsto) nunca comemora. Com treino em andamento hoje (`dominio/treinoEmAndamento`)
 * também não: a sessão começada já conta como feita, e comemorar ao lado de "1 de 6 séries feitas" se contradiz. A
 * comemoração aparece quando o aluno conclui o treino ou no dia seguinte (o andamento é só de hoje).
 */
export function semanaCompleta(p: { feitas: number; total: number } | null, treinoEmAndamento = false): boolean {
 return !treinoEmAndamento && !!p && p.total > 0 && p.feitas >= p.total;
}
