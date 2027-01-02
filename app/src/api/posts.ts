import type { Arte, FormatoDaArte, FonteDaArte } from '../dominio/arte';
import { requisicao } from './cliente';
import type { ForcaDoOver } from './tipos';

/**
 * Editor de posts da consultoria (`POST_ALTERAR`; E7 de `docs/planos/videos-plano-unico-23-12.md`). Rascunhos no servidor; nada
 * aqui publica em rede social. A escrita com IA pede também `AGENTE_USAR` e o assistente ligado.
 */
export type FundoDaPagina = 'LISO' | 'DESTAQUE' | 'IMAGEM';
export type FocoDaImagem = 'CENTRO' | 'CIMA' | 'BAIXO' | 'ESQUERDA' | 'DIREITA';
export type PosicaoDoTexto = 'TOPO' | 'MEIO' | 'BASE';

/**
 * `TEXTO` é o "Post de texto": foto ou logo, nome e @, sem a marca no pé. No `NEON` o fundo é quase preto e o texto claro,
 * sejam quais forem as cores do post: o destaque vira o brilho. `MANCHETE`: título grande, marca no alto e a seta para passar.
 */
export type EstiloDoPost = 'IMPACTO' | 'ELEGANTE' | 'MODERNO' | 'NEON' | 'MANCHETE' | 'MINIMALISTA' | 'TEXTO';
export type TipoDePagina = 'CAPA' | 'TEXTO' | 'LISTA' | 'MITO_REALIDADE' | 'COMPARACAO' | 'FRASE' | 'CHAMADA_FINAL' | 'FEEDBACKS';
export type TamanhoDaMarca = 'PEQUENA' | 'MEDIA' | 'GRANDE' | 'SO_NOME';
/** Quem assina o "Post de texto". Nome vazio = o da consultoria; `arroba` sem o "@"; `imagemId` é uma imagem do post. */
export interface AutorDoPost { nome: string; arroba: string; imagemId: string | null }
export interface ColunaDaPagina { titulo: string; itens: string[] }

/**
 * O que sai na arte depende do tipo: `itens` na lista e nos feedbacks (um balão cada); `colunas` (nenhuma ou duas) na comparação e no Mito x Realidade; `texto`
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
  /** As atualizações de onde saiu texto de aluno que está na página; a API confere a autorização ao salvar e ao baixar. */
  origens?: string[];
  /** A atualização de cada item, na ordem dele (nulo no que a equipe escreveu): quem retira a autorização leva só os dele. */
  origensDosItens?: (string | null)[];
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

/**
 * O andamento do texto escrito pela IA; nulo em post que nunca pediu. `pagina`: a que está sendo refeita (índice a partir de 0),
 * nula no post inteiro. `prontas`: quantas das `paginas` pedidas já estão no documento. `creditos`: o cobrado, ao concluir.
 * `codigo` e `mensagem`: só quando não deu certo (nada foi cobrado, e o post volta ao que era).
 */
export interface GeracaoDoPost {
  situacao: 'GERANDO' | 'CONCLUIDA' | 'FALHOU' | 'RECUSADA';
  chave: string;
  pagina: number | null;
  paginas: number;
  prontas: number;
  creditos: number | null;
  codigo: string | null;
  mensagem: string | null;
  /** A força pedida neste post: refazer uma página a repete. */
  forca?: ForcaDoOver;
}

/** Trecho para a pessoa conferir. `pagina` nula: legenda ou hashtags. `bloqueia`: número sem fonte, que trava o download até ser editado ou tirado. */
export interface AlertaDoPost { pagina: number | null; campo: string; tipo: 'NUMERO' | 'SAUDE'; trecho: string; bloqueia: boolean }

