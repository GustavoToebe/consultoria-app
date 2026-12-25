import type { FormatoDaArte, FonteDaArte } from '../dominio/arte';
import { requisicao } from './cliente';

/**
 * Editor de posts da consultoria (`POST_ALTERAR`; E7 de `docs/planos/videos-plano-unico-23-12.md`). Rascunhos no servidor; nada
 * aqui publica em rede social. A escrita com IA pede também `AGENTE_USAR` e o assistente ligado.
 */
export type FundoDaPagina = 'LISO' | 'DESTAQUE' | 'IMAGEM';
export type FocoDaImagem = 'CENTRO' | 'CIMA' | 'BAIXO' | 'ESQUERDA' | 'DIREITA';
export type PosicaoDoTexto = 'TOPO' | 'MEIO' | 'BASE';

/** `TEXTO` é o "Post de texto": foto ou logo, nome e @, sem a marca no pé. */
export type EstiloDoPost = 'IMPACTO' | 'ELEGANTE' | 'MODERNO' | 'MINIMALISTA' | 'TEXTO';
export type TipoDePagina = 'CAPA' | 'TEXTO' | 'LISTA' | 'MITO_REALIDADE' | 'COMPARACAO' | 'FRASE' | 'CHAMADA_FINAL';
export type TamanhoDaMarca = 'PEQUENA' | 'MEDIA' | 'GRANDE' | 'SO_NOME';
/** Quem assina o "Post de texto". Nome vazio = o da consultoria; `arroba` sem o "@"; `imagemId` é uma imagem do post. */
export interface AutorDoPost { nome: string; arroba: string; imagemId: string | null }
export interface ColunaDaPagina { titulo: string; itens: string[] }

/**
 * O que sai na arte depende do tipo: `itens` na lista; `colunas` (nenhuma ou duas) na comparação e no Mito x Realidade; `texto`
 * nos demais; o título em todos. O que o tipo não desenha fica guardado, para trocar o tipo sem perder.
 */
export interface PaginaDoPost {
  tipo: TipoDePagina;
  titulo: string;
  texto: string;
  itens: string[];
  colunas: ColunaDaPagina[];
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
  estilo: EstiloDoPost;
  formato: FormatoDaArte;
  fonte: FonteDaArte;
  cores: CoresDoPost;
  comMarca: boolean;
  tamanhoDaMarca: TamanhoDaMarca;
  autor: AutorDoPost;
  /** Sem o "#". Saem na legenda, não na arte. */
  hashtags: string[];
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
