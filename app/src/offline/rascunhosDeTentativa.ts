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
 * do campeonato, em toda saída da conta, quando o campeonato some da lista e depois de `DIAS_FILA_RETIDA`. O vídeo da
 * galeria e o do servidor nunca são apagados.
 */
const rascunhos = new Map<string, RascunhoDaTentativa>();
export const chaveDaTentativa = (usuarioId: string, desafioId: string) => `${usuarioId}|${desafioId}`;
export const lerRascunho = (chave: string): RascunhoDaTentativa => rascunhos.get(chave) ?? { id: novoUid(), cargaKg: null, repeticoes: null, video: null };

/** Quem já saiu nesta aba: um formulário ainda na tela não regrava depois da limpeza. */
const encerrados = new Set<string>();
// Gravar, ler e apagar em ordem: um apagar nunca é desfeito pelo que foi pedido antes dele. Quem chama vê a falha.
let fila: Promise<unknown> = Promise.resolve();
const naFila = <T>(operacao: () => Promise<T>): Promise<T> => {
  const feita = fila.then(operacao);
  fila = feita.catch(() => undefined);
  return feita;
};

export function guardarRascunho(usuarioId: string, desafio: Desafio, r: RascunhoDaTentativa): void {
  if (encerrados.has(usuarioId)) return;
  const chave = chaveDaTentativa(usuarioId, desafio.id);
  rascunhos.set(chave, r);
  const { video } = r;
  // Falha ao gravar não atrapalha: o rascunho segue na memória.
  naFila(async () => {
    // Na vez dele, só o mais recente do campeonato vai ao disco; o de quem saiu ou o já esquecido, não.
    if (encerrados.has(usuarioId) || rascunhos.get(chave) !== r) return;
    await (rascunhoVazio(r) ? apagarDoDeposito(usuarioId, desafio.id) : gravarNoDeposito({
      usuarioId, desafioId: desafio.id, id: r.id, cargaKg: r.cargaKg, repeticoes: r.repeticoes, desafio: retratoDoDesafio(desafio), guardadoEm: Date.now(),
      video: video && { id: video.id, tipo: video.tipo, tamanho: video.tamanho, duracaoSegundos: video.duracaoSegundos, arquivo: video.arquivo },
    }));
  }).catch(() => undefined);
}

/** Traz do aparelho para a memória (sem passar por cima do que já está nela) e devolve os campeonatos que têm rascunho. */
export function carregarRascunhos(usuarioId: string): Promise<Desafio[]> {
  encerrados.delete(usuarioId);
  return naFila(async () => {
    const guardados = await lerDoDeposito(usuarioId).catch(() => []);
    // "Sair" pedido com a leitura no ar: nada volta.
    if (encerrados.has(usuarioId)) return [];
    for (const { desafioId, id, cargaKg, repeticoes, video } of guardados) {
      const chave = chaveDaTentativa(usuarioId, desafioId);
      if (rascunhos.has(chave)) continue;
      rascunhos.set(chave, { id, cargaKg, repeticoes, video: video?.arquivo ? { ...video, uri: URL.createObjectURL(video.arquivo) } : null });
    }
    return guardados.map((g) => g.desafio);
  });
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

function tirarDaMemoria(chave: string): void {
  soltarVideo(rascunhos.get(chave)?.video ?? null);
  rascunhos.delete(chave);
}

/** Rejeita quando não apaga do aparelho, e aí o rascunho continua na tela. */
export function esquecerRascunho(usuarioId: string, desafioId: string): Promise<void> {
  return naFila(async () => {
    await apagarDoDeposito(usuarioId, desafioId);
    tirarDaMemoria(chaveDaTentativa(usuarioId, desafioId));
  });
}

/** Já chegou ao servidor: sai da memória mesmo que o aparelho não apague, senão a próxima tentativa iria com o mesmo id e daria "Marca enviada" à toa. */
export function esquecerEnviado(usuarioId: string, desafioId: string): Promise<void> {
  return naFila(async () => {
    try { await apagarDoDeposito(usuarioId, desafioId); } finally { tirarDaMemoria(chaveDaTentativa(usuarioId, desafioId)); }
  });
}

/** A lista do servidor chegou: o rascunho de campeonato que saiu dela não fica no aparelho. */
export async function conciliarRascunhos(usuarioId: string, naLista: readonly string[]): Promise<void> {
  const prefixo = chaveDaTentativa(usuarioId, '');
  const vivos = new Set(naLista.map((id) => chaveDaTentativa(usuarioId, id)));
  for (const chave of [...rascunhos.keys()]) {
    if (chave.startsWith(prefixo) && !vivos.has(chave)) await esquecerRascunho(usuarioId, chave.slice(prefixo.length));
  }
}

/** Toda saída da conta: tudo do usuário, no aparelho e na memória. Rejeita quando não apaga. */
export async function apagarRascunhosDeTentativa(usuarioId: string): Promise<void> {
  encerrados.add(usuarioId);
  try {
    await naFila(async () => {
      await apagarDoDeposito(usuarioId);
      for (const chave of [...rascunhos.keys()]) if (chave.startsWith(chaveDaTentativa(usuarioId, ''))) tirarDaMemoria(chave);
    });
  } catch (erro) {
    encerrados.delete(usuarioId);
    throw erro;
  }
}

/** "Sair e apagar" que falhou: a pessoa continua na conta e o que preencher volta a ser guardado. */
export const reabilitarRascunhos = (usuarioId: string): void => void encerrados.delete(usuarioId);