/** `escritoPorIa` só baixa com `revisadoEm` ("Conferi"); o que a IA escreve depois o apaga. */
export interface Post extends DadosDoPost {
  id: string;
  atualizadoEm: string;
  versao: number;
  geracao: GeracaoDoPost | null;
  escritoPorIa: boolean;
  revisadoEm: string | null;
  alertas: AlertaDoPost[];
  /** Há texto de aluno que hoje não pode ser usado: não baixa, não copia a legenda e só salva sem ele. */
  feedbackSemAutorizacao?: boolean;
  /** Índices das páginas que vieram em branco porque a pessoa não pode ler o texto do aluno: o post não salva nem baixa. */
  paginasEscondidas?: number[];
}

/** `capa`: o documento só com a primeira página. */
export interface ResumoDoPost { id: string; titulo: string; paginas: number; capa: DocumentoDoPost; atualizadoEm: string; versao: number }

export interface PedidoDePost { chave: string; versao: number; ideia: string; objetivo: string | null; publico: string | null; paginas: number; forca?: ForcaDoOver }

export type CategoriaDeTema = 'TREINO' | 'ALIMENTACAO' | 'ROTINA' | 'MERCADO';
/** Assunto de hoje com a fonte, igual para todas as consultorias. `dataDaFonte` (`AAAA-MM-DD`) é nula quando a busca não diz. */
export interface TemaDeHoje { titulo: string; resumo: string; categoria: CategoriaDeTema; link: string; dataDaFonte: string | null }

export type OrigemEmAlta = 'EQUIPE' | 'YOUTUBE';
export type RedeEmAlta = 'YOUTUBE' | 'INSTAGRAM' | 'TIKTOK';
/** Um item do "Em alta". `porQue` e `comoAdaptar` são texto do Overtraining. `canal`: só no vídeo do YouTube. `data`: publicação do vídeo ou dia da escolha. */
export interface ItemEmAlta { origem: OrigemEmAlta; rede: RedeEmAlta; titulo: string; porQue: string; comoAdaptar: string; link: string; canal: string | null; data: string }
/** Os da equipe primeiro. `data` e `atualizadoEm`: os da busca no YouTube; nulos sem vídeo na lista. */
export interface EmAlta { data: string | null; atualizadoEm: string | null; itens: ItemEmAlta[] }
/** `leImagem` falso: a leitura de imagem está desligada no servidor. */
export interface PrevisaoDaReferencia { creditosDoPrint: number; creditosDoLink: number; disponivel: number; leImagem: boolean }

export interface PrevisaoDoAprendizado { minimo: number; maximo: number; disponivel: number; leImagem: boolean }
/** O que a IA achou nos posts, sem rótulo, para a pessoa editar. `creditos`: o cobrado. */
export interface Aprendizado { jeitoDeFalar: string[]; assuntos: string[]; formatos: string[]; evitar: string[]; creditos: number }

/** Faixa de créditos de um pedido e quanto a consultoria ainda tem. */
export interface ConsumoDaEscrita { minimo: number; maximo: number; disponivel: number; forca: ForcaDoOver }

const seg = (valor: string) => encodeURIComponent(valor);

/** "Usar este estilo em tudo": os posts novos da consultoria começam nele; os já criados não mudam. */
export const usarEstiloEmTudo = (estilo: EstiloDoPost) => requisicao<void>('/posts/estilo-padrao', { metodo: 'PUT', corpo: { estilo } });
/** Do mais recente para o mais antigo; no máximo 100. */
export const listarPosts = () => requisicao<ResumoDoPost[]>('/posts');
/** Até 8; vazia quando a busca do dia não trouxe nada. Não depende do assistente ligado. */
export const temasDeHoje = () => requisicao<{ data: string | null; atualizadoEm: string | null; temas: TemaDeHoje[] }>('/posts/temas');
/** Vazia sem item válido. Não depende do assistente ligado. */
export const emAlta = () => requisicao<EmAlta>('/posts/em-alta');
export const previsaoDaReferencia = () => requisicao<PrevisaoDaReferencia>('/posts/referencia');
/**
 * `dados`: FormData com `arquivo` (o print) ou `link` (uma notícia). Repetir lê e cobra de novo. 422 `REFERENCIA_PEDE_PRINT`,
 * `REFERENCIA_NAO_LIDA`, `REFERENCIA_RECUSADA` ou `REFERENCIA_INVALIDA` não cobram; 409 `CREDITOS_IA_ESGOTADOS`.
 */
