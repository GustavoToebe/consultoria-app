import { Platform } from 'react-native';

/** 12 dígitos `AAAAMMDDHHmm` em UTC: cresce a cada publicação e compara como texto. */
export function numeroDaVersao(data: Date | null | undefined): string | null {
  if (!data || Number.isNaN(data.getTime())) return null;
  return data.toISOString().replace(/\D/g, '').slice(0, 12);
}

function daWeb(): string | null {
  const numero = typeof document === 'undefined' ? null
    : document.querySelector?.('meta[name="overtraining-build"]')?.getAttribute('content');
  return numero ? `web/${numero}` : null;
}

function doNativo(): string {
  let numero: string | null = null;
  let runtime: string | null = null;
  try {
    // require sob demanda: exige o módulo nativo ao carregar, e o cliente é importado por quase todo teste do Jest.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Updates = require('expo-updates') as typeof import('expo-updates');
    numero = numeroDaVersao(Updates.createdAt);
    runtime = Updates.runtimeVersion;
  } catch {
    // Sem o módulo (desenvolvimento): segue só com o tipo.
  }
  // Só o tipo: a API não registra nem bloqueia o que não consegue ler. Sem cabeçalho ela contaria como APK antigo.
  if (!numero) return Platform.OS;
  return `${Platform.OS}/${numero}${runtime ? `/${runtime}` : ''}`;
}

let guardada: string | null | undefined;

/** Valor do cabeçalho `X-Treinos-Versao`: `tipo/AAAAMMDDHHmm[/runtime]` da versão em execução (embutida ou baixada pelo ar). */
export function versaoDoCliente(): string | null {
  if (guardada === undefined) guardada = Platform.OS === 'web' ? daWeb() : doNativo();
  return guardada;
}
