import type { PastaDoAluno } from '../api/tipos';
import { dataEmBrasilia } from './agendaPresencial';

/**
 * Plano concluído na folha "Trocar de plano" aparece apagado (decisão de 02/12): só o visual. Só leitura continua
 * valendo apenas para o plano escolhido que não é o `atual`; a pasta concluída que ainda é a `atual` segue funcional.
 */
export const planoApagado = (pasta: Pick<PastaDoAluno, 'concluidaEm'>) => !!pasta.concluidaEm;

/**
 * Com o plano novo já no aparelho, o aluno não começa nada no antigo (D6 revista em 29/12): numa pasta concluída que já não é
 * a atual, a tela só oferece os dias até o da conclusão. Só a tela trava; o que foi marcado antes de o aparelho saber é aceito
 * pelo servidor e sai como "feito no plano anterior" (`pastas/PlanoAnterior`). O dia é o de Brasília (`concluidaEm` é um instante; `data` já é o dia do
 * treino), então o próprio dia da conclusão é aceito. Sem `concluidaEm` (pasta aberta, plano sem pasta ou pacote antigo) ou
 * na pasta atual (D5), nada trava.
 */
export function travadoPelaConclusao(data: string, pasta: { concluidaEm?: string | null; atual?: boolean }): boolean {
  return !!pasta.concluidaEm && pasta.atual === false && data > dataEmBrasilia(pasta.concluidaEm);
}

/** O que o treinador lê no histórico do que o aluno fez no plano antigo que ainda estava no aparelho. */
export const FEITO_NO_PLANO_ANTERIOR = 'Feito no plano anterior';

/**
 * O motivo com que o servidor recusava o registro do plano anterior até 29/12. Só serve para achar na fila do aparelho o que
 * ficou como falha e devolvê-lo ao envio; o texto tem de ser idêntico ao que foi gravado.
 */
export const RECUSA_DE_PASTA_CONCLUIDA = 'Pasta concluída: registro com data depois da conclusão não é aceito.';

/** A recusa da conclusão do treino sem série no servidor, que as séries recusadas acima provocavam junto. */
export const RECUSA_SEM_SERIES = 'Marque pelo menos uma série para concluir o treino.';
