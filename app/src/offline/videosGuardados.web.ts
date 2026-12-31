import { videosASair } from '../dominio/videoDoExercicio';
import { midiaSoNaAba } from './arquivoDeMidia.web';
import { transacionar } from './bancoDoNavegador';

/**
 * Cópia dos vídeos dos exercícios que o aluno já abriu, para tocarem sem internet. Banco próprio: a conciliação da mídia do
 * treino (`arquivoDeMidia.web`) apaga do banco dela tudo o que não está na fila. A chave é dono + `videoId`, que muda a
 * cada envio. Até 100 MB por aparelho; o usado há mais tempo sai primeiro. Falha aqui nunca impede o vídeo de tocar.
 */
interface Guardado { usuarioId: string; videoId: string; tamanho: number; usadoEm: number; blob: Blob }

/** Quem já saiu nesta aba: um download em andamento não pode regravar depois da limpeza. */
const encerrados = new Set<string>();
/** Rede ruim: passado isto o vídeo toca direto do endereço, sem cópia. */
const ESPERA_DO_DOWNLOAD_MS = 20_000;

const chave = (usuarioId: string, videoId: string) => `${usuarioId}|${videoId}`;
const noDeposito = <T>(modo: IDBTransactionMode, usar: (deposito: IDBObjectStore) => IDBRequest<T> | void) =>
  transacionar('treinos-videos', 'videos', modo, usar);

const apagarOnde = (sai: (g: Guardado) => boolean): Promise<void> => noDeposito('readwrite', (deposito) => {
  const pedido = deposito.openCursor();
  pedido.onsuccess = () => {
    const cursor = pedido.result;
    if (!cursor) return;
    if (sai(cursor.value as Guardado)) cursor.delete();
    cursor.continue();
  };
}).then(() => undefined, () => undefined);

export async function lerVideoGuardado(usuarioId: string, videoId: string): Promise<Blob | null> {
  const guardado = await noDeposito<Guardado>('readonly', (d) => d.get(chave(usuarioId, videoId))).catch(() => undefined);
  if (!guardado) return null;
  void noDeposito('readwrite', (d) => {
    if (!encerrados.has(usuarioId)) d.put({ ...guardado, usadoEm: Date.now() }, chave(usuarioId, videoId));
  }).catch(() => undefined);
  return guardado.blob;
}

/**
 * Baixa do bucket (sem token nem cookie nossos) e guarda. `null` = o bucket não deixa ler por `fetch` (sem o GET no CORS)
 * ou a rede falhou: quem chama toca pelo endereço.
 */
export async function baixarEGuardarVideo(usuarioId: string, videoId: string, url: string): Promise<Blob | null> {
  // Dentro do `then`: em navegador sem `AbortSignal.timeout`, a falha também vira `null`.
  const blob = await Promise.resolve()
    .then(() => fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(ESPERA_DO_DOWNLOAD_MS) }))
    .then((r) => (r.ok ? r.blob() : null)).catch(() => null);
  if (!blob?.size) return null;
  // Computador compartilhado: como a foto e o vídeo do treino, nada vai ao disco.
  if (!(await midiaSoNaAba())) void guardar({ usuarioId, videoId, tamanho: blob.size, usadoEm: Date.now(), blob });
  return blob;
}

const guardar = (novo: Guardado): Promise<void> => noDeposito('readwrite', (deposito) => {
  const todos = deposito.getAll() as IDBRequest<Guardado[]>;
  todos.onsuccess = () => {
    if (encerrados.has(novo.usuarioId)) return;
    const outros = todos.result.filter((g) => g.videoId !== novo.videoId || g.usuarioId !== novo.usuarioId);
    const saem = new Set(videosASair(outros, novo.tamanho));
    for (const g of outros) if (saem.has(g.videoId)) deposito.delete(chave(g.usuarioId, g.videoId));
    deposito.put(novo, chave(novo.usuarioId, novo.videoId));
  };
}).then(() => undefined, () => undefined);

/** Com a lista nova do servidor: libera a gravação de quem entrou e apaga o vídeo trocado, removido ou fora do plano. */
export async function conciliarVideosGuardados(usuarioId: string, emUso: readonly string[]): Promise<void> {
  encerrados.delete(usuarioId);
  const vivos = new Set(emUso);
  await apagarOnde((g) => g.usuarioId === usuarioId && !vivos.has(g.videoId));
}

export async function apagarVideosGuardados(usuarioId: string): Promise<void> {
  encerrados.add(usuarioId);
  await apagarOnde((g) => g.usuarioId === usuarioId);
}
