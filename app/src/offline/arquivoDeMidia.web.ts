import type { TipoDeMidia } from '../dominio/midiaDoTreino';
import { ocupadoAte, registrarOcupacao } from '../plataforma/ocupado';
import { asyncStorage } from './armazenamento';
import { DIAS_FILA_RETIDA } from './repositorioLocal';

/**
 * Web: a mídia do treino ainda não enviada fica no IndexedDB (banco `treinos-midias`), para sobreviver a recarregar a
 * página; a chave é o `blob:` que a fila guarda e cada registro leva o dono. A memória é a cópia da aba aberta. Sai
 * depois de enviada ou removida, na exclusão da conta, no acesso retirado, quando sobra sem item na fila e, de qualquer
 * usuário, depois de `DIAS_FILA_RETIDA` dias (com fila retida, quando ela vence). Sem IndexedDB ou sem espaço, vale só a memória (recarregar perde). É foto de corpo:
 * nada daqui vai a log nem a `localStorage`. No computador compartilhado (app de computador) vale só a memória da aba.
 */
const BANCO = 'treinos-midias';
const DEPOSITO = 'midias';
/** Arquivo recém-gravado ainda pode não ter a linha na fila: a varredura de sobras não mexe nele. */
const FOLGA_DA_SOBRA_MS = 60_000;

interface Guardada {
  usuarioId: string;
  blob: Blob;
  guardadaEm: number;
}

/** A mesma chave que `TelaSobreEDiagnostico` grava. Lida direto: logo após ligar o modo o banco ainda está fechado. */
const CHAVE_COMPUTADOR_COMPARTILHADO = 'overtraining:desktop:computador_compartilhado';
/** Computador compartilhado: foto e vídeo não vão ao disco, só a aba que os escolheu os tem. */
export const midiaSoNaAba = async (): Promise<boolean> =>
  (await asyncStorage.ler(CHAVE_COMPUTADOR_COMPARTILHADO).catch(() => null)) === 'true';

const emMemoria = new Map<string, Blob>();
/** Arquivos que o recarregar perderia (sem IndexedDB, sem espaço ou só da aba). */
const soNaAba = new Set<string>();
registrarOcupacao(() => (soNaAba.size ? 'arquivo-so-na-memoria' : null));
/** Quem já saiu nesta aba: um "Salvar" ainda em andamento não pode regravar depois da limpeza. */
const encerrados = new Set<string>();

