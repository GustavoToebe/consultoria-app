import AsyncStorage from '@react-native-async-storage/async-storage';

import { listarEventosDoGoogle } from '../../api/rotas';
import type { ConexaoGoogleAgenda, EventosDoGoogle } from '../../api/tipos';
import { codigoApi } from '../../ui/erros';
import { buscarNaRede, chavesDaSessao, esquecerDaSessao, gravarNaSessao, idadeNaSessao, lerDaSessao, lerNaVersao, VALIDADE_COMUM } from '../../ui/cacheDaSessao';
import { CHAVE_DA_CONEXAO } from './useGoogle';

/**
 * O que o app guarda das outras agendas do Google (`docs/planos/google-outras-agendas.md`): só os compromissos do período, só em
 * memória, e tudo sai na hora em que a opção desliga, a conta desconecta ou as agendas escolhidas mudam. Nada vai a log.
 */
const EVENTOS = 'agenda:g:';
const PAROU = 'agenda:google-outras-parou';

/** Sobe a cada limpeza e entra na chave: o pedido que já estava em voo não volta para o cache nem é reaproveitado. */
let geracao = 0;

/** Apaga da memória o que foi lido das outras agendas. */
export function esquecerOutrasAgendas(): void {
  geracao++;
  esquecerDaSessao(EVENTOS);
}

/** Desligada, aqui e já: limpa a memória e a conexão guardada diz isso, sem esperar o servidor. */
export function marcarOutras(ligadas: boolean): void {
  esquecerOutrasAgendas();
  const c = lerDaSessao<ConexaoGoogleAgenda>(CHAVE_DA_CONEXAO);
  if (c?.outrasAgendas) gravarNaSessao(CHAVE_DA_CONEXAO, { ...c, outrasAgendas: { ligadas } });
}

/** A opção parou sozinha porque o acesso foi retirado no Google (o aviso da Agenda e da tela do Google). */
export const pararamSozinhas = (versao: number): boolean => !!lerNaVersao<boolean>(PAROU, versao);
export const esquecerQuePararam = (): void => esquecerDaSessao(PAROU);

const DESLIGADA_NO_SERVIDOR = ['GOOGLE_AGENDA_OUTRAS_DESLIGADAS', 'GOOGLE_AGENDA_OUTRAS_REVOGADO', 'GOOGLE_AGENDA_OUTRAS_SEM_CONEXAO', 'GOOGLE_AGENDA_OUTRAS_INDISPONIVEL'];

/** Toda leitura das outras agendas passa por aqui: se o servidor diz que a opção já não vale, ela sai daqui também (e ninguém insiste). */
export async function conferindoOutras<T>(pedido: Promise<T>): Promise<T> {
  try {
    return await pedido;
  } catch (e: unknown) {
    const codigo = codigoApi(e);
    if (codigo && DESLIGADA_NO_SERVIDOR.includes(codigo)) {
      marcarOutras(false);
      if (codigo === 'GOOGLE_AGENDA_OUTRAS_REVOGADO') gravarNaSessao(PAROU, true);
    }
    throw e;
  }
}

type Periodo = { de: string; ate: string };

/** A chave e a busca de um período; `versao` (`useVersaoDaSessao`) entra só para o desenho reler a geração. */
export function eventosDoPeriodo({ de, ate }: Periodo, _versao: number): readonly [chave: string, buscar: () => Promise<EventosDoGoogle>] {
  const minha = geracao;
  return [`${EVENTOS}${minha}:${de}:${ate}`, async () => {
    const eventos = await conferindoOutras(listarEventosDoGoogle({ de, ate }));
    if (minha !== geracao) throw new Error('As outras agendas mudaram durante a leitura.');
    return eventos;
  }];
}

/**
 * As páginas da Lista não esperam o Google: a busca corre por trás e, se falhar, o período fica como incompleto (o aviso da tela
 * oferece tentar de novo).
 */
export function trazerPorTras([chave, buscar]: ReturnType<typeof eventosDoPeriodo>): void {
  if (idadeNaSessao(chave) < VALIDADE_COMUM) return;
  const minha = geracao;
  buscarNaRede(chave, buscar).catch(() => { if (minha === geracao) gravarNaSessao(chave, { eventos: [], incompleto: true } satisfies EventosDoGoogle); });
}

/** Algum período guardado veio com buraco (na Lista há vários abertos). */
export const algumIncompleto = (versao: number): boolean => chavesDaSessao(EVENTOS).some((c) => lerNaVersao<EventosDoGoogle>(c, versao)?.incompleto);

// ---- Foi ao Google ligar a opção e pode voltar sem resposta ----

/** Só diz que a pessoa saiu para autorizar: nada do Google nem do pedido. */
const chaveDaIda = (usuarioId: string) => `treinos:${usuarioId}:googleOutrasEmAndamento`;

/** Aparelho sem armazenamento: a ida continua; só o aviso de quem voltou sem terminar se perde. */
export const marcarIda = (usuarioId: string): Promise<void> => AsyncStorage.setItem(chaveDaIda(usuarioId), '1').catch(() => undefined);

/** Lê e apaga: o aviso aparece uma vez. */
export async function tirarIda(usuarioId: string): Promise<boolean> {
  try {
    const havia = (await AsyncStorage.getItem(chaveDaIda(usuarioId))) !== null;
    if (havia) await AsyncStorage.removeItem(chaveDaIda(usuarioId));
    return havia;
  } catch {
    return false;
  }
}
