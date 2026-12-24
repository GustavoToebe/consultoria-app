import type { FormatoDaArte, FonteDaArte } from '../dominio/arte';
import { requisicao } from './cliente';

/**
 * Editor de posts da consultoria (`POST_ALTERAR`; E7 de `docs/planos/videos-plano-unico-23-12.md`). Rascunhos no servidor; nada
 * aqui publica em rede social. A escrita com IA pede também `AGENTE_USAR` e o assistente ligado.
 */
export type FundoDaPagina = 'LISO' | 'DESTAQUE' | 'IMAGEM';
export type FocoDaImagem = 'CENTRO' | 'CIMA' | 'BAIXO' | 'ESQUERDA' | 'DIREITA';
export type PosicaoDoTexto = 'TOPO' | 'MEIO' | 'BASE';

export interface PaginaDoPost {
  titulo: string;
  texto: string;
  textoAlternativo: string;
  fundo: FundoDaPagina;
  /** Só com `fundo` IMAGEM; nulo enquanto a imagem não foi escolhida. */
  imagemId: string | null;
  foco: FocoDaImagem;
  posicao: PosicaoDoTexto;
}

/** Em `#RRGGBB`: cor de arquivo, não de tela. */
export interface CoresDoPost { fundo: string; texto: string; destaque: string }

export interface DocumentoDoPost {
  formato: FormatoDaArte;
  fonte: FonteDaArte;
  cores: CoresDoPost;
  comMarca: boolean;
  paginas: PaginaDoPost[];
}

export interface DadosDoPost {
  titulo: string;
  objetivo: string | null;
  publico: string | null;
  legenda: string | null;
  documento: DocumentoDoPost;
}

export interface Post extends DadosDoPost {
  id: string;
  atualizadoEm: string;
  versao: number;
}

/** `capa`: o documento só com a primeira página. */
export interface ResumoDoPost { id: string; titulo: string; paginas: number; capa: DocumentoDoPost; atualizadoEm: string; versao: number }

export interface PedidoDeTexto { chave: string; ideia: string; objetivo: string | null; publico: string | null; paginas: number }
export interface TextoGerado { paginas: { titulo: string; texto: string; textoAlternativo: string }[]; legenda: string }
/** Faixa de créditos de um pedido e quanto a consultoria ainda tem. */
export interface ConsumoDaEscrita { minimo: number; maximo: number; disponivel: number }

const seg = (valor: string) => encodeURIComponent(valor);

/** Do mais recente para o mais antigo; no máximo 100. */
export const listarPosts = () => requisicao<ResumoDoPost[]>('/posts');
/** 422 `POST_INVALIDO` com `fieldErrors`; 409 `POSTS_LIMITE`. */
export const criarPost = (corpo: DadosDoPost) => requisicao<Post>('/posts', { metodo: 'POST', corpo, semRepetir: true });
export const buscarPost = (id: string) => requisicao<Post>(`/posts/${seg(id)}`);
/** 409 `CONFLITO_EDICAO` quando outro aparelho salvou antes. */
export const salvarPost = (id: string, corpo: DadosDoPost & { versao: number }) =>
  requisicao<Post>(`/posts/${seg(id)}`, { metodo: 'PUT', corpo });
export const excluirPost = (id: string, versao: number) => requisicao<void>(`/posts/${seg(id)}?versao=${versao}`, { metodo: 'DELETE' });
/** `arquivo` em multipart. A imagem só vale no post depois de salvar o rascunho que aponta para ela. */
export const enviarImagemDoPost = (id: string, arquivo: FormData) =>
  requisicao<{ id: string }>(`/posts/${seg(id)}/imagens`, { metodo: 'POST', corpoBruto: arquivo, limiteMs: 60_000 });
export const baixarImagemDoPost = (id: string, imagemId: string) =>
  requisicao<Blob>(`/posts/${seg(id)}/imagens/${seg(imagemId)}`, { binario: true, limiteMs: 30_000 });
/** JPEG com uma página num formato; senão ZIP numerado. `null` = os três formatos. Sai o que está salvo. */
export const exportarPost = (id: string, formato: FormatoDaArte | null) =>
  requisicao<Blob>(`/posts/${seg(id)}/exportar${formato ? `?formato=${formato}` : ''}`, { metodo: 'POST', binario: true, limiteMs: 120_000 });
/** 503 `AGENTE_INDISPONIVEL` com o assistente desligado. */
export const consumoDaEscrita = () => requisicao<ConsumoDaEscrita>('/posts/geracao/consumo');
/** Repetir com a mesma `chave` devolve o mesmo texto sem cobrar. Falha não cobra. */
export const escreverPostComIa = (id: string, corpo: PedidoDeTexto) =>
  requisicao<{ sugestao: TextoGerado; creditos: number }>(`/posts/${seg(id)}/gerar`, { metodo: 'POST', corpo, semRepetir: true, limiteMs: 110_000 });
