import { dataEmBrasilia, hojeEmBrasilia } from './agendaPresencial';
import { dataRelativa } from './datasRelativas';
import { semAcento } from './telas';

/**
 * Textos dos avisos do topo do Início do aluno (`aluno/inicio/CartaoDeAviso`): o detalhe, ao lado do selo ou embaixo dele.
 */

/** "Publicado pelo seu treinador · hoje" (dia relativo de Brasília); sem a data, só "Publicado pelo seu treinador". */
export function subtituloDoPlanoNovo(publicadoEm: string | null | undefined, hoje: string = hojeEmBrasilia()): string {
  return publicadoEm ? `Publicado pelo seu treinador · ${dataRelativa(dataEmBrasilia(publicadoEm), hoje)}` : 'Publicado pelo seu treinador';
}

// shortcut: lista curta de nomes que não dizem nada; nome genérico novo que aparecer entra aqui.
const NOMES_GENERICOS = new Set(['', 'contrato', 'contratos', 'novo contrato', 'contrato digital', 'sem titulo', 'documento']);

export const nomeDoContratoEhGenerico = (titulo: string | null | undefined): boolean =>
  NOMES_GENERICOS.has(semAcento(titulo ?? '').toLowerCase().replace(/\s+/g, ' ').trim());

/** O nome do contrato; se ele é genérico ou vazio, "Enviado por <consultoria>". */
export function subtituloDoContrato(titulo: string | null | undefined, consultoria: string | null | undefined): string {
  if (!nomeDoContratoEhGenerico(titulo)) return titulo!.trim();
  return consultoria?.trim() ? `Enviado por ${consultoria.trim()}` : 'Enviado pelo seu treinador';
}
