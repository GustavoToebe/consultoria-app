import type { AjusteDaFoto } from '../dominio/enquadramento';
import { requisicao } from './cliente';
import type { FiltrosDeProfissionais, LarguraDaImagem } from './profissionais';
import type { MarcaDaLoja } from './vitrineTipos';

/**
 * Página pública da consultoria, a lista de consultorias, a avaliação do aluno e o antes e depois. Contrato em
 * `ConsultoriaPublicaDtos` e em `docs/planos/pagina-da-consultoria.md`. Dinheiro em centavos.
 */

export type SecaoDaPagina = 'RESULTADOS' | 'AVALIACOES' | 'EQUIPE';
export type Exibicao = 'NOME' | 'INICIAIS' | 'ANONIMO';

export interface CartaoDaConsultoria {
  codigo: string;
  marca: MarcaDaLoja;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string | null;
  uf: string | null;
  especialidades: string | null;
  nota: { media: number; total: number } | null;
  /** Arredondado para baixo de 10 em 10 (abaixo de 10, exato); nulo se a consultoria não mostra. */
  alunos: number | null;
  temCapa: boolean;
  capaAtualizadaEm: string | null;
}

export interface ConsultoriasResposta {
  consultorias: CartaoDaConsultoria[];
  total: number;
  pagina: number;
  tamanho: number;
}

/** `porNota`: quantas de 5, 4, 3, 2 e 1, nessa ordem. */
export interface ResumoDasNotas { media: number; total: number; porNota: number[] }

export interface AvaliacaoPublica {
  nota: number;
  texto: string;
  /** Como o aluno escolheu aparecer. */
  nome: string;
  /** Vazio no anônimo. */
  iniciais: string;
  mesesDeAluno: number | null;
}

export interface AvaliacoesResposta { avaliacoes: AvaliacaoPublica[]; total: number; pagina: number; tamanho: number }
export interface ResultadoPublico { id: string; intervaloDias: number }

export interface MembroDaPagina {
  codigo: string;
  nome: string;
  especialidades: string | null;
  registroConferidoEm: string | null;
  temFoto: boolean;
  fotoAtualizadaEm: string | null;
  atendimentos: { codigo: string; nome: string; duracaoMinutos: number }[];
}

export interface PaginaDaConsultoria {
  codigo: string;
  marca: MarcaDaLoja;
  apresentacao: string | null;
  especialidades: string | null;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string | null;
  uf: string | null;
  atendeDesde: number | null;
  alunos: number | null;
  precoMensalCentavos: number | null;
  /** O link do perfil, já montado pela API. */
  instagram: string | null;
  temWhatsapp: boolean;
  temCapa: boolean;
  capaAtualizadaEm: string | null;
  /** As que a consultoria mostra, na ordem dela. */
  secoes: SecaoDaPagina[];
  notas: ResumoDasNotas | null;
  avaliacoes: AvaliacaoPublica[];
  totalDeTextos: number;
  resultados: ResultadoPublico[];
  equipe: MembroDaPagina[];
  textoConsentimento: string;
}

/** O que a equipe grava (o estado inteiro). `versao` ausente só na primeira gravação. */
export interface PaginaDaEquipeCorpo {
  apresentacao: string;
  especialidades: string;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string;
  uf: string | null;
  atendeDesde: number | null;
  mostrarAlunos: boolean;
  mostrarPreco: boolean;
  secoes: SecaoDaPagina[];
  versao?: number;
}

export interface PaginaDaEquipe {
  publicada: boolean;
  codigo: string | null;
  apresentacao: string | null;
  especialidades: string | null;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string | null;
  uf: string | null;
  atendeDesde: number | null;
  mostrarAlunos: boolean;
  mostrarPreco: boolean;
  secoes: SecaoDaPagina[];
  temCapa: boolean;
  capaAtualizadaEm: string | null;
  versao: number | null;
}

