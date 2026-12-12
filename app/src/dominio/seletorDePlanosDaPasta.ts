import type { PlanoResumo, TipoPlano } from '../api/tipos';
import { hojeIso } from './formatos';
import { linhaDoPlano, type SeloDaLinhaDoPlano } from './linhaDoPlano';
import { TIPOS_DA_PASTA, type PlanosDaPasta } from './publicarPasta';

/**
 * Regras puras do seletor "Treino · Dieta · Mobilidade" no cabeçalho dos editores do aluno (pedido de 11/12): trocar entre
 * os planos da MESMA pasta sem voltar à Folha da pasta. Só navegação: nada de regra nem dado novo. Sem React e sem HTTP.
 */

/** "Não criado": selo neutro (apagado), o que a pasta ainda não tem daquele tipo. */
export const SELO_NAO_CRIADO: SeloDaLinhaDoPlano = { texto: 'Não criado', tipo: 'neutro', agendado: false };

const ROTULO: Record<TipoPlano, string> = { treino: 'Treino', dieta: 'Dieta', mobilidade: 'Mobilidade' };
const CRIAR: Record<TipoPlano, string> = { treino: 'Criar treino nesta pasta', dieta: 'Criar dieta nesta pasta', mobilidade: 'Criar mobilidade nesta pasta' };
const NENHUM: Record<TipoPlano, string> = { treino: 'Nenhum treino nesta pasta.', dieta: 'Nenhuma dieta nesta pasta.', mobilidade: 'Nenhuma mobilidade nesta pasta.' };

export interface PlanoNoSeletor {
  id: string;
  titulo: string;
  /** O mesmo selo da linha do plano na Folha da pasta (`linhaDoPlano`); nulo = publicado fora de uso, sem selo lá também. */
  selo: SeloDaLinhaDoPlano | null;
  atual: boolean;
}

/** O que tocar na opção faz. */
export type AcaoDaOpcao =
  /** Um plano só, que não é o aberto: abre o editor dele. */
  | { tipo: 'abrir'; planoId: string }
  /** Um plano só, e é o aberto: nada a fazer. */
  | { tipo: 'atual' }
  /** Mais de um plano do tipo: menu com cada um (título + selo), o aberto marcado. */
  | { tipo: 'menu'; planos: PlanoNoSeletor[] }
  /** Nenhum plano e a pessoa pode criar: menu com "Criar … nesta pasta" (a mesma ação do "Nova …" da Folha da pasta). */
  | { tipo: 'criar'; rotulo: string }
  /** Lista ainda a caminho. */
  | { tipo: 'carregando' }
  /** Nada a abrir: lista que falhou, ou nenhum plano sem poder criar. O motivo vai na dica da opção. */
  | { tipo: 'indisponivel'; motivo: string };

export interface OpcaoDoSeletor {
  tipo: TipoPlano;
  rotulo: string;
  /** Estado do tipo NA PASTA: o selo do plano (ou do aberto, quando há vários), "Não criado" ou nenhum. */
  selo: SeloDaLinhaDoPlano | null;
  /** O tipo do plano aberto: a opção marcada. */
  atual: boolean;
  acao: AcaoDaOpcao;
}

export interface EntradaDoSeletor {
  /** Planos da pasta por tipo (`planosDaPasta`); `null` = lista desconhecida (a caminho, falhou ou sem permissão de ler). */
  planos: PlanosDaPasta;
  /** O plano aberto no editor (mais novo que a lista: o selo dele vem daqui). */
  atual: { tipo: TipoPlano; plano: PlanoResumo };
  /** A pessoa lê o tipo (permissão de ler e, na mobilidade, a funcionalidade); o tipo do plano aberto sempre aparece. */
  le: (tipo: TipoPlano) => boolean;
  /** A pessoa pode criar plano do tipo (`podeCriarPlano`, a regra do "Nova …" da Folha). */
  podeCriar: (tipo: TipoPlano) => boolean;
  /** Tipos cuja lista falhou ao carregar. */
  falhou: Partial<Record<TipoPlano, boolean>>;
}

