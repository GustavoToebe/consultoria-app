import type { Atualizacao } from '../api/tipos';
import { dataSemAnoCorrente } from './datasRelativas';
import { emDias, faseAtualizacao, prazoAtualizacao } from './atualizacao';

export interface ProximaAtualizacao {
  situacao: 'FUTURA' | 'HOJE' | 'ATRASADA';
  titulo: string;
  /** Ao lado do selo do cartão; no dia, o selo "Hoje" já diz tudo. */
  detalhe?: string;
  destino: '/aluno/atualizacao';
}

/**
 * O cartão da atualização no topo do Início do aluno (pedido do Saraiva, 01/12; textos do Gustavo, 23/12):
 * - nada sem pasta ativa (a API manda `dataAtualizacao` nulo) e nada com a atualização ENVIADA ou REVISADA;
 * - antes do dia: "Próxima atualização" e "14/11, em 5 dias"; no dia: "Enviar atualização"; depois, sem envio: "Enviar
 *   atualização" e "Era para 14/11" (os selos "Hoje" e "Atrasada" são do cartão). A data é a efetiva (o novo prazo, se o
 *   aluno avisou atraso).
 * A API manda a atualização não enviada **mais antiga** da pasta: uma atrasada continua aqui, na frente das seguintes, até ser
 * enviada. A fase é recalculada para `hoje` (o dia de Brasília): a cópia salva no aparelho pode ser de dias atrás.
 */
export function proximaAtualizacao(a: Pick<Atualizacao, 'dataAtualizacao' | 'atrasoAte' | 'fase'> | null | undefined, hoje: string): ProximaAtualizacao | null {
  if (!a?.dataAtualizacao) return null;
  const { fase, diasParaData } = faseAtualizacao(hoje, a.dataAtualizacao, a.atrasoAte, a.fase);
  if (fase === 'ENVIADA' || fase === 'REVISADA') return null;
  const data = dataSemAnoCorrente(prazoAtualizacao(a.dataAtualizacao, a.atrasoAte), hoje);
  const destino = '/aluno/atualizacao';
  if (diasParaData === 0) return { situacao: 'HOJE', titulo: 'Enviar atualização', destino };
  return diasParaData < 0
    ? { situacao: 'ATRASADA', titulo: 'Enviar atualização', detalhe: `Era para ${data}`, destino }
    : { situacao: 'FUTURA', titulo: 'Próxima atualização', detalhe: `${data}, ${emDias(diasParaData)}`, destino };
}