/** `atualizadaEm` volta ao servidor igual ao que veio (a precisão passa da de `Date`). */
export interface AvaliacaoDaEquipe { id: string; nota: number; texto: string; nome: string; escolhida: boolean; atualizadaEm: string }
export interface AvaliacoesDaEquipe { notas: ResumoDasNotas | null; avaliacoes: AvaliacaoDaEquipe[] }
export interface AlunoAutorizado { alunoId: string; nome: string; comRosto: boolean }
export interface ResultadoDaEquipe { id: string; alunoId: string; nome: string; intervaloDias: number; comRosto: boolean }

export interface MinhaAvaliacao { nota: number; texto: string | null; publicar: boolean; exibicao: Exibicao }

export interface AvaliacaoDoAluno {
  paginaPublicada: boolean;
  /** "Ana M." e "A. M.": como o aluno apareceria. */
  nomeCurto: string;
  iniciais: string;
  avaliacao: MinhaAvaliacao | null;
  /** Falso = ainda sem plano publicado ou sem 14 dias de acompanhamento (quem já avaliou segue podendo mudar). */
  podeAvaliar: boolean;
  /** Falso = menor de idade ou sem data de nascimento no cadastro. */
  podeAutorizarFotos: boolean;
  fotosNaPagina: boolean;
  rostoNaPagina: boolean;
  resultados: ResultadoPublico[];
}

const seg = (valor: string) => encodeURIComponent(valor);
const daPagina = (codigo: string) => `/publico/consultorias/${seg(codigo)}`;

// ---- Público ----

export const buscarConsultorias = (filtros: FiltrosDeProfissionais, pagina: number) => {
  const q = Object.entries({ ...filtros, pagina })
    .filter(([, v]) => v !== undefined && v !== null && v !== false && v !== '')
    .map(([k, v]) => `${k}=${seg(String(v))}`)
    .join('&');
  return requisicao<ConsultoriasResposta>(`/publico/consultorias?${q}`, { semRenovar: true });
};
export const paginaDaConsultoria = (codigo: string) => requisicao<PaginaDaConsultoria>(daPagina(codigo), { semRenovar: true });
export const avaliacoesDaConsultoria = (codigo: string, pagina: number) =>
  requisicao<AvaliacoesResposta>(`${daPagina(codigo)}/avaliacoes?pagina=${pagina}`, { semRenovar: true });
/** Sem token (direto ao componente de imagem, por `urlDaApi`); `v` só troca a imagem guardada pelo navegador. */
export const caminhoDaCapaDaConsultoria = (codigo: string, versao: string | null, largura: LarguraDaImagem) =>
  `${daPagina(codigo)}/capa?largura=${largura}${versao ? `&v=${seg(versao)}` : ''}`;
export const caminhoDoResultado = (codigo: string, id: string, largura: LarguraDaImagem) =>
  `${daPagina(codigo)}/resultados/${seg(id)}?largura=${largura}`;
/** Igual ao "Quero conversar" do profissional (`api/profissionais`). */
export const queroConversarComAConsultoria = (codigo: string, corpo: {
  nome: string; whatsapp: string; ciencia: boolean; textoConsentimento: string; turnstileToken?: string;
}) => requisicao<{ mensagem: string; whatsapp: string | null }>(`${daPagina(codigo)}/interesse`, { metodo: 'POST', corpo, semRenovar: true });

// ---- Aluno ----

/** Sem login: o link vai ao e-mail e a resposta é a mesma exista a conta ou não. */
export const pedirLinkDeRetirada = (email: string, turnstileToken?: string) =>
  requisicao<{ mensagem: string }>('/publico/retirada-de-avaliacao/link', { metodo: 'POST', corpo: { email, turnstileToken }, semRenovar: true });
export interface OQueRetirar { avaliacao: boolean; fotos: boolean }
/** Só lê o que há para retirar (o token do link do e-mail, só no corpo): não apaga nem gasta o link. */
export const consultarLinkDeRetirada = (codigo: string) =>
  requisicao<OQueRetirar>('/publico/retirada-de-avaliacao/consulta', { metodo: 'POST', corpo: { codigo }, semRenovar: true });
/** O toque em confirmar: gasta o link. */
export const retirarPeloLink = (codigo: string, escolha: OQueRetirar) =>
  requisicao<void>('/publico/retirada-de-avaliacao', { metodo: 'POST', corpo: { codigo, ...escolha }, semRenovar: true });

