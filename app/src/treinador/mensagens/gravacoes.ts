import type { MensagemDaConversa } from '../../api/tipos';
import { VozRecusada } from '../../dominio/gravacaoDeVoz';
import { novoUid } from '../../dominio/uid';
import { prepararVoz } from '../../servicos/gravadorDeVoz';
import { aoConfirmarNaSessao, esquecerDaSessao, gravarNaSessao, lerDaSessao, lerNaVersao, marcaDaSessao, useVersaoDaSessao } from '../../ui/cacheDaSessao';
import { enviarArquivo, textoDaFalhaDoEnvio } from './envioDeArquivo';

/**
 * A gravação que ainda não foi enviada, uma por conversa, só na memória da sessão (como o rascunho): fechar a conversa ou falhar o
 * envio não a perde; sair da conta ou recarregar a página apaga.
 */
export interface Gravacao {
  /** Nasce com a gravação: tentar de novo nunca manda duas vezes. */
  idDoAparelho: string;
  bruto: Blob;
  segundos: number;
  /** Já no formato do WhatsApp: a nova tentativa sobe exatamente os mesmos bytes. */
  pronto?: Blob;
  enviando: boolean;
  erro: string | null;
}

const chave = (conversaId: string) => `mensagens:gravacao:${conversaId}`;

export const useGravacao = (conversaId: string): Gravacao | undefined => lerNaVersao<Gravacao>(chave(conversaId), useVersaoDaSessao());

export const novaGravacao = (bruto: Blob, segundos: number): Gravacao => ({ idDoAparelho: novoUid(), bruto, segundos, enviando: false, erro: null });
export const guardarGravacao = (conversaId: string, g: Gravacao): void => gravarNaSessao(chave(conversaId), g);
export const descartarGravacao = (conversaId: string): void => esquecerDaSessao(chave(conversaId));

export type FimDaVoz = { mensagem: MensagemDaConversa } | { recusa: unknown };

/** Prepara, sobe e conclui. Enviada, sai da memória; com erro, fica com o motivo para tentar de novo. */
export async function enviarGravacao(conversaId: string, aoTerminar: (fim: FimDaVoz) => void): Promise<void> {
  const g = lerDaSessao<Gravacao>(chave(conversaId));
  if (!g || g.enviando) return;
  const mudar = aoConfirmarNaSessao((parte: Partial<Gravacao>) => {
    const atual = lerDaSessao<Gravacao>(chave(conversaId));
    if (atual?.idDoAparelho === g.idDoAparelho) guardarGravacao(conversaId, { ...atual, ...parte });
  });
  const mesmaSessao = marcaDaSessao();
  mudar({ enviando: true, erro: null });
  try {
    const pronto = g.pronto ?? (await prepararVoz(g.bruto));
    // Saiu da conta enquanto preparava: o envio sairia com o token de quem entrou depois.
    if (!mesmaSessao()) return;
    mudar({ pronto });
    const mensagem = await enviarArquivo(conversaId, { idDoAparelho: g.idDoAparelho, uri: '', arquivo: pronto, bytes: pronto.size, mime: 'audio/ogg', nome: 'mensagem-de-voz.ogg' });
    if (!mesmaSessao()) return;
    if (lerDaSessao<Gravacao>(chave(conversaId))?.idDoAparelho === g.idDoAparelho) descartarGravacao(conversaId);
    aoTerminar({ mensagem });
  } catch (e) {
    mudar({ enviando: false, erro: e instanceof VozRecusada ? e.message : textoDaFalhaDoEnvio(e) });
    if (mesmaSessao()) aoTerminar({ recusa: e });
  }
}
