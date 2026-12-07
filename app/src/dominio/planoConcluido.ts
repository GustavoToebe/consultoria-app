import type { PastaDoAluno } from '../api/tipos';
import { dataEmBrasilia } from './agendaPresencial';

/**
 * Plano concluído na folha "Trocar de plano" aparece apagado (decisão de 02/12): só o visual. Só leitura continua
 * valendo apenas para o plano escolhido que não é o `atual`; a pasta concluída que ainda é a `atual` segue funcional.
 */
export const planoApagado = (pasta: Pick<PastaDoAluno, 'concluidaEm'>) => !!pasta.concluidaEm;

/**
 * Espelho da trava do servidor (`pastas/TravaDaPastaConcluida`, D6): registrar treino ou mobilidade numa pasta concluída que
 * já não é a atual só vale até o dia da conclusão. O dia é o de Brasília (`concluidaEm` é um instante; `data` já é o dia do
 * treino), então o próprio dia da conclusão é aceito. Sem `concluidaEm` (pasta aberta, plano sem pasta ou pacote antigo) ou
 * na pasta atual (D5), nada trava.
 */
export function travadoPelaConclusao(data: string, pasta: { concluidaEm?: string | null; atual?: boolean }): boolean {
  return !!pasta.concluidaEm && pasta.atual === false && data > dataEmBrasilia(pasta.concluidaEm);
}