export const lerReferencia = (dados: FormData) =>
  requisicao<{ resumo: string; creditos: number }>('/posts/referencia', { metodo: 'POST', corpoBruto: dados, limiteMs: 120_000, semRepetir: true });
/**
 * "Ensinar com os seus posts" (`POST_ALTERAR`, `AGENTE_USAR` e `MARCA_ALTERAR`; assistente ligado). `caracteres`: soma das
 * legendas; `maximo` é o teto do que o envio pode custar.
 */
export const previsaoDoAprendizado = (caracteres: number, prints: number) =>
  requisicao<PrevisaoDoAprendizado>(`/posts/aprendizado/previsao?caracteres=${caracteres}&prints=${prints}`);
/**
 * `dados`: FormData com um campo `legenda` por legenda e um `arquivo` (JPG ou PNG) por print, de 5 a 20 posts ao todo; o envio
 * inteiro não passa de 6 MiB (`dominio/aprenderComPosts.bytesPorPrint`). Nada é gravado: para valer, salve com `salvarSecaoDoMetodo('POSTS', ...)` (`dominio/aprenderComPosts`). Repetir lê e
 * cobra de novo. 422 `APRENDIZADO_INVALIDO`, `APRENDIZADO_RECUSADO`, `APRENDIZADO_PRINT_DESLIGADO` ou `FONTE_*`; 409
 * `CREDITOS_IA_ESGOTADOS`; 429 `DESENHO_OCUPADO`; 502 `POST_IA_FALHOU`. Falha e recusa não cobram.
 */
export const aprenderComPosts = (dados: FormData) =>
  requisicao<Aprendizado>('/posts/aprendizado', { metodo: 'POST', corpoBruto: dados, limiteMs: 150_000, semRepetir: true });
/** 422 `POST_INVALIDO` com `fieldErrors`; 409 `POSTS_LIMITE`. */
export const criarPost = (corpo: DadosDoPost & { trechoConferido?: boolean }) => requisicao<Post>('/posts', { metodo: 'POST', corpo, semRepetir: true });
export const buscarPost = (id: string) => requisicao<Post>(`/posts/${seg(id)}`);
/** 409 `CONFLITO_EDICAO` quando outro aparelho salvou antes. */
export const salvarPost = (id: string, corpo: DadosDoPost & { versao: number; trechoConferido?: boolean }) =>
  requisicao<Post>(`/posts/${seg(id)}`, { metodo: 'PUT', corpo });
export const excluirPost = (id: string, versao: number) => requisicao<void>(`/posts/${seg(id)}?versao=${versao}`, { metodo: 'DELETE' });
/** `arquivo` em multipart. A imagem só vale no post depois de salvar o rascunho que aponta para ela. */
export const enviarImagemDoPost = (id: string, arquivo: FormData) =>
  requisicao<{ id: string }>(`/posts/${seg(id)}/imagens`, { metodo: 'POST', corpoBruto: arquivo, limiteMs: 60_000 });
export const baixarImagemDoPost = (id: string, imagemId: string) =>
  requisicao<Blob>(`/posts/${seg(id)}/imagens/${seg(imagemId)}`, { binario: true, limiteMs: 30_000 });
/** JPEG com uma página num formato; senão ZIP numerado. `null` = os três formatos. Sai o que está salvo. 409 `POST_SEM_REVISAO` ou `POST_NUMERO_SEM_FONTE` no texto da IA. */
export const exportarPost = (id: string, formato: FormatoDaArte | null) =>
  requisicao<Blob>(`/posts/${seg(id)}/exportar${formato ? `?formato=${formato}` : ''}`, { metodo: 'POST', binario: true, limiteMs: 120_000 });
/** Refazer uma página é `paginas` 1. 503 `AGENTE_INDISPONIVEL` com o assistente desligado. */
export const consumoDaEscrita = (paginas: number, forca?: ForcaDoOver) =>
  requisicao<ConsumoDaEscrita>(`/posts/geracao/consumo?paginas=${paginas}${forca ? `&forca=${forca}` : ''}`);
