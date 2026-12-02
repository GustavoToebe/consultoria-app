import type { PastaDoAluno } from '../api/tipos';

/**
 * Plano concluído na folha "Trocar de plano" aparece apagado (decisão de 02/12): só o visual. Só leitura continua
 * valendo apenas para o plano escolhido que não é o `atual`; a pasta concluída que ainda é a `atual` segue funcional.
 */
export const planoApagado = (pasta: Pick<PastaDoAluno, 'concluidaEm'>) => !!pasta.concluidaEm;
