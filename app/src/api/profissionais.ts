import { requisicao } from './cliente';
import type { MarcaDaLoja } from './vitrineTipos';

/**
 * Perfil profissional (equipe) e busca pública de profissionais (E6A). Contrato em `ProfissionaisDtos`; recusa do formulário é
 * 422 `PERFIL_PROFISSIONAL_INVALIDO` com `fieldErrors`, versão velha é 409 `CONFLITO_EDICAO`. Dinheiro em centavos.
 */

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
}

export interface PlanoDoPerfil {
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

/** Sem token (vai direto ao componente de imagem, por `urlDaApi`); `?v=` só para o navegador não mostrar a foto trocada. */
export const caminhoDaFotoDoProfissional = (codigo: string, versao?: string | null) =>
  `/publico/profissionais/${seg(codigo)}/foto${versao ? `?v=${seg(versao)}` : ''}`;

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
export const excluirPerfilProfissional = () => requisicao<void>('/perfil-profissional', { metodo: 'DELETE' });
/** Publicar exige perfil completo (422); retirar vale sempre, na hora. */
export const publicarPerfilProfissional = (publicado: boolean) =>
  requisicao<PerfilProfissional>('/perfil-profissional/publicacao', { metodo: 'PUT', corpo: { publicado } });
export const previaDoPerfilProfissional = () => requisicao<PerfilPublico>('/perfil-profissional/previa');
export const baixarFotoDoPerfil = () => requisicao<Blob>('/perfil-profissional/foto', { binario: true, limiteMs: 30000 });
export const trocarFotoDoPerfil = (arquivo: FormData) =>
  requisicao<PerfilProfissional>('/perfil-profissional/foto', { metodo: 'PUT', corpoBruto: arquivo, limiteMs: 60000 });
export const removerFotoDoPerfil = () => requisicao<void>('/perfil-profissional/foto', { metodo: 'DELETE' });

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
