/**
 * Mídia do treino (D6): fotos (JPEG ≤ 1 MB, até 4) e um vídeo curto (≤ 30 s, ≤ 25 MB, mp4/mov) anexados à sessão
 * concluída. Regras puras da fila local: limites conferidos no aparelho (o servidor confere de novo), espera entre
 * tentativas e o que cada falha significa. Só a regra: o envio mora em `offline/`.
 */

export type TipoDeMidia = 'FOTO' | 'VIDEO';
export type EstadoDaMidia = 'aguardando' | 'enviando' | 'enviada' | 'falhou';

/** Uma mídia na fila local; `id` nasce no aparelho (UUID) e torna o reenvio idempotente. */
export interface MidiaPendente {
  id: string;
  /** Id (do aparelho) da sessão concluída a que pertence: só é enviada depois de o servidor aceitá-la. */
  sessaoConcluidaId: string;
  tipo: TipoDeMidia;
  uriLocal: string;
  /** Bytes. */
  tamanho: number;
  duracaoSegundos: number | null;
  estado: EstadoDaMidia;
  tentativas: number;
  /** Antes deste instante (ISO) o item não é tentado; nulo = já. */
  proximaTentativaEm: string | null;
  /** Texto fixo para a tela (nunca o do servidor): por que está falhando ou esperando. */
  motivo: string | null;
  criadaEm: string;
}

/** Tipado `number` (não o literal 4) para quem compara com outro número (singular/plural) não esbarrar no tipo. */
export const FOTOS_MAXIMAS_POR_TREINO: number = 4;
export const FOTO_BYTES_MAXIMOS = 1_048_576;
export const VIDEO_BYTES_MAXIMOS = 25 * 1_048_576;
export const VIDEO_SEGUNDOS_MAXIMOS = 30;
/** Tentativas com erro de rede ou de bucket antes de marcar `falhou` (o aluno ainda pode "Reenviar"). */
export const TENTATIVAS_MAXIMAS = 8;

/** Espera depois da n-ésima falha repetível: 30 s, 2 min, 10 min, 30 min, 2 h (e fica em 2 h). */
export const ESPERAS_DA_MIDIA_MS = [30_000, 120_000, 600_000, 1_800_000, 7_200_000];
/** Espera quando a rota nova ainda não existe no servidor (404/405/501/503): não conta como tentativa. */
export const ESPERA_ROTA_NOVA_MS = 1_800_000;

export const MOTIVO_AGUARDANDO_SERVIDOR = 'Aguardando o servidor.';
export const MOTIVO_FALHOU = 'Não foi possível enviar. Toque para tentar de novo.';
export const MOTIVO_RECUSADA = 'O arquivo foi recusado pelo servidor.';
export const MOTIVO_SEM_ARQUIVO = 'O arquivo não está mais neste aparelho.';

export const esperaDaMidia = (tentativas: number): number => ESPERAS_DA_MIDIA_MS[Math.min(Math.max(tentativas, 1), ESPERAS_DA_MIDIA_MS.length) - 1];

export interface EntradaDeMidia {
  tipo: TipoDeMidia;
  tamanho: number;
  duracaoSegundos?: number | null;
}

/** Conferência antes de entrar na fila; `fotosJaNoTreino`/`videoJaNoTreino` contam as que já estão (não removidas). */
export function validarMidia(m: EntradaDeMidia, jaNoTreino: { fotos: number; video: boolean }): string | null {
  if (!Number.isFinite(m.tamanho) || m.tamanho <= 0) return 'Arquivo vazio.';
  if (m.tipo === 'FOTO') {
    if (m.tamanho > FOTO_BYTES_MAXIMOS) return 'A foto pode ter até 1 MB.';
    if (jaNoTreino.fotos >= FOTOS_MAXIMAS_POR_TREINO) return `Até ${FOTOS_MAXIMAS_POR_TREINO} fotos por treino.`;
    return null;
  }
  if (m.tamanho > VIDEO_BYTES_MAXIMOS) return 'O vídeo pode ter até 25 MB.';
  if (m.duracaoSegundos == null || !(m.duracaoSegundos > 0)) return 'Não deu para saber a duração do vídeo.';
  if (m.duracaoSegundos > VIDEO_SEGUNDOS_MAXIMOS) return `O vídeo pode ter até ${VIDEO_SEGUNDOS_MAXIMOS} segundos.`;
  if (jaNoTreino.video) return 'Só um vídeo por treino.';
  return null;
}

