import type { Atualizacao } from '../api/tipos';
import { podeResponderAtualizacao } from './atualizacao';
import { dataCurta } from './formatos';

/**
 * Por que a atualização preenchida ainda não chegou ao treinador. `CAMPOS`: falta ou está errada alguma resposta;
 * `SEM_INTERNET`: nem saiu do aparelho; `SEM_RESPOSTA`: saiu e a resposta não voltou (pode ter chegado: reenviar é
 * idempotente na API); `RECUSADA`: o servidor recusou (o texto dele vai em `mensagem`); `RASCUNHO`: abriu a tela e há
 * respostas guardadas de antes, sem envio.
 */
export type MotivoNaoEnviada = 'CAMPOS' | 'SEM_INTERNET' | 'SEM_RESPOSTA' | 'RECUSADA' | 'RASCUNHO';
export interface NaoEnviada { motivo: MotivoNaoEnviada; mensagem?: string }

const NAO_FOI = 'Sua atualização ainda não foi enviada';
const SALVAS = 'Suas respostas estão salvas neste aparelho.';

/** O aviso que fica no alto do formulário até o envio dar certo (o aviso que some em 4 s passava por "enviado"). */
export function avisoDeNaoEnviada({ motivo, mensagem }: NaoEnviada): { titulo: string; texto: string; tentarDeNovo: boolean } {
  switch (motivo) {
    case 'CAMPOS': return { titulo: NAO_FOI, texto: mensagem ?? 'Confira os campos indicados e toque em Enviar atualização.', tentarDeNovo: false };
    case 'SEM_INTERNET': return { titulo: NAO_FOI, texto: `Sem internet ou conexão fraca. ${SALVAS} Quando conectar, tente de novo.`, tentarDeNovo: true };
    case 'SEM_RESPOSTA': return { titulo: 'Não deu para confirmar o envio', texto: `A conexão falhou. ${SALVAS} Tente de novo: ela não será enviada duas vezes.`, tentarDeNovo: true };
    case 'RECUSADA': return { titulo: NAO_FOI, texto: `${mensagem ?? 'Não foi possível enviar.'} ${SALVAS}`, tentarDeNovo: true };
    case 'RASCUNHO': return { titulo: NAO_FOI, texto: `${SALVAS} Confira e toque em Enviar atualização, no fim da página.`, tentarDeNovo: false };
  }
}

/** Há resposta ou foto guardada: o aluno começou a responder (ou respondeu tudo) e o envio não aconteceu. */
export function rascunhoTemRespostas(rascunho: { respostas: Record<string, unknown>; fotosLocais?: Record<string, string[]> } | null | undefined): boolean {
  if (!rascunho) return false;
  const preenchida = (v: unknown) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);
  return Object.values(rascunho.respostas).some(preenchida) || Object.values(rascunho.fotosLocais ?? {}).some((nomes) => nomes.length > 0);
}

/** Depois de enviar uma: a próxima que o aluno já pode responder (a pasta pode ter duas em aberto), ou nada. */
export function outraParaEnviar(enviada: Pick<Atualizacao, 'id'>, vigente: Atualizacao | null, hoje: string): { dia: string } | null {
  if (!vigente?.id || vigente.id === enviada.id || !vigente.dataAtualizacao || !podeResponderAtualizacao(vigente, hoje)) return null;
  return { dia: dataCurta(vigente.dataAtualizacao) };
}