/** Uma transação por operação, resolvida só quando ela fecha (a falta de espaço só aparece no abort). */
function noDeposito<T>(modo: IDBTransactionMode, usar: (deposito: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const operacao = transacionar(modo, usar);
  return modo === 'readwrite' ? ocupadoAte('gravando', operacao) : operacao;
}

async function transacionar<T>(modo: IDBTransactionMode, usar: (deposito: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const banco = await new Promise<IDBDatabase>((ok, falha) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => void pedido.result.createObjectStore(DEPOSITO);
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => falha(pedido.error);
    // Banco que não responde não pode prender o "Sair": quem chama já trata a falha.
    setTimeout(() => falha(new Error('IndexedDB sem resposta')), 5000);
  });
  try {
    return await new Promise<T | undefined>((ok, falha) => {
      const transacao = banco.transaction(DEPOSITO, modo);
      const pedido = usar(transacao.objectStore(DEPOSITO));
      transacao.oncomplete = () => ok(pedido ? pedido.result : undefined);
      transacao.onabort = () => falha(transacao.error);
    });
  } finally {
    banco.close();
  }
}

const apagarOuFalhar = (sai: (uri: string, guardada: Guardada) => boolean): Promise<void> =>
  noDeposito('readwrite', (deposito) => {
    const pedido = deposito.openCursor();
    pedido.onsuccess = () => {
      const cursor = pedido.result;
      if (!cursor) return;
      if (sai(String(cursor.key), cursor.value as Guardada)) cursor.delete();
      cursor.continue();
    };
  }).then(() => undefined);

/** Falha é engolida: a próxima varredura tenta de novo. */
const apagarOnde = (sai: (uri: string, guardada: Guardada) => boolean): Promise<void> => apagarOuFalhar(sai).catch(() => undefined);

export async function guardarMidiaLocal(usuarioId: string, origemUri: string, _tipo: TipoDeMidia, arquivo?: Blob | null): Promise<string> {
  if (arquivo && (await midiaSoNaAba())) {
    guardarSoNaAba(origemUri, arquivo);
  } else if (arquivo) {
    emMemoria.set(origemUri, arquivo);
    const guardada: Guardada = { usuarioId, blob: arquivo, guardadaEm: Date.now() };
    soNaAba.add(origemUri);
    await noDeposito('readwrite', (deposito) => {
      if (!encerrados.has(usuarioId)) deposito.put(guardada, origemUri);
    }).then(() => soNaAba.delete(origemUri), () => undefined);
  }
  return origemUri;
}

/** Nada vai ao disco: envio sem fila (campeonato, o rascunho vive só na aba) e computador compartilhado. */
export function guardarSoNaAba(uri: string, arquivo: Blob): void {
  emMemoria.set(uri, arquivo);
  soNaAba.add(uri);
}

/** Traz o arquivo do IndexedDB para a memória (depois de recarregar, ou gravado por outra aba). Chame antes de ler. */
export async function carregarMidiaLocal(uri: string): Promise<void> {
  if (emMemoria.has(uri)) return;
  const guardada = await noDeposito<Guardada>('readonly', (deposito) => deposito.get(uri)).catch(() => undefined);
  if (guardada) emMemoria.set(uri, guardada.blob);
}

export const midiaLocalDisponivel = (uri: string): boolean => emMemoria.has(uri);

export const arquivoEmMemoria = (uri: string): Blob | null => emMemoria.get(uri) ?? null;

export function apagarMidiaLocal(uri: string): void {
  emMemoria.delete(uri);
  soNaAba.delete(uri);
  void noDeposito('readwrite', (deposito) => {
    deposito.delete(uri);
  }).catch(() => undefined);
}

export async function apagarTodasAsMidiasLocais(usuarioId: string): Promise<void> {
  encerrados.add(usuarioId);
  try {
    // Sem IndexedDB nada foi ao disco. Rejeita quando não apaga: quem pediu o "Sair e apagar" não pode ouvir que apagou.
    if (typeof indexedDB !== 'undefined') await apagarOuFalhar((_, guardada) => guardada.usuarioId === usuarioId);
  } catch (erro) {
    encerrados.delete(usuarioId);
    throw erro;
  }
  // Só depois de apagado: falhando, a pessoa continua na conta com as fotos que a tela mostra.
  emMemoria.clear();
  soNaAba.clear();
}

/**
 * Ao entrar na área do aluno: libera a gravação dele e apaga o que ficou sem item a enviar na fila (aba fechada no meio,
 * item vencido). `emUso` são os endereços que a fila ainda pede.
 */
export async function conciliarMidiasLocais(usuarioId: string, emUso: () => Promise<readonly string[]>): Promise<void> {
  encerrados.delete(usuarioId);
  const usados = new Set(await emUso());
  const limite = Date.now() - FOLGA_DA_SOBRA_MS;
  await apagarOnde((uri, guardada) => guardada.usuarioId === usuarioId && !usados.has(uri) && guardada.guardadaEm < limite);
}

/**
 * Retenção, de qualquer usuário: quem não volta a abrir o app não deixa foto para sempre num computador compartilhado.
 * Quem tem fila retida (`retidos`) segue o prazo dela, contado da saída; a de `vencidos` sai inteira.
 */
export async function apagarMidiasVencidas(retidos: readonly string[] = [], vencidos: readonly string[] = []): Promise<void> {
  const limite = Date.now() - DIAS_FILA_RETIDA * 86_400_000;
  await apagarOnde((_, { usuarioId, guardadaEm }) => vencidos.includes(usuarioId) || (!retidos.includes(usuarioId) && guardadaEm <= limite));
}

/** O mesmo PUT no endereço do bucket, sem cookie nem token (`credentials: 'omit'`). */
export async function enviarVideoAoBucket(uri: string, url: string, cabecalhos: Record<string, string>, _contentType: string): Promise<number> {
  const arquivo = emMemoria.get(uri);
  if (!arquivo) return 0;
  const resposta = await fetch(url, { method: 'PUT', headers: cabecalhos, body: arquivo, credentials: 'omit' });
  return resposta.status;
}
