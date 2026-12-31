/** A página de apresentação do Overtraining (`site/` na raiz do repositório). O app fica no endereço sem `www`. */
export const SITE_DE_APRESENTACAO = 'https://www.overtraining.app/';
const ENDERECO_DO_APP = 'overtraining.app';

/**
 * Para onde vai quem abre só `overtraining.app` sem estar na conta: a apresentação, com as marcas de campanha (`utm_*`) do link.
 * Nulo = fica no app: outro endereço (local, teste), app instalado na tela inicial ou quem já tem a conta guardada no aparelho
 * (o servidor pode só ter falhado ao confirmar a sessão).
 */
export function apresentacaoPara({ hostname, search, instalado, temConta }: { hostname: string; search: string; instalado: boolean; temConta: boolean }): string | null {
  if (hostname !== ENDERECO_DO_APP || instalado || temConta) return null;
  const marcas = new URLSearchParams([...new URLSearchParams(search)].filter(([nome]) => nome.startsWith('utm_'))).toString();
  return marcas ? `${SITE_DE_APRESENTACAO}?${marcas}` : SITE_DE_APRESENTACAO;
}
