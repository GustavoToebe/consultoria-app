import type { PastaResumo, PlanoResumo, TipoPlano } from '../api/tipos';
import { dataSemAnoCorrente, periodoCurto } from './periodoCurto';

/**
 * "Mover para outra pasta" (menu ⋯ do plano): destinos, o que cada um já tem e o que a confirmação diz. Sem React e sem
 * HTTP; a API decide (`PastaService.moverPlano`). Lista `null` é desconhecida (sem permissão ou ainda não chegou): dela
 * nunca se diz "sem".
 */

export type ListasDePlanos = Record<TipoPlano, readonly PlanoResumo[] | null>;

/** Só pasta aberta do mesmo aluno (a lista já é dele), menos a de onde o plano sai. */
export const pastasDeDestino = (pastas: readonly PastaResumo[], origemId: string): PastaResumo[] =>
  pastas.filter((p) => !p.concluidaEm && p.id !== origemId);

const juntar = (itens: readonly string[]) => (itens.length <= 1 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`);
const temNaPasta = (lista: readonly PlanoResumo[] | null, pastaId: string) => !!lista?.some((p) => p.pastaId === pastaId);

/** "Tem dieta, sem treino". Mobilidade é opcional: só aparece quando a pasta tem. */
export function conteudoDaPasta(pastaId: string, listas: ListasDePlanos): string | undefined {
  const tem = (['treino', 'dieta', 'mobilidade'] as const).filter((t) => temNaPasta(listas[t], pastaId));
  const sem = (['treino', 'dieta'] as const).filter((t) => listas[t] !== null && !temNaPasta(listas[t], pastaId));
  const texto = [tem.length ? `tem ${juntar(tem)}` : '', sem.length ? `sem ${juntar(sem)}` : ''].filter(Boolean).join(', ');
  return texto ? texto[0].toUpperCase() + texto.slice(1) : undefined;
}

/** O item do ⋯. Com liberação agendada a data foi escolhida para esta pasta: a API recusa, e o menu já diz o que fazer. */
export function acaoDeMover(plano: Pick<PlanoResumo, 'liberarEm'>, hoje: string): { detalhe: string; desabilitado: boolean } {
  return plano.liberarEm
    ? { detalhe: `Agendado para ${dataSemAnoCorrente(plano.liberarEm, hoje)}: use “Liberar agora” ou mova depois dessa data.`, desabilitado: true }
    : { detalhe: 'O mesmo plano, com o período da outra pasta.', desabilitado: false };
}

const MESMO_TIPO: Record<TipoPlano, string> = {
  treino: 'A pasta de destino já tem treino. Os dois ficam nela, e o aluno vê o publicado por último.',
  dieta: 'A pasta de destino já tem dieta. As duas ficam nela, e o aluno vê a publicada por último.',
  mobilidade: 'A pasta de destino já tem mobilidade. As duas ficam nela, e o aluno vê a publicada por último.',
};

/** O que o painel de confirmação diz antes de mover. `aviso`, um por linha: o aluno fica sem vigente, a origem perde o plano na revisão, o destino já tem do mesmo tipo. */
export function confirmacaoDeMover(tipo: TipoPlano, plano: PlanoResumo, destino: PastaResumo, listas: ListasDePlanos, hoje: string,
  origem?: Pick<PastaResumo, 'concluidaEm' | 'atualizacaoRespondida'>): { mensagem: string; aviso: string | null } {
  const de = periodoCurto(plano, hoje) ?? 'sem período';
  const para = periodoCurto(destino, hoje) ?? 'sem período';
  const muda = plano.inicio !== destino.inicio || plano.fim !== destino.fim;
  const frases = [muda ? `O período passa de ${de} para ${para}.` : plano.inicio || plano.fim ? `O período continua ${de}.` : 'O plano continua sem período.'];
  // Com outro plano do mesmo tipo já publicado no destino, o aluno vê um só: não se promete que é este.
  const temPublicado = !!listas[tipo]?.some((p) => p.pastaId === destino.id && p.versaoPublicada > 0);
  if (plano.versaoPublicada > 0) {
    const periodoDoAluno = 'o período que ele vê só muda quando você publicar de novo';
    if (!temPublicado) frases.push(`O aluno passa a ver o plano na pasta nova${muda ? `; ${periodoDoAluno}` : ''}.`);
    else if (muda) frases.push(`${periodoDoAluno[0].toUpperCase()}${periodoDoAluno.slice(1)}.`);
  }
  // A regra da API (`PastaVigente`): a pasta do treino em uso ou, sem ele, a da dieta em uso, desde que tenha fim.
  const decideAVigente = plano.ativo
    && (tipo === 'treino' || (tipo === 'dieta' && listas.treino !== null && !listas.treino.some((p) => p.ativo)));
  if (decideAVigente && destino.fim) frases.push('É o plano em uso: a pasta de destino passa a ser a vigente.');
  const avisos = [
    decideAVigente && !destino.fim ? 'É o plano em uso e a pasta de destino não tem fim: o aluno fica sem pasta vigente e sem atualização.' : '',
    // Revisão das atualizações e Números leem a pasta em que o plano está hoje.
    plano.versaoPublicada > 0 && (origem?.concluidaEm || origem?.atualizacaoRespondida)
      ? 'As atualizações já respondidas e os Números desta pasta deixam de contar este plano.' : '',
    temNaPasta(listas[tipo], destino.id) ? MESMO_TIPO[tipo] : '',
  ].filter(Boolean).join('\n');
  return { mensagem: frases.join(' '), aviso: avisos || null };
}
