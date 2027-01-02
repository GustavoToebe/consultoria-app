import { ehDesktop } from './ambiente';

export type AmbienteExecucaoDesktop = 'producao' | 'piloto' | 'dev';

export interface InfoAmbienteDesktop {
  versaoApp: string;
  sistemaOperacional: string;
  arquitetura: string;
  ambiente: AmbienteExecucaoDesktop;
  urlApi: string;
  emDesenvolvimento: boolean;
}

export interface ErroComandoDesktop {
  codigo: string;
  mensagem: string;
}

export class ErroPonteDesktop extends Error implements ErroComandoDesktop {
  readonly codigo: string;
  readonly mensagem: string;

  constructor(codigo: string, mensagem: string) {
    super(mensagem);
    this.name = 'ErroPonteDesktop';
    this.codigo = codigo;
    this.mensagem = mensagem;
  }
}

interface TauriEventoBruto<T> {
  event: string;
  id: number;
  payload: T;
}

interface TauriInternals {
  invoke: <T = unknown>(comando: string, args?: Record<string, unknown>) => Promise<T>;
  transformCallback?: (callback?: (resposta: unknown) => void, once?: boolean) => number;
  unregisterCallback?: (id: number) => void;
  metadata?: { currentWindow?: { label?: string } };
}

interface JanelaComInternals extends Window {
  __TAURI_INTERNALS__?: TauriInternals;
}

function obterInternals(): TauriInternals | null {
  if (!ehDesktop()) {
    return null;
  }
  const internals = (window as JanelaComInternals).__TAURI_INTERNALS__;
  if (!internals || typeof internals.invoke !== 'function') {
    return null;
  }
  return internals;
}

function normalizarErroComando(erro: unknown): ErroPonteDesktop {
  if (erro instanceof ErroPonteDesktop) {
    return erro;
  }
  if (typeof erro === 'object' && erro !== null) {
    const registro = erro as Record<string, unknown>;
    if (typeof registro.codigo === 'string' && typeof registro.mensagem === 'string') {
      return new ErroPonteDesktop(registro.codigo, registro.mensagem);
    }
    if (typeof registro.message === 'string') {
      return new ErroPonteDesktop('ERRO_COMANDO_DESKTOP', registro.message);
    }
  }
  if (typeof erro === 'string' && erro.trim().length > 0) {
    return new ErroPonteDesktop('ERRO_COMANDO_DESKTOP', erro);
  }
  return new ErroPonteDesktop(
    'ERRO_COMANDO_DESKTOP',
    'Não foi possível concluir a operação no aplicativo desktop.',
  );
}

const COMANDO_QUE_GRAVA =
  /^(banco_(kv_gravar|kv_remover|rascunho_salvar|fila_atualizar_estado)|relogio_agir|sessao_(renovar|definir_tokens|encerrar)|arquivos_salvar_como)$/;

function ehGravacao(comando: string, args?: Record<string, unknown>): boolean {
  if (comando !== 'sessao_requisicao_api') return COMANDO_QUE_GRAVA.test(comando);
  const entrada = args?.entrada as { metodo?: string } | undefined;
  return (entrada?.metodo ?? 'GET') !== 'GET';
}

let gravacoes = 0;
let esperandoGravacoes: (() => void)[] = [];

/** Gravações (na API ou no banco local) que esta janela pediu e ainda não terminaram. */
export function gravacoesEmCurso(): number {
  return gravacoes;
}

/** Resolve quando não houver gravação em curso. Por aviso, não por relógio: janela escondida atrasa os relógios. */
export function aoTerminarGravacoes(): Promise<void> {
  if (gravacoes === 0) return Promise.resolve();
  return new Promise((resolver) => {
    esperandoGravacoes.push(resolver);
  });
}

/**
 * Invoca um comando Rust registrado no Tauri 2.
 * Fora do ambiente desktop, rejeita com um erro amigável padronizado.
 */
export async function invocarComandoDesktop<T>(
  comando: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const internals = obterInternals();
  if (!internals) {
    throw new ErroPonteDesktop(
      'FORA_DO_DESKTOP',
      'Este recurso está disponível apenas no aplicativo desktop do Overtraining.',
    );
  }

  const grava = ehGravacao(comando, args);
  if (grava) gravacoes += 1;
  try {
    return await internals.invoke<T>(comando, args);
  } catch (erro) {
    throw normalizarErroComando(erro);
  } finally {
    if (grava) {
      gravacoes -= 1;
      if (gravacoes === 0) {
        const avisados = esperandoGravacoes;
        esperandoGravacoes = [];
        for (const avisar of avisados) avisar();
      }
    }
  }
}

/**
 * Registra um ouvinte para eventos emitidos pelo backend Tauri 2.
 * Fora do ambiente desktop, retorna uma função de limpeza segura sem lançar erro.
 */
export async function ouvirEventoDesktop<T>(
  evento: string,
  callback: (payload: T) => void,
): Promise<() => void> {
  const internals = obterInternals();
  if (!internals || typeof internals.transformCallback !== 'function') {
    return () => {};
  }

  const handlerId = internals.transformCallback((bruto: unknown) => {
    const envoltorio = bruto as TauriEventoBruto<T> | undefined;
    if (envoltorio && 'payload' in envoltorio) {
      callback(envoltorio.payload);
    }
  }, false);

  // Com alvo `Any` o Tauri entrega até o `emit_to` de outra janela; com o label, chega o desta e o que vai para todas.
  const label = internals.metadata?.currentWindow?.label;
  try {
    const eventId = await internals.invoke<number>('plugin:event|listen', {
      event: evento,
      target: label ? { kind: 'WebviewWindow', label } : { kind: 'Any' },
      handler: handlerId,
    });

    let cancelado = false;
    return () => {
      if (cancelado) {
        return;
      }
      cancelado = true;
      internals.unregisterCallback?.(handlerId);
      void internals
        .invoke('plugin:event|unlisten', {
          event: evento,
          eventId,
        })
        .catch(() => {
          // Ignora falha de limpeza caso a janela já esteja sendo encerrada.
        });
    };
  } catch (erro) {
    internals.unregisterCallback?.(handlerId);
    throw normalizarErroComando(erro);
  }
}
