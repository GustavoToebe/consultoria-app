import { requisicao } from './cliente';
import type { MarcaDaLoja } from './vitrineTipos';

/**
 * Perfil profissional (equipe) e busca pública de profissionais (E6A). Contrato em `ProfissionaisDtos`; recusa do formulário é
 * 422 `PERFIL_PROFISSIONAL_INVALIDO` com `fieldErrors`, versão velha é 409 `CONFLITO_EDICAO`. Dinheiro em centavos.
 */

/** Códigos aceitos pela API em "O que você recebe"; o rótulo de cada um está em `dominio/paginaDoProfissional`. */
export type IconeDaOferta = 'TREINO' | 'DIETA' | 'ACOMPANHAMENTO' | 'CONVERSA' | 'VIDEO' | 'AGENDA' | 'EVOLUCAO' | 'APLICATIVO' | 'OUTRO';
export interface ItemDaOferta {
  icone: IconeDaOferta;
  texto: string;
}

/** O que o formulário grava (o estado inteiro). `versao` ausente só na primeira gravação. */
export interface PerfilProfissionalCorpo {
  nomePublico: string;
  apresentacao: string;
  formacao: string;
  especialidades: string;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string;
  uf: string | null;
  precoMensalCentavos: number | null;
  mostrarPlanos: boolean;
  avaliacaoInicial: string;
  whatsapp: string;
  registroProfissional: string;
  oferta: ItemDaOferta[];
  planoDestacadoId: string | null;
  versao?: number;
}

export interface VerificacaoDoRegistro {
  verificadoEm: string;
  validaAte: string;
  fonte: string;
  vigente: boolean;
}

/** O perfil para a equipe. `id`, `codigo` e `versao` nulos = nunca salvo (vem só o nome do cadastro). */
export interface PerfilProfissional {
  id: string | null;
  codigo: string | null;
  publicado: boolean;
  nomePublico: string;
  apresentacao: string | null;
  formacao: string | null;
  especialidades: string | null;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string | null;
  uf: string | null;
  precoMensalCentavos: number | null;
  mostrarPlanos: boolean;
  avaliacaoInicial: string | null;
  whatsapp: string | null;
  registroProfissional: string | null;
  verificacao: VerificacaoDoRegistro | null;
  temFoto: boolean;
  fotoAtualizadaEm: string | null;
  versao: number | null;
  oferta: ItemDaOferta[];
  planoDestacadoId: string | null;
  temCapa: boolean;
  capaAtualizadaEm: string | null;
  /** O nome do link `/t/<endereco>` em uso; trocar é `escolherEndereco`, à parte de "Salvar". */
  endereco: string | null;
}

export interface PlanoDoPerfil {
  nome: string;
  periodicidade: string;
  valorCentavos: number | null;
  destaque: boolean;
}

/** Plano que o treinador pode destacar (`GET /perfil-profissional/planos`, pede `FINANCEIRO_LER`). */
export interface PlanoParaDestacar {
  id: string;
  nome: string;
  periodicidade: string;
  valorCentavos: number | null;
}

/** A página pública (e a prévia). Sem o WhatsApp: o número só vem depois do consentimento. */
export interface PerfilPublico {
  /** Links de reserva ativos do profissional (`/reservar/<codigo>`). */
  atendimentos?: { codigo: string; nome: string; duracaoMinutos: number }[];
  codigo: string;
  nome: string;
  apresentacao: string | null;
  formacao: string | null;
  especialidades: string | null;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string | null;
  uf: string | null;
  precoMensalCentavos: number | null;
  avaliacaoInicial: string | null;
  registroProfissional: string | null;
  /** Só vem com a conferência vigente (o selo). */
  registroConferidoEm: string | null;
  temFoto: boolean;
  fotoAtualizadaEm: string | null;
  temWhatsapp: boolean;
  planos: PlanoDoPerfil[];
  marca: MarcaDaLoja;
  codigoDaLoja: string | null;
  textoConsentimento: string;
  oferta: ItemDaOferta[];
  /** Sem capa, a página usa a cor da consultoria (`marca.corPrimaria`). */
  temCapa: boolean;
  capaAtualizadaEm: string | null;
  /** O nome do link `/t/<endereco>`; nulo sem um escolhido. */
  endereco: string | null;
}

export interface CartaoDoProfissional {
  codigo: string;
  nome: string;
  especialidades: string | null;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string | null;
  uf: string | null;
  precoMensalCentavos: number | null;
  registroConferidoEm: string | null;
  temFoto: boolean;
  fotoAtualizadaEm: string | null;
  consultoria: string;
}

export interface ProfissionaisResposta {
  profissionais: CartaoDoProfissional[];
  total: number;
  pagina: number;
  tamanho: number;
}

export interface FiltrosDeProfissionais {
  online?: boolean;
  presencial?: boolean;
  uf?: string | null;
  cidade?: string;
  especialidade?: string;
  comPreco?: boolean;
  precoAte?: number | null;
  /** O campo único "Cidade, objetivo ou nome". */
  busca?: string;
}

const seg = (valor: string) => encodeURIComponent(valor);

// ---- Público ----

export const buscarProfissionais = (filtros: FiltrosDeProfissionais, pagina: number) => {
  const q = Object.entries({ ...filtros, pagina })
    .filter(([, v]) => v !== undefined && v !== null && v !== false && v !== '')
    .map(([k, v]) => `${k}=${seg(String(v))}`)
    .join('&');
  return requisicao<ProfissionaisResposta>(`/publico/profissionais${q ? `?${q}` : ''}`, { semRenovar: true });
};

