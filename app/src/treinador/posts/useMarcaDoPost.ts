import { urlDaApi } from '../../api/cliente';
import type { MarcaDoPost } from '../../dominio/post';
import { useSessao } from '../../sessao/SessaoProvider';
import { ESCURO } from '../../tema/tokens';

/** A marca da consultoria pronta para o desenho: a logo já com o endereço completo. */
export function useMarcaDoPost(): MarcaDoPost {
  const { marca } = useSessao();
  if (!marca) return { nome: '', corPrimaria: ESCURO.acao, fonteTitulo: 'PADRAO', logoUrl: null, logoEscuraUrl: null };
  return { nome: marca.nome, corPrimaria: marca.corPrimaria, fonteTitulo: marca.fonteTitulo, logoUrl: marca.logoUrl ? urlDaApi(marca.logoUrl) : null,
    logoEscuraUrl: marca.logoEscuraUrl ? urlDaApi(marca.logoEscuraUrl) : null, estiloDosPosts: marca.estiloDosPosts };
}
