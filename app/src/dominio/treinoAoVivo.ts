import type { Configuracao, EtapaRegistrada, Sessao } from '../api/tipos';
import type { Volume } from './etapas';
import { somarDias } from './formatos';
import { serieEntraNosTotais, serieMarcada, volumeDasSeries, type TotaisContam } from './totaisDoTreino';
import { numeroDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Faixa do treino ao vivo (frente Engajamento, passo 0.3): duração, volume e séries feitas da sessão no dia, contadas
 * só com o que o aluno marcou. Nada é estimado: volume = carga × repetições das séries (e etapas) registradas com os
 * dois números, sem os exercícios sem carga e o cardio; nenhum número = "—".
 */

/**
 * Unidade da conta: a carga do registro é SEMPRE kg (`unidadeDeCarga.ts`: aparelho, fila e API guardam kg, e a libra só
 * existe na borda da tela, `telaParaKg`), então o volume soma kg × repetições e `textoDoVolumeAoVivo` converte o TOTAL uma
 * única vez para a unidade de quem vê. `ExercicioPlano.unidade` só diz se o exercício tem carga ('nenhuma' = peso do
 * corpo): não é a unidade do usuário.
 */

/** O que a conta usa de um registro da série. */
export interface RegistroDoVolume {
  carga: number | null;
  repeticoes: number | null;
  concluida: boolean;
  etapas: EtapaRegistrada[] | null;
}

/**
 * Volume do dia na sessão; `null` sem carga e repetições registradas. Por padrão (reunião de 08/12) aquecimento e
 * preparação (feeder) ficam fora: papel do tipo da série na `metodologia` da versão (`totaisDoTreino`); sem metodologia não
 * há papel e a série conta. `opcao: 'TODAS'` explícito soma tudo (a opção da consultoria, hoje sem tela que a passe).
 */
export function volumeDaSessao(
  sessao: Pick<Sessao, 'exercicios'>,
  registroDe: (serieUid: string) => RegistroDoVolume | undefined,
  metodologia?: Configuracao | null,
  opcao: TotaisContam = 'SO_TRABALHO',
): Volume | null {
  const registros: (RegistroDoVolume | undefined)[] = [];
  for (const e of sessao.exercicios) {
    if (e.modalidade === 'CARDIO' || e.unidade === 'nenhuma') continue;
    for (const s of e.series) if (!s.cardio && serieEntraNosTotais(s.tipo, metodologia, opcao)) registros.push(registroDe(s.uid));
  }
  return volumeDasSeries(registros);
}

/**
 * Séries marcadas como feitas na sessão (D9). Por padrão (reunião de 08/12, a mesma regra do volume ao lado) só as de
 * trabalho e pós-trabalho: sem aquecimento e preparação (feeder), pelo papel do tipo na `metodologia` da versão; sem
 * metodologia não há papel e a série conta. Cardio e exercício sem carga contam (volume e contagem são contas
 * diferentes). `opcao: 'TODAS'` conta qualquer tipo. `contagemDeSeries` segue sendo "x de y" (metodologia).
 */
export function seriesMarcadas(
  sessao: Pick<Sessao, 'exercicios'>,
  registroDe: (serieUid: string) => RegistroDoVolume | undefined,
  metodologia?: Configuracao | null,
  opcao: TotaisContam = 'SO_TRABALHO',
): number {
  let n = 0;
  for (const e of sessao.exercicios) for (const s of e.series) if (serieEntraNosTotais(s.tipo, metodologia, opcao) && serieMarcada(registroDe(s.uid))) n++;
  return n;
}

/** "12 séries · 8 de trabalho" (D9); singular com 1. */
export function resumoDeSeries(marcadas: number, deTrabalho: number): string {
  return `${marcadas} ${marcadas === 1 ? 'série' : 'séries'} · ${deTrabalho} de trabalho`;
}

/** "3.450 kg" (milhar com ponto, até duas casas); `null` = "—". */
export function textoDoVolumeAoVivo(v: Volume | null, unidade: UnidadeDeCarga = 'kg'): string {
  if (!v) return '—';
  const [inteiro, decimais] = numeroDaCarga(v.valor, unidade).split(',');
  return `${inteiro!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${decimais ? `,${decimais}` : ''} ${unidade}`;
}

/** "0:45", "12:05", "1:02:10"; `null` = "—". */
export function textoDaDuracaoAoVivo(segundos: number | null): string {
  if (segundos == null || segundos < 0) return '—';
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  const dois = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${dois(m)}:${dois(s)}` : `${m}:${dois(s)}`;
}

/** O que o leitor de tela ouve: "12 minutos", "1 hora e 2 minutos", "menos de 1 minuto". */
export function duracaoFalada(segundos: number | null): string {
  if (segundos == null || segundos < 0) return 'sem duração';
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const horas = h ? `${h} ${h === 1 ? 'hora' : 'horas'}` : '';
  const minutos = m ? `${m} ${m === 1 ? 'minuto' : 'minutos'}` : '';
  if (!horas && !minutos) return 'menos de 1 minuto';
  return [horas, minutos].filter(Boolean).join(' e ');
}

/**
 * Qual duração a faixa mostra: a declarada na conclusão (treino concluído), a contada desde o início (hoje, ou a data do
 * treino se for a véspera: o treino que atravessa a meia-noite não perde o relógio; o teto de 6 h do `contada` já limita)
 * enquanto não concluiu, ou nenhuma. É sempre agora − início: nada de contador, então app em segundo plano e reaberto
 * dão o mesmo número.
 */
export function duracaoDaFaixa(p: {
  concluida: { duracaoSegundos: number | null } | null;
  data: string;
  hoje: string;
  /** Segundos desde a primeira série marcada (`duracaoDoTreino`); `null` sem início ou acima de 6 h. */
  contada: number | null;
}): { segundos: number | null; aoVivo: boolean } {
  if (p.concluida) return { segundos: p.concluida.duracaoSegundos, aoVivo: false };
  if (p.data !== p.hoje && p.data !== somarDias(p.hoje, -1)) return { segundos: null, aoVivo: false };
  return { segundos: p.contada, aoVivo: p.contada != null };
}