/** `video/quicktime` para `.mov`, `video/mp4` para o resto (o servidor confere o `ftyp`). */
export const contentTypeDoVideo = (uri: string): string => (/\.mov(\?|$)/i.test(uri) ? 'video/quicktime' : 'video/mp4');

/** O endereço de envio do bucket: https, ou http só em máquina local (o MinIO do desenvolvimento). Nada do nosso token vai nele. */
export function urlDeEnvioValida(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '10.0.2.2'].includes(u.hostname));
  } catch {
    return false;
  }
}

/** O que a fila faz com uma falha de envio. */
export type DestinoDaFalha =
  /** Rota nova ainda não existe: volta a aguardar, espera maior, sem contar tentativa. */
  | { tipo: 'rotaNova' }
  /** Sem rede, servidor ou bucket fora, limite: volta a aguardar com espera crescente; esgotadas as tentativas, `falhou`. */
  | { tipo: 'repetir' }
  /** O servidor recusou o arquivo (4xx de validação) ou o arquivo sumiu: `falhou` já. */
  | { tipo: 'falhou'; motivo: string };

/** `status`: HTTP do servidor (0 = sem conexão; `null` = falha local ou do bucket). `permanente`: erro local sem remédio (arquivo sumiu). */
export function destinoDaFalha(f: { status: number | null; semConexao?: boolean; permanente?: boolean; motivo?: string }): DestinoDaFalha {
  if (f.permanente) return { tipo: 'falhou', motivo: f.motivo ?? MOTIVO_SEM_ARQUIVO };
  if (f.semConexao || f.status === null || f.status === 0) return { tipo: 'repetir' };
  if ([404, 405, 501, 503].includes(f.status)) return { tipo: 'rotaNova' };
  if (f.status === 401 || f.status === 408 || f.status === 429 || f.status >= 500) return { tipo: 'repetir' };
  return { tipo: 'falhou', motivo: MOTIVO_RECUSADA };
}

/** O que dizer no lugar da mídia que o servidor já não tem (404): o aluno pode apagar com a tela do treinador aberta. */
export const FOTO_INDISPONIVEL = 'Foto indisponível';
/** Na miniatura pequena (até 72 px) a frase quebra no meio da palavra. */
export const SEM_FOTO = 'Sem foto';
export const VIDEO_INDISPONIVEL = 'Este vídeo não está mais disponível.';

/**
 * O que o aluno pode apagar do treino salvo: o que o servidor lista, na ordem, menos o que a fila do aparelho ainda está
 * mandando (`aguardando` e `enviando`). O item `falhou` que o servidor tem aparece: a resposta do envio se perdeu.
 */
export function midiasEnviadas<T extends { id: string; tipo: TipoDeMidia; ordem: number }>(
  doServidor: readonly T[],
  fila: readonly Pick<MidiaPendente, 'id' | 'estado'>[],
): (T & { nome: string })[] {
  const naFila = new Set(fila.filter((m) => m.estado === 'aguardando' || m.estado === 'enviando').map((m) => m.id));
  let fotos = 0;
  return doServidor
    .filter((m) => !naFila.has(m.id))
    .sort((a, b) => a.ordem - b.ordem)
    .map((m) => ({ ...m, nome: m.tipo === 'FOTO' ? `Foto ${++fotos}` : 'Vídeo' }));
}
