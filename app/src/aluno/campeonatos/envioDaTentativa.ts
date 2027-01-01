import { confirmarTentativa, iniciarEnvioDaTentativa } from '../../api/comunidade';
import { comoDono } from '../../api/dono';
import { apagarMidiaLocal, guardarSoNaAba } from '../../offline/arquivoDeMidia';
import { ErroDeMidia } from '../../offline/enviadorDeMidias';
import { enviarVideoCurto } from '../../offline/enviarMidia';
import { chaveDaTentativa, esquecerRascunho, type RascunhoDaTentativa } from '../../offline/rascunhosDeTentativa';
import { codigoApi, textoDoErro } from '../../ui/erros';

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
  // Já chegou: falha ao apagar do aparelho não é falha do envio (a lista seguinte tenta de novo).
  await esquecerRascunho(usuarioId, desafioId).catch(() => undefined);
}

/** Falha do envio em palavras: a da API ou do arquivo como veio; queda de conexão ou do armazenamento diz que nada se perdeu. */
export const textoDaFalhaDoEnvio = (erro: unknown): string =>
  erro instanceof ErroDeMidia || codigoApi(erro) ? (erro instanceof ErroDeMidia ? erro.message : textoDoErro(erro))
    : 'O vídeo não chegou ao servidor. O que você preencheu continua aqui: tente de novo antes do fim do prazo.';
