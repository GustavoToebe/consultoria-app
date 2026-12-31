/**
 * Vídeo próprio do exercício (`docs/planos/video-do-treinador.md`): limites, medidas de saída e textos. Regra pura; a
 * conversão mora em `servicos/converterVideo.web.ts` e o servidor confere tudo de novo.
 */
import { numeroParaTela } from './formatos';

export const VIDEO_DO_EXERCICIO = { bytes: 5 * 1_048_576, segundos: 20, menorLado: 720, quadros: 30 } as const;

/** Taxas tentadas em ordem: a segunda só quando o resultado da primeira passou do tamanho. */
export const TAXAS_DO_VIDEO_DO_EXERCICIO = [1_500_000, 750_000] as const;
export const TAXAS_DO_VIDEO_DO_TREINO = [3_000_000, 1_500_000] as const;

export const AVISO_DE_AUTORIZACAO = 'Envie só vídeo seu ou com autorização de quem aparece.';

const par = (n: number): number => Math.max(2, 2 * Math.round(n / 2));

/** Reduz para o menor lado caber em `menorLado`, sem ampliar; medidas pares, que o H.264 exige. */
export function medidasDoVideo(largura: number, altura: number, menorLado: number): { width: number; height: number } {
  const fator = Math.min(1, menorLado / Math.min(largura, altura));
  return { width: par(largura * fator), height: par(altura * fator) };
}

/** Segundos inteiros que a API pede: arredonda para cima, sem o 20,03 do último quadro virar 21. */
export const segundosParaEnviar = (segundos: number, maximo: number): number => Math.min(maximo, Math.max(1, Math.ceil(segundos)));

/** "850 KB", "212 MB", "1 GB", "1,2 GB": uma casa abaixo de 10, como nos outros tamanhos do app. */
export function tamanhoDoVideo(bytes: number): string {
  const mb = bytes / 1_048_576;
  if (mb < 1) return `${Math.ceil(bytes / 1024)} KB`;
  const [valor, unidade] = mb >= 1000 ? [mb / 1024, 'GB'] : [mb, 'MB'];
  return `${numeroParaTela(valor, valor < 10 ? 1 : 0)} ${unidade}`;
}

export const textoDoUso = (u: { usadoBytes: number; limiteBytes: number }): string =>
  `Vídeos da consultoria: ${u.usadoBytes > 0 ? tamanhoDoVideo(u.usadoBytes) : '0 MB'} de ${tamanhoDoVideo(u.limiteBytes)}.`;

/** Por que o aparelho não conseguiu preparar o vídeo. */
export type MotivoDaRecusa =
  /** Não é vídeo, está estragado ou o navegador não lê o formato. */
  | 'leitura'
  /** Passa do tempo e este navegador não corta. */
  | 'sem-corte'
  /** Sem compressão, só o H.264 já dentro dos limites pode ser regravado. */
  | 'sem-compressao'
  /** Mesmo comprimido, passa do tamanho. */
  | 'grande';

const OUTRO_NAVEGADOR = 'Tente pelo Chrome atualizado, no computador ou no Android.';

export const TEXTO_DA_RECUSA: Record<MotivoDaRecusa, string> = {
  leitura: 'Não deu para ler este vídeo. Escolha outro arquivo, de preferência MP4.',
  'sem-corte': `Este navegador não corta vídeo. Envie um de até ${VIDEO_DO_EXERCICIO.segundos} s. ${OUTRO_NAVEGADOR}`,
  'sem-compressao': `Este navegador não prepara este vídeo. Envie um MP4 (H.264) de até ${tamanhoDoVideo(VIDEO_DO_EXERCICIO.bytes)} e ${VIDEO_DO_EXERCICIO.segundos} s. ${OUTRO_NAVEGADOR}`,
  grande: 'O vídeo ficou grande mesmo depois de comprimido. Escolha um trecho menor.',
};

export class VideoRecusado extends Error {
  constructor(readonly motivo: MotivoDaRecusa) {
    super(TEXTO_DA_RECUSA[motivo]);
    this.name = 'VideoRecusado';
  }
}

/** O envio guardado não serve mais (arquivo recusado ou envio descartado): o próximo começa do `iniciar`. */
export const recomecaDoInicio = (codigo: string | null | undefined): boolean =>
  codigo === 'MIDIA_NAO_ENVIADA' || codigo === 'VIDEO_COM_METADADOS' || codigo === 'MIDIA_INVALIDA'
  || codigo === 'NAO_ENCONTRADO';

export const LIMITE_DOS_VIDEOS_NO_APARELHO = 100 * 1_048_576;

/** Quais cópias saem (as usadas há mais tempo) para a nova caber no teto. */
export function videosASair(guardados: readonly { videoId: string; tamanho: number; usadoEm: number }[], chegando: number,
  teto = LIMITE_DOS_VIDEOS_NO_APARELHO): string[] {
  let total = guardados.reduce((s, g) => s + g.tamanho, 0) + chegando;
  const saem: string[] = [];
  for (const g of [...guardados].sort((a, b) => a.usadoEm - b.usadoEm)) {
    if (total <= teto) break;
    total -= g.tamanho;
    saem.push(g.videoId);
  }
  return saem;
}
