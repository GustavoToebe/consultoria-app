import type { ChaveDaCorDaAgenda } from '../api/agendaTipos';
import { misturar } from '../tema/tokens';
import { situacaoDoCompromisso } from './agendaPresencial';
import { itensDaCelula, type ItemDoCalendario, minutosOcupados } from './agendaCalendario';
import type { HorarioDeTrabalho } from './preferencias';

/**
 * O que cada dia da Agenda mostra (etapa visual, 22/12): o estado do item, quantos cabem na célula do Mês, as atualizações
 * agrupadas, as horas à vista da grade e a intensidade do dia no Ano. Regra pura: quem mede a tela é o componente.
 */

/** O estado que muda o desenho do item. Agendado, atualização aberta no prazo e evento não têm. */
export type EstadoDoItem = 'concluida' | 'atrasada' | 'adiada' | 'cancelada';

export function estadoDoItem(item: Pick<ItemDoCalendario, 'fonte' | 'cancelado'>): EstadoDoItem | null {
  if (item.cancelado) return 'cancelada';
  const f = item.fonte;
  if (f.origem === 'COMPROMISSO') return situacaoDoCompromisso(f.compromisso) === 'REALIZADO' ? 'concluida' : null;
  if (f.origem !== 'ATUALIZACAO') return null;
  if (f.atualizacao.fase === 'REVISADA') return 'concluida';
  if (f.atualizacao.fase === 'ATRASADA') return 'atrasada';
  return f.atualizacao.fase !== 'ENVIADA' && f.atualizacao.atrasoAte ? 'adiada' : null;
}

/** A partir de quantas atualizações no mesmo dia o Mês mostra "3 atualizações" numa linha só. */
export const MINIMO_PARA_AGRUPAR = 3;
/** A célula do Mês nunca mostra menos que isto (o grupo e o "+N"); numa janela baixa a área rola. */
export const LINHAS_MINIMAS_NO_MES = 2;

/** Quantas linhas de item cabem na altura que sobra embaixo do número do dia. */
export const linhasQueCabem = (altura: number, linha: number, vao: number): number =>
  Math.max(LINHAS_MINIMAS_NO_MES, Math.floor((altura + vao) / (linha + vao)));

/**
 * As linhas da célula do Mês: o grupo das atualizações (uma linha, em cima), os itens soltos que cabem e quantos ficam para
 * o "+N". Com `agrupar` desligado, ou poucas atualizações, cada uma é um item solto.
 */
export function linhasDaCelula(itens: readonly ItemDoCalendario[], linhas: number, agrupar: boolean): {
  grupo: ItemDoCalendario[] | null; visiveis: ItemDoCalendario[]; mais: number;
} {
  const atualizacoes = agrupar ? itens.filter((i) => i.origem === 'ATUALIZACAO') : [];
  const grupo = atualizacoes.length >= MINIMO_PARA_AGRUPAR ? atualizacoes : null;
  const soltos = grupo ? itens.filter((i) => i.origem !== 'ATUALIZACAO') : itens;
  return { grupo, ...itensDaCelula(soltos, linhas - (grupo ? 1 : 0)) };
}

/** As horas desenhadas na grade e o que há antes e depois delas. */
export interface HorasDaGrade {
  de: number;
  ate: number;
  /** `recolhida` = dá para mostrar; `aberta` = a pessoa abriu e pode recolher; `null` = nada a fazer (não existe ou tem item). */
  antes: 'recolhida' | 'aberta' | null;
  depois: 'recolhida' | 'aberta' | null;
}

/**
 * A grade mostra o horário de trabalho; o que fica antes e depois está recolhido e abre inteiro quando há algo marcado ali
 * (nunca se esconde um compromisso) ou quando a pessoa pede.
 */
export function horasDaGrade(itens: readonly ItemDoCalendario[], dias: readonly string[], h: HorarioDeTrabalho,
  abertas: { antes: boolean; depois: boolean }): HorasDaGrade {
  const ocupados = minutosOcupados(itens, dias);
  const temAntes = !!ocupados && ocupados.de < h.inicio * 60;
  const temDepois = !!ocupados && ocupados.ate > h.fim * 60;
  const lado = (existe: boolean, tem: boolean, aberta: boolean) => (!existe || tem ? null : aberta ? 'aberta' : 'recolhida');
  return {
    de: temAntes || abertas.antes ? 0 : h.inicio,
    ate: temDepois || abertas.depois ? 24 : h.fim,
    antes: lado(h.inicio > 0, temAntes, abertas.antes),
    depois: lado(h.fim < 24, temDepois, abertas.depois),
  };
}

/** A cor da intensidade do Ano (uma agenda nunca muda de cor por isso; é só a escala). */
export const COR_DA_INTENSIDADE: ChaveDaCorDaAgenda = 'INDIGO';
/** Quanto da cor entra no fundo em cada degrau (0 = dia vazio); contraste em `contrasteDoBloco.test.ts`. */
export const FORCA_DA_INTENSIDADE = [0, 0.14, 0.26, 0.38, 0.5] as const;

/** O degrau do dia no Ano: 1 item, 2 ou 3, de 4 a 6, 7 ou mais. */
export const intensidadeDoDia = (total: number): 0 | 1 | 2 | 3 | 4 => (total <= 0 ? 0 : total === 1 ? 1 : total <= 3 ? 2 : total <= 6 ? 3 : 4);

/** A legenda do Ano: o primeiro total de cada degrau e o texto dele. */
export const DEGRAUS_DA_INTENSIDADE = [{ de: 1, texto: '1' }, { de: 2, texto: '2 a 3' }, { de: 4, texto: '4 a 6' }, { de: 7, texto: '7 ou mais' }] as const;

export const fundoDaIntensidade = (cor: string, superficie: string, total: number): string => {
  const forca = FORCA_DA_INTENSIDADE[intensidadeDoDia(total)];
  return forca ? misturar(superficie, cor, forca) : 'transparent';
};