/**
 * Pede o post inteiro e volta na hora, com o post em `GERANDO`: o texto chega página a página por `buscarPost`. Repetir com a mesma
 * `chave` não cobra de novo; falha não cobra. 422 `POST_PEDIDO_INVALIDO` por campo; 409 `POST_GERACAO_EM_ANDAMENTO`,
 * `CONFLITO_EDICAO`, `CREDITOS_IA_ESGOTADOS` ou `AGENTE_EM_ANDAMENTO`.
 */
export const gerarPost = (id: string, corpo: PedidoDePost) => requisicao<Post>(`/posts/${seg(id)}/gerar`, { metodo: 'POST', corpo, semRepetir: true });
/** Outro texto para uma página, no mesmo tipo. `indice` a partir de 0; o resto como em `gerarPost`. */
export const refazerPagina = (id: string, indice: number, corpo: { chave: string; versao: number; forca?: ForcaDoOver }) =>
  requisicao<Post>(`/posts/${seg(id)}/paginas/${indice}/refazer`, { metodo: 'POST', corpo, semRepetir: true });
/**
 * "Ajustar com o Over" o texto colado: devolve a proposta e não grava nada. Repetir com a mesma `chave` não cobra de novo; falha
 * não cobra. `paginas`: as do post que vai receber o texto (post de feedback é recusado).
 */
export const ajustarTexto = (corpo: { chave: string; texto: string; paginas: Pick<PaginaDoPost, 'tipo' | 'origens'>[] }) =>
  requisicao<{ texto: string; creditos: number }>('/posts/ajuste', { metodo: 'POST', corpo, semRepetir: true, limiteMs: 120_000 });
/** "Conferi": libera o download do texto da IA. Não muda a versão. */
export const conferirPost = (id: string, versao: number) => requisicao<Post>(`/posts/${seg(id)}/revisao`, { metodo: 'POST', corpo: { versao } });

// ---- Materiais prontos, publicados pela equipe na Central (só leitura; globais) ----

export type TipoDeMaterial = 'VIDEO' | 'ARTE' | 'PAPEL_DE_PAREDE' | 'LOGO';
export type FormatoDoMaterial = 'STORIES' | 'FEED' | 'COMPUTADOR' | 'CELULAR' | 'CLARO' | 'ESCURO';
export interface ArquivoDeMaterial { id: string; formato: FormatoDoMaterial; tipoDeConteudo: 'image/jpeg' | 'image/png' | 'video/mp4'; tamanho: number }
/** `ate` (AAAA-MM-DD) é o último dia em que aparece; com ele, entra no filtro "Datas". `arquivos` não traz a capa. */
export interface Material {
  id: string;
  titulo: string;
  tipo: TipoDeMaterial;
  legenda: string | null;
  ate: string | null;
  temCapa: boolean;
  arquivos: ArquivoDeMaterial[];
}

/** Mais novos primeiro; vazia sem material publicado ou sem bucket no servidor. */
export const listarMateriais = () => requisicao<Material[]>('/posts/materiais');
/** Imagem de prévia; só chame com `temCapa`. */
export const capaDoMaterial = (id: string) => requisicao<Blob>(`/posts/materiais/${seg(id)}/capa`, { binario: true, limiteMs: 30_000 });
/** URL de 5 min que baixa o arquivo (`Content-Disposition: attachment`), sem token. Peça só no toque. */
export const linkDoMaterial = (id: string, arquivoId: string) =>
  requisicao<{ url: string; expiraEm: string }>(`/posts/materiais/${seg(id)}/arquivos/${seg(arquivoId)}/link`, { metodo: 'POST' });

// ---- Logo montada com o nome e a cor da consultoria (sem IA e sem créditos) ----

