import type { Atualizacao } from '../api/tipos';
import { dataSemAnoCorrente } from './datasRelativas';
import { emDias, faseAtualizacao, prazoAtualizacao } from './atualizacao';

export interface ProximaAtualizacao {
  situacao: 'FUTURA' | 'HOJE' | 'ATRASADA';
  /** A frase inteira do cartão. */
  texto: string;
  destino: '/aluno/atualizacao';
}

/**
 * O cartão da atualização no topo do Início do aluno (pedido do Saraiva, 01/12; textos do Gustavo, 22/12):
 * - nada sem pasta ativa (a API manda `dataAtualizacao` nulo) e nada com a atualização ENVIADA ou REVISADA;
 * - antes do dia: "Próxima atualização: 14/11 · em 5 dias"; no dia: "Sua atualização é hoje"; depois, sem envio: "Sua
 *   atualização era para 14/11" (o cartão põe o chip "Atrasada"). A data é a efetiva (o novo prazo, se o aluno avisou atraso).
 * A API manda a atualização não enviada **mais antiga** da pasta: uma atrasada continua aqui, na frente das seguintes, até ser
 * enviada. A fase é recalculada para `hoje` (o dia de Brasília): a cópia salva no aparelho pode ser de dias atrás.
 */
export function proximaAtualizacao(a: Pick<Atualizacao, 'dataAtualizacao' | 'atrasoAte' | 'fase'> | null | undefined, hoje: string): ProximaAtualizacao | null {
  if (!a?.dataAtualizacao) return null;
  const { fase, diasParaData } = faseAtualizacao(hoje, a.dataAtualizacao, a.atrasoAte, a.fase);
  if (fase === 'ENVIADA' || fase === 'REVISADA') return null;
  const data = dataSemAnoCorrente(prazoAtualizacao(a.dataAtualizacao, a.atrasoAte), hoje);
  const destino = '/aluno/atualizacao';
  if (diasParaData === 0) return { situacao: 'HOJE', texto: 'Sua atualização é hoje', destino };
  // U+00A0: a data nunca se separa da palavra de antes; se faltar largura, a frase quebra antes das duas.
  return diasParaData < 0
    ? { situacao: 'ATRASADA', texto: `Sua atualização era para\u00A0${data}`, destino }
    : { situacao: 'FUTURA', texto: `Próxima atualização:\u00A0${data} · ${emDias(diasParaData)}`, destino };
}
