import type { SituacaoCompromisso } from '../api/agendaTipos';
import type { Preferencias } from './preferencias';
import { lerSituacoes, OPCOES_SITUACAO, parametroDasSituacoes } from './agendaPresencial';

/**
 * Filtros da Agenda no painel "Filtros da agenda" (`docs/planos/filtros-laterais.md`): o responsável (toda a equipe, só os
 * meus ou um membro, nas três fontes; D19 da agenda) e a situação dos compromissos (várias). No endereço ficam como sempre
 * (`?meus=true`, `?membro=<id>`, `?situacao=AGENDADO,FALTOU`); o rascunho do painel nunca vai para lá.
 */
export interface FiltrosDaAgenda {
  /** `''` = toda a equipe, `'meus'` = só os meus, senão o id do membro. */
  responsavel: string;
  situacoes: SituacaoCompromisso[];
}
export type ChaveDoFiltroDaAgenda = keyof FiltrosDaAgenda;

/** O que o mesmo painel guarda na preferência da pessoa, e não no endereço (22/12): como o calendário se mostra, sem filtrar nada. */
export type ExibicaoDaAgenda = Pick<Preferencias, 'agruparAtualizacoes' | 'horarioDeTrabalho'>;
/** O rascunho do painel "Filtros da agenda". */
export type PainelDaAgenda = FiltrosDaAgenda & ExibicaoDaAgenda;

/** Troca o começo do horário de trabalho; o fim é empurrado quando fica antes dele. */
export const comInicioDoTrabalho = (h: ExibicaoDaAgenda['horarioDeTrabalho'], inicio: number) => ({ inicio, fim: Math.max(h.fim, inicio + 1) });

export const TODA_A_EQUIPE = '';
export const SO_OS_MEUS = 'meus';
export const AGENDA_SEM_FILTRO: FiltrosDaAgenda = { responsavel: TODA_A_EQUIPE, situacoes: [] };

/** As quatro situações marcadas mostram o mesmo que nenhuma (todo compromisso tem ao menos um aluno): sem filtro. */
const situacoesQueFiltram = (s: readonly SituacaoCompromisso[]): SituacaoCompromisso[] => (s.length === OPCOES_SITUACAO.length ? [] : [...s]);

/** Lê o endereço. Membro só com a permissão de ver a equipe; situação só com `AGENDA_LER`. */
export function lerFiltrosDaAgenda(
  p: { meus?: string; membro?: string; situacao?: string | string[] },
  permissoes: { agenda: boolean; equipe: boolean },
): FiltrosDaAgenda {
  const responsavel = p.meus === 'true' ? SO_OS_MEUS : permissoes.equipe && p.membro ? p.membro : TODA_A_EQUIPE;
  return { responsavel, situacoes: permissoes.agenda ? lerSituacoes(p.situacao) : [] };
}

/** O que vai para o endereço (`router.setParams`): ausente = `undefined`, para o parâmetro sair. */
export function enderecoDaAgenda(f: FiltrosDaAgenda): { meus: string | undefined; membro: string | undefined; situacao: string | undefined } {
  return {
    meus: f.responsavel === SO_OS_MEUS ? 'true' : undefined,
    membro: f.responsavel && f.responsavel !== SO_OS_MEUS ? f.responsavel : undefined,
    situacao: parametroDasSituacoes(situacoesQueFiltram(f.situacoes)),
  };
}

/** Etiquetas dos filtros aplicados; o contador do botão é o número delas. Membro sem nome conhecido: "Membro da equipe". */
export function chipsDaAgenda(f: FiltrosDaAgenda, nomeDe: (id: string) => string | undefined): { chave: ChaveDoFiltroDaAgenda; texto: string }[] {
  const situacoes = situacoesQueFiltram(f.situacoes);
  const nomes = OPCOES_SITUACAO.filter((o) => situacoes.includes(o.valor)).map((o) => o.rotulo);
  return [
    ...(f.responsavel ? [{ chave: 'responsavel' as const, texto: `Responsável: ${f.responsavel === SO_OS_MEUS ? 'Só os meus' : nomeDe(f.responsavel) ?? 'Membro da equipe'}` }] : []),
    ...(nomes.length ? [{ chave: 'situacoes' as const, texto: `Compromissos: ${nomes.join(', ')}` }] : []),
  ];
}

export const semOFiltroDaAgenda = (f: FiltrosDaAgenda, chave: ChaveDoFiltroDaAgenda): FiltrosDaAgenda => ({ ...f, [chave]: AGENDA_SEM_FILTRO[chave] });
