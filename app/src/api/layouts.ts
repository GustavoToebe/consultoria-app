import type { TagLayout, TipoEnvio, TipoLayout } from '../dominio/tagsDeLayout';
import { requisicao } from './cliente';

export interface LayoutDeEnvio {
  id: string;
  nome: string;
  tipoLayout: TipoLayout;
  tipoEnvio: TipoEnvio;
  assunto: string | null;
  conteudo: string;
  metaModeloNome: string | null;
  metaModeloIdioma: string | null;
  metaVariaveis: string[] | null;
  ativo: boolean;
  padrao: boolean;
  versao: number;
  atualizadoEm: string;
}

export interface LayoutRequest {
  nome: string;
  tipoLayout: TipoLayout;
  tipoEnvio: TipoEnvio;
  assunto?: string | null;
  conteudo: string;
  metaModeloNome?: string | null;
  metaModeloIdioma?: string | null;
  metaVariaveis?: string[] | null;
  ativo: boolean;
  padrao: boolean;
  versao?: number | null;
}

export interface TemplateMetaAprovado {
  nome: string;
  idioma: string;
  categoria: string;
  cabecalho: string | null;
  corpo: string;
  rodape: string | null;
  quantidadeVariaveis: number;
}

export interface CatalogoMetaWhatsAppResponse {
  whatsappHabilitado: boolean;
  conectado: boolean;
  phoneNumberId: string | null;
  numeroExibicao: string | null;
  nomeVerificado: string | null;
  metaIndisponivel: boolean;
  templates: TemplateMetaAprovado[];
}

export interface PreVisualizarLayoutRequest {
  tipoLayout: TipoLayout;
  tipoEnvio: TipoEnvio;
  assunto?: string | null;
  conteudo: string;
  metaVariaveis?: string[] | null;
}

export interface PreVisualizarLayoutResponse {
  assunto: string | null;
  conteudo: string;
}

export interface FiltrosDeLayouts {
  tipoLayout?: TipoLayout | null;
  tipoEnvio?: TipoEnvio | null;
  ativo?: boolean | null;
  busca?: string;
}

function queryDeFiltros(filtros?: FiltrosDeLayouts): string {
  if (!filtros) return '';
  const params = new URLSearchParams();
  if (filtros.tipoLayout) params.set('tipoLayout', filtros.tipoLayout);
  if (filtros.tipoEnvio) params.set('tipoEnvio', filtros.tipoEnvio);
  if (filtros.ativo !== null && filtros.ativo !== undefined) params.set('ativo', String(filtros.ativo));
  const busca = filtros.busca?.trim();
  if (busca) params.set('busca', busca);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const listarLayouts = (filtros?: FiltrosDeLayouts) =>
  requisicao<LayoutDeEnvio[]>(`/layouts${queryDeFiltros(filtros)}`, { semCache: true });

export const listarLayoutsAtivos = (tipoLayout: TipoLayout, tipoEnvio?: TipoEnvio) => {
  const params = new URLSearchParams({ tipoLayout });
  if (tipoEnvio) params.set('tipoEnvio', tipoEnvio);
  return requisicao<LayoutDeEnvio[]>(`/layouts/ativos?${params.toString()}`, { semCache: true });
};

export const obterLayout = (id: string) =>
  requisicao<LayoutDeEnvio>(`/layouts/${encodeURIComponent(id)}`, { semCache: true });

export const listarTagsDoLayout = (tipoLayout: TipoLayout) =>
  requisicao<TagLayout[]>(`/layouts/tags?tipoLayout=${encodeURIComponent(tipoLayout)}`, { semCache: true });

export const preVisualizarLayout = (corpo: PreVisualizarLayoutRequest) =>
  requisicao<PreVisualizarLayoutResponse>('/layouts/pre-visualizar', { metodo: 'POST', corpo });

export const listarTemplatesMetaAprovados = () =>
  requisicao<CatalogoMetaWhatsAppResponse>('/layouts/whatsapp-oficial/templates', { semCache: true });

export const criarLayout = (corpo: LayoutRequest) =>
  requisicao<LayoutDeEnvio>('/layouts', { metodo: 'POST', corpo });

export const atualizarLayout = (id: string, corpo: LayoutRequest) =>
  requisicao<LayoutDeEnvio>(`/layouts/${encodeURIComponent(id)}`, { metodo: 'PUT', corpo });

export const definirLayoutPadrao = (id: string, versao?: number) =>
  requisicao<LayoutDeEnvio>(
    `/layouts/${encodeURIComponent(id)}/padrao${versao !== undefined ? `?versao=${encodeURIComponent(String(versao))}` : ''}`,
    { metodo: 'POST' },
  );

export const excluirLayout = (id: string, versao?: number) =>
  requisicao<void>(
    `/layouts/${encodeURIComponent(id)}${versao !== undefined ? `?versao=${encodeURIComponent(String(versao))}` : ''}`,
    { metodo: 'DELETE' },
  );
