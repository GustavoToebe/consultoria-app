import { dataEmBrasilia, hojeEmBrasilia } from './agendaPresencial';
import { dataRelativa } from './datasRelativas';
import { semAcento } from './telas';

/**
 * Textos dos avisos do topo do Início do aluno (15/12, `aluno/inicio/CartaoDeAviso`): o subtítulo é uma linha só, com o
 * dia relativo de Brasília ("hoje", "ontem", "há 2 dias" ou a data curta).
 */

const quando = (instante: string | null | undefined, hoje: string) => (instante ? dataRelativa(dataEmBrasilia(instante), hoje) : null);

/** "Publicado pelo seu treinador · hoje"; sem a data, só "Publicado pelo seu treinador". */
export function subtituloDoPlanoNovo(publicadoEm: string | null | undefined, hoje: string = hojeEmBrasilia()): string {
  const dia = quando(publicadoEm, hoje);
  return dia ? `Publicado pelo seu treinador · ${dia}` : 'Publicado pelo seu treinador';
}

// shortcut: lista curta de nomes que não dizem nada; nome genérico novo que aparecer entra aqui.
const NOMES_GENERICOS = new Set(['', 'contrato', 'contratos', 'novo contrato', 'contrato digital', 'sem titulo', 'documento']);

export const nomeDoContratoEhGenerico = (titulo: string | null | undefined): boolean =>
  NOMES_GENERICOS.has(semAcento(titulo ?? '').toLowerCase().replace(/\s+/g, ' ').trim());

/** O nome do contrato; se ele é genérico ou vazio, "Enviado por <consultoria> · há 2 dias". */
export function subtituloDoContrato(titulo: string | null | undefined, consultoria: string | null | undefined, geradoEm: string | null | undefined, hoje: string = hojeEmBrasilia()): string {
  if (!nomeDoContratoEhGenerico(titulo)) return titulo!.trim();
  const quem = consultoria?.trim() ? `Enviado por ${consultoria.trim()}` : 'Enviado pelo seu treinador';
  const dia = quando(geradoEm, hoje);
  return dia ? `${quem} · ${dia}` : quem;
}
