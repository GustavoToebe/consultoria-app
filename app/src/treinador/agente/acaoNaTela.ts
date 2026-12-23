import type { CobrancaResponse } from '../../api/financeiroTipos';
import type { AlunoDetalhe, PlanoResumo } from '../../api/tipos';
import { listarCobrancasDoAluno } from '../../api/rotas';
import { alvoDoCaminho, type AcaoNaTela } from '../../dominio/agente';
import { chavesDaSessao, esquecerDaSessao, gravarNaSessao, lerDaSessao } from '../../ui/cacheDaSessao';
import { chaveDoAluno, chaveDoPlano } from '../plano/cacheDosPlanos';

/** A ação sensível foi feita: a ficha e as listas abertas acompanham. A cobrança é relida à parte (`relerCobranca`). */
export function mostrarAcaoFeita(a: AcaoNaTela, caminho: string, resposta: unknown): void {
  if (a.area === 'PERMISSOES') gravarNaSessao(chaveDoAluno(a.alunoId), resposta as AlunoDetalhe);
  if (a.area !== 'EXCLUSAO') return;
  const tipo = a.acao === 'TREINO_EXCLUIR' ? 'treino' : 'dieta';
  const planoId = alvoDoCaminho(caminho);
  if (!planoId) return;
  esquecerDaSessao(chaveDoPlano(tipo, planoId));
  // A lista da ficha (`treino:<aluno>:`) e a do seletor da pasta (`planos:treino:<aluno>:`).
  for (const chave of [`${tipo}:${a.alunoId}:`, `planos:${tipo}:${a.alunoId}:`].flatMap(chavesDaSessao)) {
    gravarNaSessao(chave, lerDaSessao<PlanoResumo[]>(chave)?.filter((p) => p.id !== planoId));
  }
}

/** O que ficou gravado, do servidor; as linhas dela nas listas de cobranças guardadas acompanham. */
export async function relerCobranca(alunoId: string, cobrancaId: string): Promise<CobrancaResponse> {
  const doAluno = await listarCobrancasDoAluno(alunoId);
  const nova = doAluno.find((c) => c.id === cobrancaId);
  if (!nova) throw new Error('A cobrança não veio na lista do aluno.');
  gravarNaSessao(`cobrancas-do-aluno:${alunoId}`, doAluno);
  // shortcut: os totais da lista de Cobranças aberta atrás da conversa só mudam ao voltar a ela; trocar quando a lista ouvir o cache.
  for (const chave of chavesDaSessao('cobrancas:')) {
    const lista = lerDaSessao<{ itens: CobrancaResponse[] }>(chave);
    if (lista?.itens.some((c) => c.id === cobrancaId)) gravarNaSessao(chave, { ...lista, itens: lista.itens.map((c) => (c.id === cobrancaId ? nova : c)) });
  }
  return nova;
}