export const perfilPublicoDoProfissional = (codigo: string) =>
  requisicao<PerfilPublico>(`/publico/profissionais/${seg(codigo)}`, { semRenovar: true });

/** Para onde um `/t/<nome>` leva; `endereco` é o nome atual (diferente do pedido num link antigo). 404 como a página. */
export const enderecoPublico = (nome: string) =>
  requisicao<{ codigo: string; endereco: string }>(`/publico/enderecos/${seg(nome)}`, { semRenovar: true });

/** Largura pedida à API nas imagens públicas (4G); sem ela vai o arquivo inteiro. */
export type LarguraDaImagem = 480 | 800 | 1200;

const imagemPublica = (codigo: string, qual: 'foto' | 'capa', versao?: string | null, largura?: LarguraDaImagem) => {
  const q = [largura ? `largura=${largura}` : null, versao ? `v=${seg(versao)}` : null].filter(Boolean).join('&');
  return `/publico/profissionais/${seg(codigo)}/${qual}${q ? `?${q}` : ''}`;
};

/** Sem token (vai direto ao componente de imagem, por `urlDaApi`); `?v=` só para o navegador não mostrar a foto trocada. */
export const caminhoDaFotoDoProfissional = (codigo: string, versao?: string | null, largura?: LarguraDaImagem) =>
  imagemPublica(codigo, 'foto', versao, largura);
export const caminhoDaCapaDoProfissional = (codigo: string, versao?: string | null, largura?: LarguraDaImagem) =>
  imagemPublica(codigo, 'capa', versao, largura);

/**
 * 202 com o WhatsApp do profissional (nulo se ele não informou). 400 `CIENCIA_OBRIGATORIA` sem o consentimento; 409
 * `CONSENTIMENTO_MUDOU` se o texto visto já não é o atual.
 */
export const queroConversar = (codigo: string, corpo: {
  nome: string; whatsapp: string; ciencia: boolean; textoConsentimento: string; turnstileToken?: string;
}) =>
  requisicao<{ mensagem: string; whatsapp: string | null }>(`/publico/profissionais/${seg(codigo)}/interesse`, {
    metodo: 'POST',
    corpo,
    semRenovar: true,
  });

// ---- Equipe ----

export const meuPerfilProfissional = () => requisicao<PerfilProfissional>('/perfil-profissional');
export const salvarPerfilProfissional = (corpo: PerfilProfissionalCorpo) =>
  requisicao<PerfilProfissional>('/perfil-profissional', { metodo: 'PUT', corpo });
/**
 * Escolhe o link com nome (o perfil precisa estar salvo; não pede `versao` nem muda a dele). Formato, reservado, em uso e o
 * limite de 5 por pessoa voltam como 422 em `fieldErrors.endereco`. Os nomes anteriores seguem levando à página.
 */
export const escolherEndereco = (endereco: string) =>
  requisicao<PerfilProfissional>('/perfil-profissional/endereco', { metodo: 'PUT', corpo: { endereco } });
export const excluirPerfilProfissional = () => requisicao<void>('/perfil-profissional', { metodo: 'DELETE' });
/** Publicar exige perfil completo (422); retirar vale sempre, na hora. */
export const publicarPerfilProfissional = (publicado: boolean) =>
  requisicao<PerfilProfissional>('/perfil-profissional/publicacao', { metodo: 'PUT', corpo: { publicado } });
export const previaDoPerfilProfissional = () => requisicao<PerfilPublico>('/perfil-profissional/previa');
export const baixarFotoDoPerfil = () => requisicao<Blob>('/perfil-profissional/foto', { binario: true, limiteMs: 30000 });
export const trocarFotoDoPerfil = (arquivo: FormData) =>
  requisicao<PerfilProfissional>('/perfil-profissional/foto', { metodo: 'PUT', corpoBruto: arquivo, limiteMs: 60000 });
export const removerFotoDoPerfil = () => requisicao<void>('/perfil-profissional/foto', { metodo: 'DELETE' });
export const baixarCapaDoPerfil = () => requisicao<Blob>('/perfil-profissional/capa', { binario: true, limiteMs: 30000 });
export const trocarCapaDoPerfil = (arquivo: FormData) =>
  requisicao<PerfilProfissional>('/perfil-profissional/capa', { metodo: 'PUT', corpoBruto: arquivo, limiteMs: 60000 });
export const removerCapaDoPerfil = () => requisicao<void>('/perfil-profissional/capa', { metodo: 'DELETE' });
export const planosDoPerfilProfissional = () => requisicao<PlanoParaDestacar[]>('/perfil-profissional/planos');

export const perfisProfissionaisDaEquipe = () => requisicao<PerfilProfissional[]>('/perfis-profissionais');
export const retirarPerfilProfissional = (id: string) =>
  requisicao<PerfilProfissional>(`/perfis-profissionais/${seg(id)}/publicacao`, { metodo: 'DELETE' });
/** Só na sessão de suporte da plataforma. `validaAte` AAAA-MM-DD. */
export const conferirRegistroProfissional = (id: string, corpo: {
  registroProfissional: string; fonte: string; validaAte: string; versao: number;
}) =>
  requisicao<PerfilProfissional>(`/perfis-profissionais/${seg(id)}/verificacao`, { metodo: 'PUT', corpo });
export const removerConferenciaDoRegistro = (id: string) =>
  requisicao<PerfilProfissional>(`/perfis-profissionais/${seg(id)}/verificacao`, { metodo: 'DELETE' });