export type ModeloDeLogo = 'MINIMALISTA' | 'IMPACTO' | 'ELEGANTE' | 'MODERNO' | 'NEON';
/** `PARA_O_APP`: a escolhida com o fundo dela, justa (lê nos dois temas); `..._ESCURA`: clara sem fundo, para os posts escuros. */
export type ArquivoDeLogo = 'PARA_O_APP' | 'PARA_O_APP_ESCURA';

/** As cinco opções, já desenhadas pelo servidor. 422 `LOGO_NOME_INVALIDO`. */
export const previasDeLogo = (nome: string) =>
  requisicao<{ modelo: ModeloDeLogo; arte: Arte }[]>('/posts/logos/previas', { metodo: 'POST', corpo: { nome } });
/** ZIP com clara, escura, fundo transparente e quadrada. */
export const zipDaLogo = (nome: string, modelo: ModeloDeLogo) =>
  requisicao<Blob>('/posts/logos/arquivo', { metodo: 'POST', corpo: { nome, modelo }, binario: true, limiteMs: 60_000 });
/** PNG de um dos dois arquivos que "Usar como minha logo" envia. */
export const pngDaLogo = (nome: string, modelo: ModeloDeLogo, variante: ArquivoDeLogo) =>
  requisicao<Blob>('/posts/logos/arquivo', { metodo: 'POST', corpo: { nome, modelo, variante }, binario: true, aceita: 'image/png', limiteMs: 60_000 });

// ---- Papel de parede com o nome, a cor e a logo da consultoria (sem IA e sem créditos) ----
export type TelaDoPapel = 'COMPUTADOR' | 'CELULAR';
/** Os cinco estilos nos dois formatos, já montados pelo servidor. `logoEscura`: a arte pede a segunda logo. */
export const previasDePapel = () =>
  requisicao<{ modelo: ModeloDeLogo; formato: TelaDoPapel; arte: Arte; logoEscura: boolean }[]>('/posts/papeis-de-parede');
export const pngDoPapel = (modelo: ModeloDeLogo, formato: TelaDoPapel) =>
  requisicao<Blob>('/posts/papeis-de-parede/arquivo', { metodo: 'POST', corpo: { modelo, formato }, binario: true, aceita: 'image/png', limiteMs: 60_000 });

// ---- Vídeo e papel de parede animado com a marca ("Com a sua marca"), montados pelo servidor numa fila ----

/** `NOVO`: ainda não pedido (ou a marca mudou depois do último). */
export type SituacaoDoVideo = 'NOVO' | 'PREPARANDO' | 'PRONTO' | 'FALHOU';
/** `modelo` nulo = papel de parede, que não tem estilo. */
export interface VersaoDoVideo {
  modelo: ModeloDeLogo | null;
  situacao: SituacaoDoVideo;
}
/** `id`, capa (`capaDoMaterial`) e legenda são os do material. */
export interface VideoDaMarca {
  id: string;
  titulo: string;
  tipo: 'VIDEO' | 'PAPEL_DE_PAREDE';
  legenda: string | null;
  ate: string | null;
  temCapa: boolean;
  versoes: VersaoDoVideo[];
}

/** Vazia sem base publicada ou com os vídeos desligados no servidor: sem item, nada aparece. Consulte de novo enquanto houver `PREPARANDO`. */
export const listarVideos = () => requisicao<VideoDaMarca[]>('/posts/videos');
/** Começa (ou tenta de novo); pronto ou a caminho volta como está. 429 `VIDEO_FILA_CHEIA` (3 na fila) ou limite por hora. */
export const pedirVideo = (id: string, modelo: ModeloDeLogo | null) =>
  requisicao<VersaoDoVideo>(`/posts/videos/${seg(id)}/pedido`, { metodo: 'POST', corpo: { modelo } });
/** O MP4 pronto; 404 enquanto não houver. */
export const arquivoDoVideo = (id: string, modelo: ModeloDeLogo | null) =>
  requisicao<Blob>(`/posts/videos/${seg(id)}/arquivo${modelo ? `?modelo=${modelo}` : ''}`, { binario: true, aceita: 'video/mp4', limiteMs: 120_000 });
