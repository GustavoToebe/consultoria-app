import type { CorDaAgenda, ItemExtra, TipoExtra } from '../api/agendaTipos';

/**
 * Agendas extras de leitura (etapa 4): o que se liga em "Minhas agendas" (desligado por padrão, preferência `agendasExtras`),
 * os feriados nacionais e as cores da equipe. Regra pura; cobranças, contratos e aniversários vêm de `GET /agenda/extras`.
 */

export type TipoDaAgendaExtra = TipoExtra | 'FERIADO';

export interface AgendaExtra {
  /** O que fica em `agendasExtras` e é o `agendaId` do item. */
  chave: string;
  tipo: TipoDaAgendaExtra;
  nome: string;
  cor: CorDaAgenda;
  /** A permissão que a mostra (a API confere de novo); `null` = quem vê a agenda. */
  permissao: 'FINANCEIRO_LER' | 'ALUNO_LER' | null;
}

export const AGENDAS_EXTRAS: readonly AgendaExtra[] = [
  { chave: 'extra:cobrancas', tipo: 'COBRANCA', nome: 'Cobranças a vencer', cor: 'OLIVA', permissao: 'FINANCEIRO_LER' },
  { chave: 'extra:contratos', tipo: 'CONTRATO', nome: 'Fim de contrato', cor: 'TERRA', permissao: 'FINANCEIRO_LER' },
  { chave: 'extra:aniversarios', tipo: 'ANIVERSARIO', nome: 'Aniversários', cor: 'MAGENTA', permissao: 'ALUNO_LER' },
  { chave: 'extra:feriados', tipo: 'FERIADO', nome: 'Feriados nacionais', cor: 'TURQUESA', permissao: null },
];

export const agendaExtraDoTipo = (tipo: TipoDaAgendaExtra): AgendaExtra => AGENDAS_EXTRAS.find((a) => a.tipo === tipo)!;

/** As que a pessoa pode ver (a permissão vale mesmo com a preferência ligada em outro momento). */
export const extrasPermitidas = (pode: (permissao: 'FINANCEIRO_LER' | 'ALUNO_LER') => boolean): readonly AgendaExtra[] =>
  AGENDAS_EXTRAS.filter((a) => !a.permissao || pode(a.permissao));

/** Um dia de agenda extra, da API ou dos feriados. */
export type ExtraDaAgenda = Omit<ItemExtra, 'tipo' | 'alunoId' | 'alunoNome'> & { tipo: TipoDaAgendaExtra; alunoId: string | null; nome: string };

export const extraDaApi = ({ alunoNome, ...i }: ItemExtra): ExtraDaAgenda => ({ ...i, nome: alunoNome });

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Domingo de Páscoa (algoritmo de Gauss/Meeus, calendário gregoriano), em UTC. */
function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1));
}

/**
 * Os feriados nacionais do ano (leis federais; 20/11 desde 2024). Carnaval e Corpus Christi são ponto facultativo e
 * feriados estaduais e municipais dependem do lugar: nenhum entra.
 */
export function feriadosNacionais(ano: number): { data: string; nome: string }[] {
  const sextaSanta = pascoa(ano);
  sextaSanta.setUTCDate(sextaSanta.getUTCDate() - 2);
  const fixos: [string, string][] = [['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'],
    ['09-07', 'Independência do Brasil'], ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'], ['11-15', 'Proclamação da República'],
    ...(ano >= 2024 ? [['11-20', 'Consciência Negra'] as [string, string]] : []), ['12-25', 'Natal']];
  return [...fixos.map(([dia, nome]) => ({ data: `${ano}-${dia}`, nome })), { data: iso(sextaSanta), nome: 'Sexta-feira Santa' }]
    .sort((x, y) => x.data.localeCompare(y.data));
}

export function feriadosDoPeriodo(de: string, ate: string): ExtraDaAgenda[] {
  const primeiro = Number(de.slice(0, 4));
  return Array.from({ length: Number(ate.slice(0, 4)) - primeiro + 1 }, (_, i) => feriadosNacionais(primeiro + i)).flat()
    .filter((f) => f.data >= de && f.data <= ate)
    .map((f) => ({ tipo: 'FERIADO', data: f.data, alunoId: null, nome: f.nome, valorCentavos: null }));
}

// ---- Equipe: cor por pessoa ----

/** Em `agendasOcultas`, a pessoa escondida na visão da equipe. */
export const chaveDoMembro = (id: string) => `membro:${id}`;

/**
 * Uma cor da paleta por pessoa, na ordem da lista da equipe (por nome).
 * shortcut: 8 cores; com mais de 8 membros elas se repetem (o nome está na legenda e no resumo do item).
 */
export const CORES_DA_EQUIPE: readonly CorDaAgenda[] = ['AZUL', 'TERRA', 'VIOLETA', 'OLIVA', 'MAGENTA', 'TURQUESA', 'INDIGO', 'ARDOSIA'];

export const coresDaEquipe = (ids: readonly string[]): Map<string, CorDaAgenda> =>
  new Map(ids.map((id, i) => [id, CORES_DA_EQUIPE[i % CORES_DA_EQUIPE.length]]));
