/**
 * Idade em anos completos na data `hoje` (ISO, o "hoje" de Brasília de quem chama), a partir do nascimento (ISO). Nula sem
 * data ou com nascimento depois de hoje. Só exibição para a equipe (lote E, 15/12): nunca vai ao aluno nem aos
 * aniversários do Início, onde a idade continua escondida.
 */
export function idadeEmAnos(nascimento: string | null | undefined, hoje: string): number | null {
  if (!nascimento || !/^\d{4}-\d{2}-\d{2}$/.test(nascimento) || nascimento > hoje) return null;
  const [an, mn, dn] = nascimento.split('-').map(Number);
  const [ah, mh, dh] = hoje.split('-').map(Number);
  return ah - an - (mh < mn || (mh === mn && dh < dn) ? 1 : 0);
}

/** "24 anos", "1 ano". */
export function textoDaIdade(anos: number): string {
  return `${anos} ${anos === 1 ? 'ano' : 'anos'}`;
}
