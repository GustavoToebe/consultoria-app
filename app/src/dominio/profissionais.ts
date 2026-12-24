import { ErroApi } from '@plataforma/web';

import type {
  CartaoDoProfissional, FiltrosDeProfissionais, PerfilProfissional, PerfilProfissionalCorpo, PlanoDoPerfil,
} from '../api/profissionais';
import type { Periodicidade } from '../api/inscricoesTipos';
import type { PlataformaDoApp } from './financeiro';
import { centavosDaTela, centavosParaCampo, centavosParaTela, dataDaTela, dataParaTela, plural } from './formatos';
import { PERIODICIDADES } from './inscricoes';
import { NAO_ENCONTRADA, textoDaEspera, type TextosDoEstado } from './loja';
import { ehMarketplaceDesligado } from './marketplaceDesligado';
import { erroDoTelefonePais } from './telefone';
import { comoMostrarItem } from './vitrine';

/**
 * Perfil profissional e busca de profissionais (E6A): textos, filtros e a conferência do formulário (a API decide). O preço segue a
 * regra do item digital (`comoMostrarItem`, D6): no celular não aparece preço nem filtro por preço.
 */

export const TITULO_DA_BUSCA = 'Encontre um profissional';
export const TEXTO_DO_TOPO_DA_BUSCA = 'Profissionais de treino e dieta que publicaram o próprio perfil.';
export const CAMINHO_DA_BUSCA = '/profissionais';
export const caminhoDoProfissional = (codigo: string): `/profissionais/${string}` => `/profissionais/${codigo}`;

export const mostraPreco = (plataforma: PlataformaDoApp): boolean => comoMostrarItem('DIGITAL', plataforma).preco;

// ---- O que a tela mostra ----

/** "Online · Presencial em Toledo/PR"; nada marcado = nulo. */
export function ondeAtende(p: { atendeOnline: boolean; atendePresencial: boolean; cidade: string | null; uf: string | null }): string | null {
  const local = [p.cidade, p.uf].filter(Boolean).join('/');
  const partes = [p.atendeOnline ? 'Online' : null, p.atendePresencial ? (local ? `Presencial em ${local}` : 'Presencial') : null];
  return partes.filter(Boolean).join(' · ') || null;
}

/** "A partir de R$ 200,00 por mês"; sem preço publicado, ou no celular, nada (nunca zero nem "grátis"). */
export const precoDoPerfil = (centavos: number | null, plataforma: PlataformaDoApp): string | null =>
  centavos != null && mostraPreco(plataforma) ? `A partir de ${centavosParaTela(centavos)} por mês` : null;

/** "Consultoria mensal · Mensal · R$ 200,00"; no celular, sem o valor. */
export function textoDoPlanoDoPerfil(plano: PlanoDoPerfil, plataforma: PlataformaDoApp): string {
  const periodo = PERIODICIDADES[plano.periodicidade as Periodicidade] ?? null;
  const valor = plano.valorCentavos != null && mostraPreco(plataforma) ? centavosParaTela(plano.valorCentavos) : null;
  return [plano.nome, periodo, valor].filter(Boolean).join(' · ');
}

export const listaDeEspecialidades = (texto: string | null): string[] =>
  (texto ?? '').split(/[,;\n]/).map((t) => t.trim()).filter(Boolean);

/** O selo diz o que foi feito e quando, sem prometer mais que isso. */
export const seloDoRegistro = (conferidoEm: string | null): string | null =>
  conferidoEm ? `Registro conferido em ${dataParaTela(conferidoEm)}` : null;

export const contagemDeProfissionais = (mostrados: number, total: number): string =>
  mostrados < total ? `${mostrados} de ${plural(total, 'profissional', 'profissionais')}` : plural(mostrados, 'profissional', 'profissionais');

export const juntarProfissionais = (atuais: CartaoDoProfissional[], novos: CartaoDoProfissional[]): CartaoDoProfissional[] => {
  const jaTem = new Set(atuais.map((p) => p.codigo));
  return [...atuais, ...novos.filter((p) => !jaTem.has(p.codigo))];
};

/** Erro das páginas públicas (lista e perfil). Chave desligada (503) e 404 são o mesmo "não encontrada". */
export function falhaPublica(erro: unknown): TextosDoEstado & { podeTentarDeNovo: boolean } {
  if (ehMarketplaceDesligado(erro) || (erro instanceof ErroApi && erro.status === 404)) return { ...NAO_ENCONTRADA, podeTentarDeNovo: false };
  if (erro instanceof ErroApi && erro.status === 429) return { titulo: 'Muitas tentativas', texto: textoDaEspera(null), podeTentarDeNovo: true };
  if (erro instanceof ErroApi && erro.semConexao) return { titulo: 'Sem conexão', texto: 'Confira a internet e tente de novo.', podeTentarDeNovo: true };
  return { titulo: 'Não foi possível abrir a página', texto: 'Tente de novo.', podeTentarDeNovo: true };
}

// ---- Filtros da busca ----

