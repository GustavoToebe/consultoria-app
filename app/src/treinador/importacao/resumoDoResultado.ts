/** Nome do que cada destino grava, no singular e no plural (todos masculinos: "novo", "atualizado"). */
const NOMES: Record<string, readonly [string, string]> = {
  alunos: ['aluno', 'alunos'],
  pesos: ['registro de peso', 'registros de peso'],
  exercicios: ['exercício', 'exercícios'],
  alimentos: ['alimento', 'alimentos'],
  suplementos: ['suplemento', 'suplementos'],
  outros: ['item', 'itens'],
};

/**
 * Frase do topo do resultado de uma importação (A4 de 21/12): só o que aconteceu, na ordem dos cartões
 * ("1 aluno atualizado."; "2 alunos novos, 1 linha com erro."). Nada aconteceu: "Nenhum aluno importado.". As cobranças
 * têm a própria (`textoDoResultadoDeCobrancas`).
 */
export function resumoDoResultado(destino: string, r: { novos: number; atualizados: number; ignorados: number; comErro: number }): string {
  const [um, varios] = NOMES[destino] ?? ['item', 'itens'];
  const nome = (n: number) => `${n} ${n === 1 ? um : varios}`;
  const partes = [
    r.novos > 0 ? `${nome(r.novos)} ${r.novos === 1 ? 'novo' : 'novos'}` : null,
    r.atualizados > 0 ? `${nome(r.atualizados)} ${r.atualizados === 1 ? 'atualizado' : 'atualizados'}` : null,
    r.ignorados > 0 ? `${nome(r.ignorados)} já ${r.ignorados === 1 ? 'existia' : 'existiam'}` : null,
    r.comErro > 0 ? `${r.comErro} ${r.comErro === 1 ? 'linha' : 'linhas'} com erro` : null,
  ].filter((p): p is string => p !== null);
  return partes.length ? `${partes.join(', ')}.` : `Nenhum ${um} importado.`;
}