/** Vários planos de um tipo que não é o aberto: o selo que pede atenção vence o "Publicado", que vence os demais. */
function seloDoGrupo(planos: readonly PlanoNoSeletor[]): SeloDaLinhaDoPlano | null {
  const selos = planos.map((p) => p.selo).filter((s): s is SeloDaLinhaDoPlano => s !== null);
  return selos.find((s) => s.tipo === 'atencao') ?? selos.find((s) => s.tipo === 'sucesso') ?? selos[0] ?? null;
}

/**
 * As opções do seletor, na ordem treino, dieta, mobilidade, ou `null` quando ele não aparece (plano fora de pasta). Tipo
 * que a pessoa não lê fica de fora, menos o do plano aberto.
 */
export function opcoesDoSeletorDePlanos(e: EntradaDoSeletor, hoje: string = hojeIso()): OpcaoDoSeletor[] | null {
  const pastaId = e.atual.plano.pastaId;
  if (!pastaId) return null;
  return TIPOS_DA_PASTA.filter((tipo) => tipo === e.atual.tipo || e.le(tipo)).map((tipo): OpcaoDoSeletor => {
    const ehAtual = tipo === e.atual.tipo;
    const base = { tipo, rotulo: ROTULO[tipo], atual: ehAtual };
    const lista = e.planos[tipo];
    // O plano aberto entra sempre (lista a caminho ou velha), no lugar do da lista, que pode estar desatualizado.
    const aberto = e.atual.plano;
    const conhecida = !ehAtual ? lista
      : lista?.some((p) => p.id === aberto.id) ? lista.map((p) => (p.id === aberto.id ? aberto : p)) : [...(lista ?? []), aberto];
    if (!conhecida) {
      return e.falhou[tipo]
        ? { ...base, selo: null, acao: { tipo: 'indisponivel', motivo: 'Não foi possível carregar os planos deste tipo.' } }
        : { ...base, selo: null, acao: { tipo: 'carregando' } };
    }
    if (!conhecida.length) {
      return { ...base, selo: SELO_NAO_CRIADO, acao: e.podeCriar(tipo) ? { tipo: 'criar', rotulo: CRIAR[tipo] } : { tipo: 'indisponivel', motivo: NENHUM[tipo] } };
    }
    const planos = conhecida.map((p) => ({ id: p.id, titulo: p.titulo, selo: linhaDoPlano(p, hoje).selo, atual: p.id === e.atual.plano.id }));
    if (planos.length === 1) {
      return { ...base, selo: planos[0].selo, acao: planos[0].atual ? { tipo: 'atual' } : { tipo: 'abrir', planoId: planos[0].id } };
    }
    const doAberto = planos.find((p) => p.atual);
    return { ...base, selo: doAberto ? doAberto.selo : seloDoGrupo(planos), acao: { tipo: 'menu', planos } };
  });
}

/**
 * O ponto de estado de cada opção do seletor (11/12, larguras fixas): todas as opções o mostram o tempo todo, no lugar do
 * selo com texto (o texto vai na dica e no nome acessível). Âmbar = rascunho ou alteração por publicar; verde = publicado;
 * verde vazado = publicado com liberação agendada; anel apagado = não criado. Sem selo (lista a caminho, ou publicado fora
 * de uso, que também não tem selo na Folha), nenhum ponto: o lugar fica reservado.
 */
export type PontoDoSeletor = 'rascunho' | 'publicado' | 'agendado' | 'naoCriado';

export function pontoDoSelo(selo: SeloDaLinhaDoPlano | null): PontoDoSeletor | null {
  if (!selo) return null;
  if (selo === SELO_NAO_CRIADO || selo.texto === SELO_NAO_CRIADO.texto) return 'naoCriado';
  if (selo.agendado) return 'agendado';
  if (selo.tipo === 'atencao') return 'rascunho';
  if (selo.tipo === 'sucesso') return 'publicado';
  return null;
}
