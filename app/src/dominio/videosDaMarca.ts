import type { ModeloDeLogo, SituacaoDoVideo, VersaoDoVideo, VideoDaMarca } from '../api/posts';

/**
 * "Com a sua marca" (parte 6c de `docs/planos/posts-materiais-e-estilos.md`): o que a tela diz e oferece em cada situação, e de
 * quanto em quanto tempo consultar. O pedido segue no servidor: a pessoa pode sair e voltar.
 */
export const ESPERA_ENTRE_CONSULTAS_MS = 5000;

/** `false` = nada em preparo, não consultar de novo. */
export const intervaloDeConsulta = (videos: readonly VideoDaMarca[] | undefined): number | false =>
  videos?.some((v) => v.versoes.some((x) => x.situacao === 'PREPARANDO')) ? ESPERA_ENTRE_CONSULTAS_MS : false;

/** Sem a versão na lista (material saiu), `undefined`. */
export const situacaoDaVersao = (video: VideoDaMarca, modelo: ModeloDeLogo | null): SituacaoDoVideo | undefined =>
  video.versoes.find((v) => v.modelo === modelo)?.situacao;

/**
 * A versão que o cartão mostra e a folha abre: a que está em preparo, senão a do estilo `preferido` se já foi pedida, senão uma pronta,
 * uma que falhou ou o próprio `preferido`. Assim quem pediu, saiu e voltou acha o pedido.
 */
export function versaoEmDestaque(video: VideoDaMarca, preferido: ModeloDeLogo | null): VersaoDoVideo {
  const doPreferido = video.versoes.find((v) => v.modelo === preferido);
  const primeira = (situacao: SituacaoDoVideo) => (doPreferido?.situacao === situacao ? doPreferido : video.versoes.find((v) => v.situacao === situacao));
  return primeira('PREPARANDO') ?? (doPreferido && doPreferido.situacao !== 'NOVO' ? doPreferido : undefined)
    ?? primeira('PRONTO') ?? primeira('FALHOU') ?? doPreferido ?? video.versoes[0];
}

/** A lista com a resposta do pedido já no lugar. */
export const comVersao = (videos: readonly VideoDaMarca[], id: string, versao: VersaoDoVideo): VideoDaMarca[] =>
  videos.map((v) => (v.id === id ? { ...v, versoes: v.versoes.map((x) => (x.modelo === versao.modelo ? versao : x)) } : v));

export const nomeDoArquivoDoVideo = (modelo: ModeloDeLogo | null): string =>
  modelo ? `video-da-marca-${modelo.toLowerCase()}.mp4` : 'papel-de-parede-animado.mp4';

export interface AcaoDoVideo {
  aviso: string | null;
  /** Rótulo do botão; `null` = só o aviso. */
  botao: string | null;
  faz: 'pedir' | 'baixar' | null;
}

export function acaoDoVideo(situacao: SituacaoDoVideo, tipo: VideoDaMarca['tipo']): AcaoDoVideo {
  const nome = tipo === 'VIDEO' ? 'vídeo' : 'papel de parede';
  switch (situacao) {
    case 'NOVO':
      return { aviso: null, botao: 'Terminar com a minha marca', faz: 'pedir' };
    case 'PREPARANDO':
      return { aviso: `Preparando o seu ${nome}`, botao: null, faz: null };
    case 'FALHOU':
      return { aviso: `Não deu para preparar o seu ${nome}.`, botao: 'Tentar de novo', faz: 'pedir' };
    case 'PRONTO':
      return { aviso: null, botao: 'Baixar', faz: 'baixar' };
  }
}
