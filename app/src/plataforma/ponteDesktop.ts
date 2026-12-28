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

  try {
    return await internals.invoke<T>(comando, args);
  } catch (erro) {
    throw normalizarErroComando(erro);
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

  try {
    const eventId = await internals.invoke<number>('plugin:event|listen', {
      event: evento,
      target: { kind: 'Any' },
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
