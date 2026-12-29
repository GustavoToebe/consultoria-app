import type { Atualizacao } from '../api/tipos';
import { dataSemAnoCorrente } from './datasRelativas';
import { emDias, faseAtualizacao, prazoAtualizacao } from './atualizacao';

export interface ProximaAtualizacao {
  situacao: 'FUTURA' | 'HOJE' | 'ATRASADA';
  titulo: string;
  /** Ao lado do selo do cartão; no dia, o selo "Hoje" já diz tudo. */
  detalhe?: string;
  destino: '/aluno/atualizacao' | `/aluno/atualizacao?id=${string}`;
}

type Ocorrencias = Pick<Atualizacao, 'dataAtualizacao' | 'atrasoAte' | 'fase' | 'outras'>;

/**
 * A ocorrência que o Início e os lembretes mostram: a principal ou, já enviada ou revisada, a próxima não enviada que a API
 * manda em `outras` (hotfix de 28/12; o feedback não lido tem o aviso dele). `outra` é o id dela, para abrir a certa.
 */
export function ocorrenciaDaProxima(a: Ocorrencias | null | undefined) {
  if (!a?.dataAtualizacao) return null;
  if (a.fase !== 'ENVIADA' && a.fase !== 'REVISADA') return { dataAtualizacao: a.dataAtualizacao, atrasoAte: a.atrasoAte, fase: a.fase, outra: null };
  const prazo = (o: { data: string; atrasoAte: string | null }) => prazoAtualizacao(o.data, o.atrasoAte);
  const [o] = [...(a.outras ?? [])].sort((x, y) => prazo(x).localeCompare(prazo(y)));
  return o ? { dataAtualizacao: o.data, atrasoAte: o.atrasoAte, fase: o.fase, outra: o.id } : null;
}

/** "Sem próxima atualização" na ficha: a pasta em uso ainda não acabou e não há nada para o aluno enviar. */
export const semProximaAtualizacao = (a: Ocorrencias, fimDaPasta: string | null, hoje: string) =>
  !!fimDaPasta && fimDaPasta >= hoje && !ocorrenciaDaProxima(a);

/**
 * O cartão da atualização no topo do Início do aluno (pedido do Saraiva, 01/12; textos do Gustavo, 23/12):
 * - nada sem pasta ativa (a API manda `dataAtualizacao` nulo); com a principal ENVIADA ou REVISADA, a próxima de `outras` e,
 *   sem ela, nada (`ocorrenciaDaProxima`);
 * - antes do dia: "Próxima atualização" e "14/11, em 5 dias"; no dia: "Enviar atualização"; depois, sem envio: "Enviar
 *   atualização" e "Era para 14/11" (os selos "Hoje" e "Atrasada" são do cartão). A data é a efetiva (o novo prazo, se o
 *   aluno avisou atraso).
 * A API manda a atualização não enviada **mais antiga** da pasta: uma atrasada continua aqui, na frente das seguintes, até ser
 * enviada. A fase é recalculada para `hoje` (o dia de Brasília): a cópia salva no aparelho pode ser de dias atrás.
 */
export function proximaAtualizacao(a: Ocorrencias | null | undefined, hoje: string): ProximaAtualizacao | null {
  const o = ocorrenciaDaProxima(a);
  if (!o) return null;
  const { diasParaData } = faseAtualizacao(hoje, o.dataAtualizacao, o.atrasoAte, o.fase);
  const data = dataSemAnoCorrente(prazoAtualizacao(o.dataAtualizacao, o.atrasoAte), hoje);
  const destino = o.outra ? `/aluno/atualizacao?id=${o.outra}` as const : '/aluno/atualizacao';
  if (diasParaData === 0) return { situacao: 'HOJE', titulo: 'Enviar atualização', destino };
  return diasParaData < 0
    ? { situacao: 'ATRASADA', titulo: 'Enviar atualização', detalhe: `Era para ${data}`, destino }
    : { situacao: 'FUTURA', titulo: 'Próxima atualização', detalhe: `${data}, ${emDias(diasParaData)}`, destino };
}
