import type { ConteudoTreino, PainelAluno, UltimaCarga } from '../api/tipos';
import type { CardioEmAndamento, RegistroLocal, RegistroSessaoConcluidaLocal } from '../offline/repositorioLocal';
import { referenciaDaChave, type RascunhosDeSerie } from './rascunhoDaSerie';
import { todasAsSessoes } from './semanasDoTreino';
import { chaveDoDescarteDoTreino } from './treinoEmAndamento';

/**
 * O pacote que chega no meio do treino (28/12). O app baixa o pacote a cada série enviada e ao voltar para a frente; as
 * séries, os rascunhos, o início e a conclusão são da VERSÃO do plano em que foram feitos. Se o treinador publica enquanto
 * o aluno treina e a versão nova entra na hora, tudo o que ele já marcou some da tela (continua gravado, na versão antiga).
 * Então a versão em uso fica até o treino acabar; a nova entra no primeiro pacote baixado depois (ou, sem internet, sai do
 * próprio aparelho: `retencao`). Enquanto isso, na versão antiga só dá para terminar o que já foi começado. A ligação de um
 * exercício (item 52) muda o `exercicioId` sem versão nova e espera o treino acabar do mesmo jeito, sem `retencao`. Regra pura.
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
  /** O cardio com o cronômetro aberto; o do plano conta como treino da sessão dele. */
  cardio?: Pick<CardioEmAndamento, 'planoVersaoId' | 'sessaoUid' | 'data' | 'comecouEm' | 'timer'> | null;
}

/** `sessao|data → última marca` do que o aluno fez nesta versão no aparelho (sem as conclusões). */
function marcasNaVersao(versaoId: string, { registros, inicios, rascunhos = {}, cardio }: AndamentoNoAparelho): Map<string, string> {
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
  if (cardio?.planoVersaoId === versaoId && cardio.sessaoUid) anotar(cardio.sessaoUid, cardio.data, new Date(cardio.comecouEm ?? cardio.timer.inicioEm).toISOString());
  for (const [k, instante] of ultima) {
    const [sessaoUid, data] = k.split('|') as [string, string];
    const descarte = inicios[chaveDoDescarteDoTreino(versaoId, sessaoUid, data)];
    if (descarte && instante <= descarte) ultima.delete(k);
  }
  return ultima;
}

/**
 * O aluno está treinando nesta versão agora (ou acabou de concluir)? `so`: só estes `sessao|data` contam (na versão já
 * retida, o que o aluno tentou em outro treino não pode esticar a retenção). `semFolga`: concluído não segura.
 */
export function treinandoNaVersao(versaoId: string, andamento: AndamentoNoAparelho, agora: Date, so?: readonly string[], semFolga = false): boolean {
  const ultima = marcasNaVersao(versaoId, andamento);
  if (so) for (const k of ultima.keys()) if (!so.includes(k)) ultima.delete(k);
  const recente = (instante: string, limite: number) => agora.getTime() - Date.parse(instante) < limite;
  for (const c of andamento.conclusoes) {
    if (c.planoVersaoId !== versaoId || !c.concluida || (so && !so.includes(`${c.sessaoUid}|${c.data}`))) continue;
    ultima.delete(`${c.sessaoUid}|${c.data}`);
    if (!semFolga && recente(c.alteradoEm, SEGURA_CONCLUIDO_MS)) return true;
  }
  return [...ultima.values()].some((instante) => recente(instante, SEGURA_EM_ANDAMENTO_MS));
}

/**
 * Com a versão nova já baixada, o aluno não começa treino na antiga (29/12): só grava no treino (sessão e data) que já
 * tinha começado quando ela chegou.
 */
export function podeGravarNoTreino(pacote: PainelAluno | null | undefined, { planoVersaoId, sessaoUid, data }: { planoVersaoId?: string | null; sessaoUid?: string | null; data: string }): boolean {
  return !pacote?.retencao || pacote.treino?.versaoId !== planoVersaoId || pacote.retencao.terminar.includes(`${sessaoUid}|${data}`);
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

/** Na mesma versão, o que muda o `exercicioId` de um item é a ligação do treinador (item 52). */
function mudouALigacao(a: ConteudoTreino, b: ConteudoTreino): boolean {
  const ids = (c: ConteudoTreino) => todasAsSessoes(c).flatMap((s) => s.exercicios.map((e) => `${e.uid}:${e.exercicioId}`)).join();
  return ids(a) !== ids(b);
}

/** O pacote a guardar e mostrar: o novo, com o treino em uso no lugar enquanto o aluno treina nele. */
export function pacoteParaGuardar({ salvo, novo, andamento, hoje, agora, semFolga }: {
  salvo: PainelAluno | null;
  novo: PainelAluno;
  andamento: AndamentoNoAparelho;
  hoje: string;
  agora: Date;
  semFolga?: boolean;
}): PainelAluno {
  if (!salvo) return novo;
  const pacote: PainelAluno = {
    ...novo,
    ultimasCargas: ultimasSemPerder(salvo.ultimasCargas, novo.ultimasCargas, hoje),
    ...(novo.ultimasCargasLivres && { ultimasCargasLivres: ultimasSemPerder(salvo.ultimasCargasLivres, novo.ultimasCargasLivres, hoje) }),
  };
  // Plano retirado (`treino` nulo) entra na hora: o treinador tirou o acesso a ele.
  if (!salvo.treino || !novo.treino) return pacote;
  const versaoId = salvo.treino.versaoId;
  const mesma = versaoId === novo.treino.versaoId;
  if (mesma && !mudouALigacao(salvo.treino.conteudo, novo.treino.conteudo)) return pacote;
  if (!treinandoNaVersao(versaoId, andamento, agora, salvo.retencao?.terminar, semFolga)) return pacote;
  // A API só manda o histórico dos exercícios de agora: o dos que saíram vem do pacote guardado.
  const emUso: PainelAluno = {
    ...pacote,
    treino: salvo.treino,
    ultimasCargas: { ...salvo.ultimasCargas, ...pacote.ultimasCargas },
    ...((salvo.ultimasCargasLivres || pacote.ultimasCargasLivres) && { ultimasCargasLivres: { ...salvo.ultimasCargasLivres, ...pacote.ultimasCargasLivres } }),
    ...((salvo.tiposDeCardio || novo.tiposDeCardio) && { tiposDeCardio: { ...salvo.tiposDeCardio, ...novo.tiposDeCardio } }),
    ...(novo.recordes && { recordes: { ...novo.recordes, exercicios: { ...salvo.recordes?.exercicios, ...novo.recordes.exercicios } } }),
    ...(novo.anteriores && { anteriores: { ...novo.anteriores, exercicios: { ...salvo.anteriores?.exercicios, ...novo.anteriores.exercicios } } }),
  };
  if (mesma) return emUso;
  // A lista é a da chegada da primeira versão nova: nada entra nela depois.
  const terminar = salvo.retencao?.terminar ?? [...new Set([
    ...marcasNaVersao(versaoId, andamento).keys(),
    ...andamento.conclusoes.filter((c) => c.planoVersaoId === versaoId).map((c) => `${c.sessaoUid}|${c.data}`),
  ])];
  return { ...emUso, retencao: { terminar, treino: novo.treino } };
}
