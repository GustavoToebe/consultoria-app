import type { PainelAluno, UltimaCarga } from '../api/tipos';
import type { RegistroLocal, RegistroSessaoConcluidaLocal } from '../offline/repositorioLocal';
import { referenciaDaChave, type RascunhosDeSerie } from './rascunhoDaSerie';
import { chaveDoDescarteDoTreino } from './treinoEmAndamento';

/**
 * O pacote que chega no meio do treino (28/12). O app baixa o pacote a cada série enviada e ao voltar para a frente; as
 * séries, os rascunhos, o início e a conclusão são da VERSÃO do plano em que foram feitos. Se o treinador publica enquanto
 * o aluno treina e a versão nova entra na hora, tudo o que ele já marcou some da tela (continua gravado, na versão antiga).
 * Então a versão em uso fica até o treino acabar; a nova entra no primeiro pacote baixado depois. Regra pura.
 */

/** Sem série marcada por este tempo, o treino em aberto deixa de segurar a versão. */
export const SEGURA_EM_ANDAMENTO_MS = 3 * 60 * 60 * 1000;
/** Depois de concluir: o bastante para a tela de fim e a imagem do treino, que também leem a versão. */
export const SEGURA_CONCLUIDO_MS = 30 * 60 * 1000;

export interface AndamentoNoAparelho {
  registros: readonly Pick<RegistroLocal, 'planoVersaoId' | 'sessaoUid' | 'data' | 'concluida' | 'alteradoEm' | 'situacao'>[];
  /** `versao|sessao|data → instante`, com as marcas do descarte. */
  inicios: Readonly<Record<string, string>>;
  conclusoes: readonly Pick<RegistroSessaoConcluidaLocal, 'planoVersaoId' | 'sessaoUid' | 'data' | 'concluida' | 'alteradoEm'>[];
  /** O digitado ainda sem registro (28/12): quem está preenchendo também está treinando. */
  rascunhos?: RascunhosDeSerie;
}

/** O aluno está treinando nesta versão agora (ou acabou de concluir)? */
export function treinandoNaVersao(versaoId: string, { registros, inicios, conclusoes, rascunhos = {} }: AndamentoNoAparelho, agora: Date): boolean {
  const ultima = new Map<string, string>();
  const anotar = (sessaoUid: string, data: string, instante: string) => {
    const k = `${sessaoUid}|${data}`;
    if (instante > (ultima.get(k) ?? '')) ultima.set(k, instante);
  };
  for (const [chave, instante] of Object.entries(inicios)) {
    const [v, sessaoUid, data] = chave.split('|');
    if (v === versaoId && sessaoUid && data) anotar(sessaoUid, data, instante);
  }
  // Recusada pelo servidor não segura: ele pode ter deixado de aceitar esta versão.
  for (const r of registros) if (r.planoVersaoId === versaoId && r.concluida && r.situacao !== 'FALHOU') anotar(r.sessaoUid, r.data, r.alteradoEm);
  for (const [chave, r] of Object.entries(rascunhos)) {
    const ref = referenciaDaChave(chave);
    if (ref?.planoVersaoId === versaoId && r.contexto) anotar(r.contexto.sessaoUid, ref.data, r.em);
  }
  const recente = (instante: string, limite: number) => agora.getTime() - Date.parse(instante) < limite;
  for (const c of conclusoes) {
    if (c.planoVersaoId !== versaoId || !c.concluida) continue;
    ultima.delete(`${c.sessaoUid}|${c.data}`);
    if (recente(c.alteradoEm, SEGURA_CONCLUIDO_MS)) return true;
  }
  for (const [k, instante] of ultima) {
    const [sessaoUid, data] = k.split('|') as [string, string];
    const descarte = inicios[chaveDoDescarteDoTreino(versaoId, sessaoUid, data)];
    if (descarte && instante <= descarte) continue;
    if (recente(instante, SEGURA_EM_ANDAMENTO_MS)) return true;
  }
  return false;
}

/**
 * As últimas cargas do pacote novo, sem perder a da vez anterior: com a primeira série do dia no servidor, a "última" passa a
 * ser a de HOJE, que a tela descarta (só vale antes do dia do treino), e as séries seguintes ficavam sem sugestão.
 */
function ultimasSemPerder(salvas: Record<string, UltimaCarga> | undefined, novas: Record<string, UltimaCarga>, hoje: string): Record<string, UltimaCarga> {
  const saida = { ...novas };
  for (const [id, nova] of Object.entries(novas)) {
    const salva = salvas?.[id];
    if (salva && nova.data >= hoje && salva.data < hoje) saida[id] = salva;
  }
  return saida;
}

/** O pacote a guardar e mostrar: o novo, com o treino em uso no lugar enquanto o aluno treina nele. */
export function pacoteParaGuardar({ salvo, novo, andamento, hoje, agora }: {
  salvo: PainelAluno | null;
  novo: PainelAluno;
  andamento: AndamentoNoAparelho;
  hoje: string;
  agora: Date;
}): PainelAluno {
  if (!salvo) return novo;
  const pacote: PainelAluno = {
    ...novo,
    ultimasCargas: ultimasSemPerder(salvo.ultimasCargas, novo.ultimasCargas, hoje),
    ...(novo.ultimasCargasLivres && { ultimasCargasLivres: ultimasSemPerder(salvo.ultimasCargasLivres, novo.ultimasCargasLivres, hoje) }),
  };
  // Plano retirado (`treino` nulo) entra na hora: o treinador tirou o acesso a ele.
  if (!salvo.treino || !novo.treino || salvo.treino.versaoId === novo.treino.versaoId) return pacote;
  if (!treinandoNaVersao(salvo.treino.versaoId, andamento, agora)) return pacote;
  // A API só manda o histórico dos exercícios da versão nova: o dos que saíram dela vem do pacote guardado.
  return {
    ...pacote,
    treino: salvo.treino,
    ultimasCargas: { ...salvo.ultimasCargas, ...pacote.ultimasCargas },
    ...((salvo.ultimasCargasLivres || pacote.ultimasCargasLivres) && { ultimasCargasLivres: { ...salvo.ultimasCargasLivres, ...pacote.ultimasCargasLivres } }),
    ...((salvo.tiposDeCardio || novo.tiposDeCardio) && { tiposDeCardio: { ...salvo.tiposDeCardio, ...novo.tiposDeCardio } }),
    ...(novo.recordes && { recordes: { ...novo.recordes, exercicios: { ...salvo.recordes?.exercicios, ...novo.recordes.exercicios } } }),
    ...(novo.anteriores && { anteriores: { ...novo.anteriores, exercicios: { ...salvo.anteriores?.exercicios, ...novo.anteriores.exercicios } } }),
  };
}
