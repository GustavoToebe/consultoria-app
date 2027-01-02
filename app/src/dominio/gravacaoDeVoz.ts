/**
 * Mensagem de voz nas conversas do WhatsApp: a Meta só a aceita em Ogg com OPUS, um canal, até 16 MB, e só mostra o botão de
 * ouvir (em vez de "baixar") até 512 KB. Ela não limita a duração: 4 minutos a 16 kbps ficam por volta de 480 KB.
 */
export const SEGUNDOS_MAXIMOS = 240;
export const BITS_POR_SEGUNDO = 16_000;
/** Menos que isto é toque sem querer. */
export const SEGUNDOS_MINIMOS = 1;

/** Em ordem: o primeiro já é o da Meta; nos outros o OPUS só troca de embalagem, sem ser codificado de novo. */
const FORMATOS = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4;codecs=opus'];

/** O formato que o navegador grava em OPUS; `null` = nenhum. */
export const formatoParaGravar = (aceita: (tipo: string) => boolean): string | null => FORMATOS.find(aceita) ?? null;

/** O começo do arquivo é de um Ogg com OPUS de um canal (RFC 7845)? A API confere igual (`TiposDeMidia.conferirEnvio`). */
export function ehOggOpusMono(b: Uint8Array): boolean {
  const texto = (de: number, fim: number) => String.fromCharCode(...b.subarray(de, fim));
  const cabecalho = 27 + (b[26] ?? 0);
  return texto(0, 4) === 'OggS' && texto(cabecalho, cabecalho + 8) === 'OpusHead' && b[cabecalho + 9] === 1;
}

export type MotivoDaVoz = 'sem-permissao' | 'sem-microfone' | 'ocupado' | 'sem-opus' | 'falhou' | 'preparo';

const TEXTOS: Record<MotivoDaVoz, string> = {
  'sem-permissao': 'O microfone está bloqueado para este site. Libere nas permissões do navegador e toque em gravar de novo.',
  'sem-microfone': 'Nenhum microfone encontrado. Conecte um e toque em gravar de novo.',
  ocupado: 'O microfone não respondeu. Feche outro programa que esteja usando e tente de novo.',
  'sem-opus': 'Este navegador não grava áudio no formato do WhatsApp. Atualize o navegador ou use o Chrome.',
  falhou: 'Não deu para gravar. Tente de novo.',
  preparo: 'Não deu para preparar o áudio. Confira a internet e tente de novo.',
};

/** O que a pessoa lê como está escrito. */
export class VozRecusada extends Error {
  constructor(readonly motivo: MotivoDaVoz) {
    super(TEXTOS[motivo]);
  }
}

/** Por que o navegador não abriu o microfone, pelo nome do erro do `getUserMedia`. */
export function motivoDoMicrofone(nome: string | undefined): MotivoDaVoz {
  switch (nome) {
    case 'NotAllowedError': case 'SecurityError': return 'sem-permissao';
    case 'NotFoundError': case 'OverconstrainedError': return 'sem-microfone';
    case 'NotReadableError': case 'AbortError': return 'ocupado';
    default: return 'falhou';
  }
}
