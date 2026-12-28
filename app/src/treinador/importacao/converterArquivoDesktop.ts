import { lerArquivoEmBlocosDesktop } from '../../desktop/arquivosDesktop';
import type { ArquivoPendenteImportacao } from '../../desktop/ZonaSoltarArquivos';
import type { ArquivoEscolhido } from './formularioDaImportacao';

const MIME_POR_EXTENSAO: Record<string, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  txt: 'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const TABELA_BASE64 = (() => {
  const mapa = new Int16Array(128).fill(-1);
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < alfabeto.length; i += 1) {
    mapa[alfabeto.charCodeAt(i)] = i;
  }
  return mapa;
})();

/**
 * Decodifica uma string base64 em `Uint8Array` sem depender de `atob` ou `Buffer`.
 */
export function base64ParaBytes(base64: string): Uint8Array {
  const limpo = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  if (!limpo) return new Uint8Array(0);

  let padding = 0;
  if (limpo.endsWith('==')) padding = 2;
  else if (limpo.endsWith('=')) padding = 1;

  const tamanhoSaida = Math.max(0, Math.floor((limpo.length * 3) / 4) - padding);
  const saida = new Uint8Array(tamanhoSaida);
  let pos = 0;

  for (let i = 0; i < limpo.length; i += 4) {
    const c0 = limpo.charCodeAt(i);
    const c1 = limpo.charCodeAt(i + 1);
    const c2 = limpo.charCodeAt(i + 2);
    const c3 = limpo.charCodeAt(i + 3);

    const v0 = c0 < 128 ? TABELA_BASE64[c0] : -1;
    const v1 = c1 < 128 ? TABELA_BASE64[c1] : -1;
    const v2 = c2 < 128 ? TABELA_BASE64[c2] : -1;
    const v3 = c3 < 128 ? TABELA_BASE64[c3] : -1;

    if (v0 < 0 || v1 < 0) break;

    const tripla = (v0 << 18) | (v1 << 12) | ((v2 >= 0 ? v2 : 0) << 6) | (v3 >= 0 ? v3 : 0);
    if (pos < tamanhoSaida) saida[pos++] = (tripla >> 16) & 255;
    if (pos < tamanhoSaida && v2 >= 0) saida[pos++] = (tripla >> 8) & 255;
    if (pos < tamanhoSaida && v3 >= 0) saida[pos++] = tripla & 255;
  }

  return pos === tamanhoSaida ? saida : saida.slice(0, pos);
}

function inferirMimeType(nome: string, extensao?: string): string {
  const ext = (extensao ?? nome.split('.').pop() ?? '').trim().toLowerCase().replace(/^\.+/, '');
  return MIME_POR_EXTENSAO[ext] ?? 'application/octet-stream';
}

/**
 * Converte um item da `ZonaSoltarArquivos` em `File`, lendo em blocos pelo backend Tauri
 * quando o arquivo veio do seletor nativo do desktop.
 */
export async function converterItemDesktopParaFile(item: ArquivoPendenteImportacao): Promise<File> {
  if (item.arquivoWeb) {
    return item.arquivoWeb;
  }

  if (!item.arquivoDesktop) {
    throw new Error('Não foi possível ler o arquivo selecionado.');
  }

  const blocos: Uint8Array[] = [];
  let totalBytes = 0;
  let deslocamento = 0;
  let fim = false;

  while (!fim) {
    const bloco = await lerArquivoEmBlocosDesktop(item.arquivoDesktop.arquivoId, { deslocamento });
    if (bloco.dadosBase64) {
      const bytes = base64ParaBytes(bloco.dadosBase64);
      blocos.push(bytes);
      totalBytes += bytes.length;
    }
    fim = bloco.fimDoArquivo || bloco.bytesLidos <= 0 || bloco.proximoDeslocamento <= deslocamento;
    deslocamento = bloco.proximoDeslocamento;
  }

  const combinado = new Uint8Array(totalBytes);
  let offset = 0;
  for (const parte of blocos) {
    combinado.set(parte, offset);
    offset += parte.length;
  }

  return new File([combinado], item.nome, { type: inferirMimeType(item.nome, item.extensao) });
}

/**
 * Converte uma lista de itens pendentes da `ZonaSoltarArquivos` em objetos `File`.
 */
export async function converterItensDesktopParaFiles(
  itens: readonly ArquivoPendenteImportacao[],
): Promise<File[]> {
  const arquivos: File[] = [];
  for (const item of itens) {
    arquivos.push(await converterItemDesktopParaFile(item));
  }
  return arquivos;
}

/**
 * Converte um item da `ZonaSoltarArquivos` em `ArquivoEscolhido` para o assistente de importação manual.
 */
export async function converterItemDesktopParaArquivoEscolhido(
  item: ArquivoPendenteImportacao,
): Promise<ArquivoEscolhido> {
  const file = await converterItemDesktopParaFile(item);
  return {
    nome: file.name,
    tamanho: file.size,
    parte: file,
  };
}
