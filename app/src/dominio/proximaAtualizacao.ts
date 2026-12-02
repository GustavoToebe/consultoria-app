import type { Atualizacao } from '../api/tipos';
import { comMaiuscula, dataSemAnoCorrente } from './datasRelativas';
import { emDias, faseAtualizacao, prazoAtualizacao } from './atualizacao';

export interface ProximaAtualizacao {
  /** "Sua próxima atualização" ou, passado o prazo, a frase inteira "Atualização marcada para 26/10" (uma linha só). */
  rotulo: string;
  /** dd/mm (com o ano só se for de outro ano). */
  data: string;
  /** "Sua próxima atualização: 26/10": a frase inteira (e o começo do nome acessível). */
  texto: string;
  /** Data grande embaixo do rótulo; falso depois do prazo (a data já vai na frase, sem quebrar em tela estreita). */
  destaque: boolean;
  /** "Em 7 dias", "Amanhã", "Hoje"; nulo depois do prazo (o atraso já aparece em Suas pendências). */
  quando: string | null;
  destino: '/aluno/atualizacao';
}

/**
 * Data da próxima atualização no topo do Início do aluno (pedido do Saraiva, 01/12; regras a confirmar pelo Gustavo):
 * - nada sem pasta ativa (a API manda `dataAtualizacao` nulo) e nada com a atualização ENVIADA ou REVISADA (a data é a da
 *   já enviada; a próxima ainda não existe);
 * - NENHUMA, AVISO e ABERTA: "Sua próxima atualização: dd/mm", pela data efetiva (o novo prazo, se o aluno avisou atraso);
 * - ATRASADA: "Atualização marcada para dd/mm" numa linha só (espaço sem quebra antes da data), neutro (o alarme fica em
 *   Suas pendências).
 * A fase é recalculada para `hoje`: a cópia salva no aparelho pode ter a fase de dias atrás (sem internet).
 * Não muda quando o questionário abre (véspera): só mostra a data.
 */
export function proximaAtualizacao(a: Atualizacao | null | undefined, hoje: string): ProximaAtualizacao | null {
  if (!a?.dataAtualizacao) return null;
  const { fase, diasParaData } = faseAtualizacao(hoje, a.dataAtualizacao, a.atrasoAte, a.fase);
  if (fase === 'ENVIADA' || fase === 'REVISADA') return null;
  const data = dataSemAnoCorrente(prazoAtualizacao(a.dataAtualizacao, a.atrasoAte), hoje);
  const atrasada = fase === 'ATRASADA';
  // U+00A0: "para" e a data nunca se separam; se faltar largura, a frase quebra antes deles, não no meio da data.
  const rotulo = atrasada ? `Atualização marcada para\u00A0${data}` : 'Sua próxima atualização';
  return {
    rotulo,
    data,
    texto: atrasada ? rotulo : `${rotulo}: ${data}`,
    destaque: !atrasada,
    quando: atrasada ? null : comMaiuscula(emDias(diasParaData)),
    destino: '/aluno/atualizacao',
  };
}
