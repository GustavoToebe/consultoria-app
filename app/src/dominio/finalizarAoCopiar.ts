import type { PastaResumo } from '../api/tipos';

/**
 * "Finalizar a pasta atual" no "Renovar para o próximo ciclo" e no "Copiar para outro período" (decisão de 02/12): a
 * origem é concluída no mesmo passo da cópia (`finalizarOrigem` de `POST /pastas/{id}/replicar`), sem registrar peso.
 * Só aparece com a origem ainda aberta e nasce marcada. O "Nova pasta › Copiar de" não oferece a opção.
 */
export const ROTULO_FINALIZAR_ORIGEM = 'Finalizar a pasta atual';
export const AJUDA_FINALIZAR_ORIGEM = 'A pasta atual passa a constar como concluída. O aluno só passa a ver os planos novos quando você publicar.';
export const FINALIZAR_ORIGEM_INICIAL = true;

export const podeOferecerFinalizar = (pasta: Pick<PastaResumo, 'concluidaEm'>) => !pasta.concluidaEm;

/** Com a opção na tela o campo vai explícito; sem ela (origem concluída) é omitido, e a API entende "não finalizar". */
export function corpoDaCopia<T extends object>(dados: T, origem: Pick<PastaResumo, 'concluidaEm'>, marcada: boolean): T & { finalizarOrigem?: boolean } {
  return podeOferecerFinalizar(origem) ? { ...dados, finalizarOrigem: marcada } : dados;
}

export function avisoDaCopia(acao: 'renovar' | 'copiar', finalizou: boolean): string {
  if (finalizou) return `Pasta ${acao === 'renovar' ? 'renovada' : 'copiada'} e a anterior finalizada. Os planos vieram como rascunho.`;
  return acao === 'renovar' ? 'Pasta renovada. Os planos vieram como rascunho.' : 'Pasta replicada com os treinos, dietas e mobilidades.';
}
