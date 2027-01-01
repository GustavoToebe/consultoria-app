import { Paths } from 'expo-file-system';

import { apagarVideoCortado } from '../../modules/cortar-video';
import type { Desafio } from '../api/comunidadeTipos';
import { rascunhoVazio, retratoDoDesafio } from '../dominio/campeonatoDeMarca';
import type { MidiaEscolhida } from '../dominio/salvarTreino';
import { novoUid } from '../dominio/uid';
import { apagarMidiaLocal } from './arquivoDeMidia';
import { apagarDoDeposito, gravarNoDeposito, lerDoDeposito } from './depositoDeRascunhos';

/** O que o aluno preencheu e ainda não enviou. O `id` nasce aqui e se repete ao tentar de novo: a mesma tentativa nunca conta duas vezes. */
export interface RascunhoDaTentativa { id: string; cargaKg: number | null; repeticoes: number | null; video: MidiaEscolhida | null }

/**
 * Rascunho da tentativa do campeonato: a memória é o que a tela lê, e o aparelho (`depositoDeRascunhos`) o guarda para
 * sobreviver a fechar o app. Por usuário: outra conta no mesmo navegador nunca o vê. Sai no envio, no "Descartar", ao sair
 * do campeonato e no "Sair". O vídeo da galeria e o do servidor nunca são apagados.
 */
const rascunhos = new Map<string, RascunhoDaTentativa>();
export const chaveDaTentativa = (usuarioId: string, desafioId: string) => `${usuarioId}|${desafioId}`;
export const lerRascunho = (chave: string): RascunhoDaTentativa => rascunhos.get(chave) ?? { id: novoUid(), cargaKg: null, repeticoes: null, video: null };

/** Quem já saiu nesta aba: um formulário ainda na tela não regrava depois da limpeza. */
const encerrados = new Set<string>();
// Gravar e apagar em ordem: um apagar nunca é desfeito por uma gravação pedida antes dele.
let fila: Promise<unknown> = Promise.resolve();
const naFila = (operacao: () => Promise<void>): Promise<void> => {
  const feita = fila.then(operacao).catch(() => undefined);
  fila = feita;
  return feita;
};

export function guardarRascunho(usuarioId: string, desafio: Desafio, r: RascunhoDaTentativa): void {
  if (encerrados.has(usuarioId)) return;
  rascunhos.set(chaveDaTentativa(usuarioId, desafio.id), r);
  const { video } = r;
  void naFila(() => (rascunhoVazio(r) ? apagarDoDeposito(usuarioId, desafio.id) : gravarNoDeposito({
    usuarioId, desafioId: desafio.id, id: r.id, cargaKg: r.cargaKg, repeticoes: r.repeticoes, desafio: retratoDoDesafio(desafio),
    video: video && { id: video.id, tipo: video.tipo, tamanho: video.tamanho, duracaoSegundos: video.duracaoSegundos, arquivo: video.arquivo },
  })));
}

/** Traz do aparelho para a memória (sem passar por cima do que já está nela) e devolve os campeonatos que têm rascunho. */
export async function carregarRascunhos(usuarioId: string): Promise<Desafio[]> {
  encerrados.delete(usuarioId);
  await fila;
  const guardados = await lerDoDeposito(usuarioId).catch(() => []);
  for (const { desafioId, id, cargaKg, repeticoes, video } of guardados) {
    const chave = chaveDaTentativa(usuarioId, desafioId);
    if (rascunhos.has(chave)) continue;
    rascunhos.set(chave, { id, cargaKg, repeticoes, video: video?.arquivo ? { ...video, uri: URL.createObjectURL(video.arquivo) } : null });
  }
  return guardados.map((g) => g.desafio);
}

export const temRascunho = (chave: string): boolean => {
  const r = rascunhos.get(chave);
  return !!r && !rascunhoVazio(r);
};

/** No celular o seletor e o corte deixam uma cópia no cache do app: sai quando o vídeo é enviado, trocado, apagado ou recusado. O da galeria nunca é tocado. */
export function soltarVideo(video: MidiaEscolhida | null): void {
  if (!video || video.arquivo) return;
  void apagarVideoCortado(video.uri);
  if (video.uri.startsWith(Paths.cache.uri)) apagarMidiaLocal(video.uri);
}

export function esquecerRascunho(usuarioId: string, desafioId: string): Promise<void> {
  const chave = chaveDaTentativa(usuarioId, desafioId);
  soltarVideo(rascunhos.get(chave)?.video ?? null);
  rascunhos.delete(chave);
  return naFila(() => apagarDoDeposito(usuarioId, desafioId));
}

/** "Sair", sessão recusada e conta excluída: tudo do usuário, na memória e no aparelho. */
export function apagarRascunhosDeTentativa(usuarioId: string): Promise<void> {
  encerrados.add(usuarioId);
  for (const [chave, r] of rascunhos) {
    if (!chave.startsWith(`${usuarioId}|`)) continue;
    soltarVideo(r.video);
    rascunhos.delete(chave);
  }
  return naFila(() => apagarDoDeposito(usuarioId));
}