export const minhaAvaliacao = () => requisicao<AvaliacaoDoAluno>('/aluno/avaliacao');
export const avaliarConsultoria = (corpo: { nota: number; texto: string; publicar: boolean; exibicao: Exibicao }) =>
  requisicao<AvaliacaoDoAluno>('/aluno/avaliacao', { metodo: 'PUT', corpo });
/** Funciona sempre, com o recurso desligado ou o acesso pausado; repetir é inofensivo. */
export const retirarAvaliacao = () => requisicao<void>('/aluno/avaliacao', { metodo: 'DELETE' });
/** `autorizadas: false` funciona sempre e apaga as imagens; tirar só o rosto apaga as que o mostram. */
export const autorizarFotosNaPagina = (autorizadas: boolean, comRosto: boolean) =>
  requisicao<AvaliacaoDoAluno>('/aluno/avaliacao/fotos', { metodo: 'PUT', corpo: { autorizadas, comRosto } });
export const baixarMeuResultado = (id: string) => requisicao<Blob>(`/aluno/avaliacao/resultados/${seg(id)}`, { binario: true, limiteMs: 30000 });

// ---- Equipe ----

export const paginaDaEquipe = () => requisicao<PaginaDaEquipe>('/vitrine/consultoria');
export const salvarPaginaDaEquipe = (corpo: PaginaDaEquipeCorpo) => requisicao<PaginaDaEquipe>('/vitrine/consultoria', { metodo: 'PUT', corpo });
export const publicarPaginaDaEquipe = (publicada: boolean) =>
  requisicao<PaginaDaEquipe>('/vitrine/consultoria/publicacao', { metodo: 'PUT', corpo: { publicada } });
export const baixarCapaDaPagina = () => requisicao<Blob>('/vitrine/consultoria/capa', { binario: true, limiteMs: 30000 });
export const trocarCapaDaPagina = (arquivo: FormData) =>
  requisicao<PaginaDaEquipe>('/vitrine/consultoria/capa', { metodo: 'PUT', corpoBruto: arquivo, limiteMs: 60000 });
export const removerCapaDaPagina = () => requisicao<void>('/vitrine/consultoria/capa', { metodo: 'DELETE' });
export const avaliacoesDaEquipe = () => requisicao<AvaliacoesDaEquipe>('/vitrine/consultoria/avaliacoes');
/** Na ordem em que aparecem; o que ficar de fora sai da página. 409 `AVALIACAO_MUDOU` se o aluno mexeu depois da leitura. */
export const escolherAvaliacoes = (avaliacoes: Pick<AvaliacaoDaEquipe, 'id' | 'atualizadaEm'>[]) =>
  requisicao<void>('/vitrine/consultoria/avaliacoes', { metodo: 'PUT', corpo: { avaliacoes } });
export const alunosComFotosAutorizadas = () => requisicao<AlunoAutorizado[]>('/vitrine/consultoria/autorizados');
export const resultadosDaEquipe = () => requisicao<ResultadoDaEquipe[]>('/vitrine/consultoria/resultados');
export const ordenarResultados = (ids: string[]) => requisicao<void>('/vitrine/consultoria/resultados/ordem', { metodo: 'PUT', corpo: { ids } });

const doAluno = (alunoId: string) => `/alunos/${seg(alunoId)}/vitrine-resultados`;
export const criarResultado = (alunoId: string, corpo: { fotoIds: string[]; ajustes: AjusteDaFoto[]; semRosto: boolean }) =>
  requisicao<ResultadoDaEquipe>(doAluno(alunoId), { metodo: 'POST', corpo, limiteMs: 60000 });
export const baixarResultado = (alunoId: string, id: string) =>
  requisicao<Blob>(`${doAluno(alunoId)}/${seg(id)}/imagem`, { binario: true, limiteMs: 30000 });
export const removerResultado = (alunoId: string, id: string) => requisicao<void>(`${doAluno(alunoId)}/${seg(id)}`, { metodo: 'DELETE' });
