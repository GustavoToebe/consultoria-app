import type { FiltroAtualizacoes } from '../api/agendaTipos';
import type { OrdemDasAtualizacoes, SituacaoAtualizacao } from '../api/tipos';
import { periodoDoEndereco, periodoParaEndereco, SEM_PERIODO, temPeriodo, textoDoPeriodo, type Parametro, type Periodo } from './filtrosComuns';
import {
  lerResponsaveis, MEUS, opcoesDeResponsaveis, responsaveisParaApi, responsaveisParaEndereco, SEM_RESPONSAVEL, textoDosResponsaveis,
} from './responsaveisDoFiltro';

/**
 * Filtros da lista de atualizações (`docs/planos/filtros-nas-listas.md`, D5 e lote 2). A situação continua nas abas
 * (`?situacao=`); a barra traz os responsáveis (vários: Meus alunos, pessoas, Sem responsável) e o período, no endereço
 * (`?meus=true` ou `?responsavel=<id>,nenhum`, `?de=&ate=`), e a busca pelo nome, que vai à API (digitada, na tela).
 * O período só vai em par. As abas contam com os mesmos filtros (`GET /atualizacoes/contagens`). Com as regras de atenção,
 * `?comAtencao=true` deixa só as com pontos de atenção (lista, página e contagens). Funções puras.
 */
export { MEUS, SEM_RESPONSAVEL };
/** A rota aceita até 366 dias. */
export const MAXIMO_DIAS = 366;

/** O "Ordenar por" de "Para revisar" (na lista e no endereço, `?ordem=`; não é filtro do painel). */
export const ORDENS: readonly { valor: OrdemDasAtualizacoes; rotulo: string; texto: string }[] = [
  { valor: 'ENVIO', rotulo: 'Mais tempo esperando', texto: 'Quem espera há mais tempo primeiro.' },
  { valor: 'FIM_DA_PASTA', rotulo: 'Fim da pasta', texto: 'Pelo fim da pasta, do mais antigo para o mais novo.' },
  { valor: 'NOME', rotulo: 'Nome', texto: 'Pelo nome do aluno, de A a Z.' },
];
/** As outras abas não têm envio: a API as ordena pela data da atualização. */
export const TEXTO_DA_ORDEM_POR_DATA = 'Pela data da atualização, da mais antiga para a mais nova.';

/** A ordem em vigor; nula fora de "Para revisar" (só ela tem o "Ordenar por"). */
export const ordemDaLista = (situacao: SituacaoAtualizacao, ordem: Parametro) =>
  situacao !== 'PARA_REVISAR' ? null : ORDENS.find((o) => o.valor === (Array.isArray(ordem) ? ordem[0] : ordem)) ?? ORDENS[0];

export interface FiltrosDeAtualizacoes {
  /** `MEUS`, `SEM_RESPONSAVEL` e ids de membros. Vazio = todos. */
  responsaveis: string[];
  periodo: Periodo;
  /** Só as com pontos de atenção (regras de atenção, C5; `?comAtencao=true`). Ausente = todas. */
  comAtencao?: boolean;
}

export type ChaveDoFiltro = 'responsavel' | 'periodo' | 'atencao';

export const SEM_FILTROS: FiltrosDeAtualizacoes = { responsaveis: [], periodo: SEM_PERIODO };

export const CHAVES_DO_ENDERECO = ['meus', 'responsavel', 'de', 'ate', 'comAtencao'] as const;

export interface ParametrosDoEndereco {
  meus?: Parametro;
  responsavel?: Parametro;
  de?: Parametro;
  ate?: Parametro;
  comAtencao?: Parametro;
}

export const TEXTO_DO_FILTRO_DE_ATENCAO = 'Só com pontos de atenção';

/**
 * `atencaoDisponivel`: chave `regrasAtencaoHabilitada` ligada e a pessoa vê as atualizações (a tela decide). Sem ela o
 * `comAtencao` do endereço é ignorado (falha fechada: não vai à API nem vira chip).
 */
export function lerDoEndereco(q: ParametrosDoEndereco, atencaoDisponivel = false): FiltrosDeAtualizacoes {
  const comAtencao = atencaoDisponivel && (Array.isArray(q.comAtencao) ? q.comAtencao[0] : q.comAtencao) === 'true';
  return {
    responsaveis: lerResponsaveis(q.meus, q.responsavel), periodo: periodoDoEndereco(q.de, q.ate, true, MAXIMO_DIAS),
    ...(comAtencao ? { comAtencao: true } : {}),
  };
}

export function paraEndereco(f: FiltrosDeAtualizacoes): Record<string, string> {
  return { ...responsaveisParaEndereco(f.responsaveis), ...periodoParaEndereco(f.periodo), ...(f.comAtencao ? { comAtencao: 'true' } : {}) };
}

/** O `meus` e o filtro de `listarAtualizacoes`/`contagensAtualizacoes` (a rota recusa `meus` junto de `responsavel`). */
export function pedidoDaApi(f: FiltrosDeAtualizacoes, busca: string, usuarioId: string | null | undefined): { meus: boolean; filtro: FiltroAtualizacoes } {
  const r = responsaveisParaApi(f.responsaveis, usuarioId);
  const termo = busca.trim();
  return {
    meus: r.meus,
    filtro: {
      ...(r.responsavel.length ? { responsavel: r.responsavel } : {}),
      ...(termo ? { busca: termo } : {}),
      ...(f.periodo.de && f.periodo.ate ? { de: f.periodo.de, ate: f.periodo.ate } : {}),
      ...(f.comAtencao ? { comAtencao: true } : {}),
    },
  };
}

export const chaveDosFiltros = (f: FiltrosDeAtualizacoes, busca = '') =>
  JSON.stringify([[...f.responsaveis].sort(), f.periodo.de, f.periodo.ate, busca.trim(), f.comAtencao === true]);

export interface ChipDeFiltro { chave: ChaveDoFiltro; texto: string }

export function chipsDosFiltros(f: FiltrosDeAtualizacoes, nomeDe: (id: string) => string | null = () => null): ChipDeFiltro[] {
  return [
    ...(f.responsaveis.length ? [{ chave: 'responsavel' as const, texto: `Responsável: ${textoDosResponsaveis(f.responsaveis, nomeDe)}` }] : []),
    ...(temPeriodo(f.periodo) ? [{ chave: 'periodo' as const, texto: `Data: ${textoDoPeriodo(f.periodo)}` }] : []),
    ...(f.comAtencao ? [{ chave: 'atencao' as const, texto: TEXTO_DO_FILTRO_DE_ATENCAO }] : []),
  ];
}

export function semOFiltro(f: FiltrosDeAtualizacoes, chave: ChaveDoFiltro): FiltrosDeAtualizacoes {
  if (chave === 'atencao') { const { comAtencao: _, ...resto } = f; return resto; }
  return chave === 'responsavel' ? { ...f, responsaveis: [] } : { ...f, periodo: SEM_PERIODO };
}

/** Meus alunos, as outras pessoas da equipe (por nome) e Sem responsável; nada marcado = todos. */
export const opcoesDeResponsavel = (pessoas: readonly { id: string; nome: string }[], usuarioId: string | null | undefined) =>
  opcoesDeResponsaveis(pessoas, usuarioId);