export type Atendimento = 'online' | 'presencial';

export interface RascunhoDosFiltros {
  atendimento: Atendimento[];
  uf: string | null;
  cidade: string;
  especialidade: string;
  precoAte: string;
}

export const SEM_FILTROS: RascunhoDosFiltros = { atendimento: [], uf: null, cidade: '', especialidade: '', precoAte: '' };

export function filtrosDaBusca(r: RascunhoDosFiltros, plataforma: PlataformaDoApp): FiltrosDeProfissionais {
  return {
    online: r.atendimento.includes('online') || undefined,
    presencial: r.atendimento.includes('presencial') || undefined,
    uf: r.uf || undefined,
    cidade: r.cidade.trim() || undefined,
    especialidade: r.especialidade.trim() || undefined,
    precoAte: mostraPreco(plataforma) ? centavosDaTela(r.precoAte) || undefined : undefined,
  };
}

export const temFiltro = (f: FiltrosDeProfissionais): boolean => Object.values(f).some((v) => v !== undefined && v !== null);

// ---- "Quero conversar" ----

export function errosDoContato(nome: string, whatsapp: string, ciencia: boolean): { nome?: string; whatsapp?: string; ciencia?: string } {
  const erros: { nome?: string; whatsapp?: string; ciencia?: string } = {};
  if (nome.trim().length < 2) erros.nome = 'Informe seu nome.';
  const telefone = whatsapp.trim() ? erroDoTelefonePais(whatsapp) : 'Informe seu WhatsApp.';
  if (telefone) erros.whatsapp = telefone;
  if (!ciencia) erros.ciencia = 'Marque a autorização para enviar.';
  return erros;
}

// ---- O formulário do profissional ----

export interface RascunhoDoPerfil {
  nomePublico: string;
  apresentacao: string;
  formacao: string;
  especialidades: string;
  atendeOnline: boolean;
  atendePresencial: boolean;
  cidade: string;
  uf: string | null;
  preco: string;
  mostrarPlanos: boolean;
  avaliacaoInicial: string;
  whatsapp: string;
  registroProfissional: string;
}

export const rascunhoDoPerfil = (p: PerfilProfissional): RascunhoDoPerfil => ({
  nomePublico: p.nomePublico,
  apresentacao: p.apresentacao ?? '',
  formacao: p.formacao ?? '',
  especialidades: p.especialidades ?? '',
  atendeOnline: p.atendeOnline,
  atendePresencial: p.atendePresencial,
  cidade: p.cidade ?? '',
  uf: p.uf,
  preco: centavosParaCampo(p.precoMensalCentavos),
  mostrarPlanos: p.mostrarPlanos,
  avaliacaoInicial: p.avaliacaoInicial ?? '',
  whatsapp: p.whatsapp ?? '',
  registroProfissional: p.registroProfissional ?? '',
});

export function corpoDoPerfil(r: RascunhoDoPerfil, versao: number | null): PerfilProfissionalCorpo {
  const { preco, ...campos } = r;
  return { ...campos, precoMensalCentavos: centavosDaTela(preco), versao: versao ?? undefined };
}

export const perfilMudou = (r: RascunhoDoPerfil, gravado: PerfilProfissional): boolean =>
  JSON.stringify(r) !== JSON.stringify(rascunhoDoPerfil(gravado));

export const LIMITES_DO_PERFIL = {
  nomePublico: 120, apresentacao: 1000, formacao: 500, especialidades: 200, cidade: 80, avaliacaoInicial: 200, registroProfissional: 40,
} as const;

/** O que falta no perfil gravado para publicar (a API confere de novo): vazio = pode. */
export function faltaParaPublicar(p: PerfilProfissional): string | null {
  if (p.id === null) return 'Salve o perfil antes de publicar.';
  if (!p.atendeOnline && !p.atendePresencial) return 'Marque atendimento online, presencial ou os dois e salve.';
  if (p.atendePresencial && (!p.cidade || !p.uf)) return 'Informe a cidade e o estado do atendimento presencial e salve.';
  return null;
}

export function situacaoDaConferencia(p: Pick<PerfilProfissional, 'verificacao' | 'registroProfissional'>): string {
  if (!p.registroProfissional) return 'Sem registro profissional informado.';
  if (!p.verificacao) return 'Registro ainda não conferido: a página mostra o número, sem o selo.';
  const ate = dataParaTela(p.verificacao.validaAte);
  return p.verificacao.vigente
    ? `Registro conferido em ${dataParaTela(p.verificacao.verificadoEm)}, válido até ${ate}.`
    : `A conferência venceu em ${ate}: a página está sem o selo.`;
}

/** Os dois campos da conferência (suporte); a API confere o prazo (de hoje até dois anos). */
export function conferenciaDaTela(fonte: string, validaAte: string): { fonte: string; validaAte: string } | null {
  const data = dataDaTela(validaAte);
  return fonte.trim() && data ? { fonte: fonte.trim(), validaAte: data } : null;
}
