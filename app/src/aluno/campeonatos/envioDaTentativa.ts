import { Paths } from 'expo-file-system';

import { confirmarTentativa, iniciarEnvioDaTentativa } from '../../api/comunidade';
import { comoDono } from '../../api/dono';
import type { MidiaEscolhida } from '../../dominio/salvarTreino';
import { novoUid } from '../../dominio/uid';
import { apagarMidiaLocal, guardarSoNaAba } from '../../offline/arquivoDeMidia';
import { ErroDeMidia } from '../../offline/enviadorDeMidias';
import { enviarVideoCurto } from '../../offline/enviarMidia';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { apagarVideoCortado } from '../../../modules/cortar-video';

/** O que o aluno preencheu e ainda não enviou. O `id` nasce aqui e se repete ao tentar de novo: a mesma tentativa nunca conta duas vezes. */
export interface RascunhoDaTentativa { id: string; cargaKg: number | null; repeticoes: number | null; video: MidiaEscolhida | null }

/**
 * Só em memória, como o do "Salvar treino": fechar a folha ou trocar de aba não perde nada; fechar o app perde. A chave leva o usuário,
 * então outra conta no mesmo navegador nunca o vê.
 */
const rascunhos = new Map<string, RascunhoDaTentativa>();
export const chaveDaTentativa = (usuarioId: string, desafioId: string) => `${usuarioId}|${desafioId}`;
export const lerRascunho = (chave: string): RascunhoDaTentativa => rascunhos.get(chave) ?? { id: novoUid(), cargaKg: null, repeticoes: null, video: null };
export const guardarRascunho = (chave: string, r: RascunhoDaTentativa): void => void rascunhos.set(chave, r);

/** No celular o seletor e o corte deixam uma cópia no cache do app: sai quando o vídeo é enviado, trocado, apagado ou recusado. O da galeria nunca é tocado. */
export function soltarVideo(video: MidiaEscolhida | null): void {
  if (!video || video.arquivo) return;
  void apagarVideoCortado(video.uri);
  if (video.uri.startsWith(Paths.cache.uri)) apagarMidiaLocal(video.uri);
}
export function esquecerRascunho(chave: string): void {
  soltarVideo(rascunhos.get(chave)?.video ?? null);
  rascunhos.delete(chave);
}

const emVoo = new Map<string, Promise<void>>();

/**
 * Manda a tentativa: pede o endereço, sobe o vídeo direto ao bucket (a peça do vídeo do treino) e confirma. Terminou = o servidor pôs na
 * fila, e o rascunho some; falhou = o rascunho fica. Chamar de novo durante o envio espera o mesmo.
 */
export function enviarTentativa(usuarioId: string, desafioId: string, r: RascunhoDaTentativa): Promise<void> {
  const chave = chaveDaTentativa(usuarioId, desafioId);
  const andamento = emVoo.get(chave) ?? enviar(usuarioId, desafioId, r).finally(() => emVoo.delete(chave));
  emVoo.set(chave, andamento);
  return andamento;
}

/** O envio continua se a pessoa troca de aba; quem volta à tela o encontra por aqui. */
export const enviandoAgora = (chave: string): boolean => emVoo.has(chave);

async function enviar(usuarioId: string, desafioId: string, { id, cargaKg, repeticoes, video }: RascunhoDaTentativa): Promise<void> {
  if (!video || repeticoes === null) return;
  // Na web o arquivo escolhido precisa estar na memória de onde o envio o lê; no celular ele é lido do disco, sem cópia.
  if (video.arquivo) guardarSoNaAba(video.uri, video.arquivo);
  try {
    await enviarVideoCurto({ uriLocal: video.uri, tamanho: video.tamanho, duracaoSegundos: Math.max(1, Math.round(video.duracaoSegundos ?? 0)) },
      (pedido) => comoDono(usuarioId, () => iniciarEnvioDaTentativa(desafioId, id, { cargaKg: cargaKg ?? 0, repeticoes, video: pedido })));
    await comoDono(usuarioId, () => confirmarTentativa(desafioId, id));
  } catch (erro) {
    // A confirmação chegou e a resposta se perdeu: já está na fila.
    if (codigoApi(erro) !== 'TENTATIVA_JA_ENVIADA') throw erro;
  }
  if (video.arquivo) apagarMidiaLocal(video.uri);
  esquecerRascunho(chaveDaTentativa(usuarioId, desafioId));
}

/** Falha do envio em palavras: a da API ou do arquivo como veio; queda de conexão ou do armazenamento diz que nada se perdeu. */
export const textoDaFalhaDoEnvio = (erro: unknown): string =>
  erro instanceof ErroDeMidia || codigoApi(erro) ? (erro instanceof ErroDeMidia ? erro.message : textoDoErro(erro))
    : 'O vídeo não chegou ao servidor. O que você preencheu continua aqui: tente de novo antes do fim do prazo.';
