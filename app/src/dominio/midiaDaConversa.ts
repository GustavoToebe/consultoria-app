import type { SituacaoDaMensagem } from '../api/tipos';

/**
 * Arquivo nas conversas do WhatsApp: o que dá para enviar e como dizer o que houve. Os tipos e limites são os de
 * `TiposDeMidia` na API (os da Meta; documento e recebimento param em 25 MB). A API confere de novo.
 */

const MB = 1024 * 1024;

const LIMITES: Record<string, number> = {
  'image/jpeg': 5 * MB, 'image/png': 5 * MB,
  'video/mp4': 16 * MB, 'video/3gpp': 16 * MB,
  'audio/aac': 16 * MB, 'audio/amr': 16 * MB, 'audio/mpeg': 16 * MB, 'audio/mp4': 16 * MB, 'audio/ogg': 16 * MB,
  'application/pdf': 25 * MB, 'text/plain': 25 * MB, 'application/msword': 25 * MB, 'application/vnd.ms-excel': 25 * MB,
  'application/vnd.ms-powerpoint': 25 * MB,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 25 * MB,
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 25 * MB,
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 25 * MB,
};

const POR_EXTENSAO: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', '3gp': 'video/3gpp', aac: 'audio/aac', amr: 'audio/amr',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', pdf: 'application/pdf', txt: 'text/plain',
  doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export const TIPOS_ACEITOS = Object.keys(LIMITES);

/** O tipo a declarar no envio; `null` = o WhatsApp não aceita. */
export function mimeDoArquivo(nome: string, informado: string | null | undefined): string | null {
  const mime = (informado ?? '').split(';')[0].trim().toLowerCase();
  if (mime in LIMITES) return mime;
  return POR_EXTENSAO[nome.slice(nome.lastIndexOf('.') + 1).toLowerCase()] ?? null;
}

/** Antes de subir: por que não vai; `null` = pode. */
export function problemaDoArquivo(mime: string | null, bytes: number): string | null {
  const limite = mime ? LIMITES[mime] : undefined;
  if (!limite) return 'O WhatsApp não aceita este tipo de arquivo.';
  if (!(bytes > 0)) return 'O arquivo está vazio.';
  return bytes > limite ? `O arquivo é grande demais: até ${limite / MB} MB.` : null;
}

export const tamanhoDoArquivo = (bytes: number): string =>
  (bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MB).toFixed(1).replace('.', ',')} MB`);

/** A falha que é do arquivo (reenviar a mensagem não resolve: escolhe-se de novo); `null` = é a de qualquer envio. */
export function falhaDoArquivo(m: { situacao: SituacaoDaMensagem; motivo: string | null }): string | null {
  if (m.situacao !== 'NAO_ENVIADA') return null;
  if (m.motivo === 'SEM_ARQUIVO') return 'O arquivo não chegou ao servidor. Envie de novo.';
  return m.motivo === 'ARQUIVO_INVALIDO' ? 'O arquivo não é do tipo informado e não foi enviado.' : null;
}
