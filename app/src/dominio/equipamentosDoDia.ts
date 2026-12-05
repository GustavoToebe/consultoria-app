import type { Sessao } from '../api/tipos';

/**
 * Equipamentos do dia ("Equipamentos para hoje"): os `equipamento` dos exercícios da sessão, copiados da biblioteca na
 * publicação. Sem repetir (maiúsculas e minúsculas contam como igual; fica a primeira grafia), na ordem em que aparecem,
 * cardio e grupos como qualquer outro exercício. Nada é inventado: sem equipamento nenhum a lista é vazia e a seção não aparece.
 */
/**
 * Título do cartão: "para hoje" só quando a data do treino é hoje (Brasília, a mesma `hoje` da tela); em outra data o cartão fala do treino.
 */
export function tituloDosEquipamentos(data: string, hoje: string): string {
  return data === hoje ? 'Equipamentos para hoje' : 'Equipamentos do treino';
}

export function equipamentosDoDia(sessao: Pick<Sessao, 'exercicios'>): string[] {
  const vistos = new Set<string>();
  const lista: string[] = [];
  for (const e of sessao.exercicios ?? []) {
    const nome = e.equipamento?.trim();
    if (!nome) continue;
    const chave = nome.toLocaleLowerCase('pt-BR');
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    lista.push(nome);
  }
  return lista;
}
