import type { ModeloDeLogo, SituacaoDoVideo, VideoDaMarca } from '../api/posts';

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
