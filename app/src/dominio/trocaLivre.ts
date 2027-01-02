import { codigoApi, erroDeConexao } from '@plataforma/web';

import type { AlternativaDeExercicio, ExercicioParaTroca } from '../api/tipos';

/**
 * "Trocar por outro exercício" do aluno (`docs/planos/placas-no-aluno.md`, D9 a D13). O escolhido na busca (só online, D12)
 * vira uma alternativa sintética e segue o caminho da troca por alternativa (`exercicioDoDia`). A série guarda só o
 * `exercicioId`; o nome fica guardado no aparelho (`aluno/nomesDaTrocaLivre`), para a troca já feita funcionar offline.
 */

export const TEXTO_BUSCA_SEM_CONEXAO = 'Para buscar outro exercício, conecte à internet.';
export const TEXTO_TROCA_LIVRE_DESLIGADA = 'O treinador desligou a troca por qualquer exercício.';
export const TEXTO_BUSCA_VAZIA = 'Nenhum exercício encontrado';
/** Nome de um exercício da troca livre que o aparelho não conhece (série feita em outro aparelho). */
export const NOME_DA_TROCA_DESCONHECIDA = 'Outro exercício';
/** Nomes guardados no aparelho: os mais recentes primeiro, até este número. */
export const MAXIMO_DE_NOMES_GUARDADOS = 200;

/** Cuidado de saúde: o aluno não escolhe sozinho este exercício na troca, e a tela não diz o motivo. */
export const motivoSemTroca = (bloqueados: readonly string[] | undefined, exercicioId: string): string | null =>
  (bloqueados?.includes(exercicioId) ? 'Fale com seu treinador' : null);

/** O exercício da busca como alternativa: sem vídeo (a troca livre não traz o da biblioteca). */
export function alternativaDaBusca(e: Pick<ExercicioParaTroca, 'id' | 'nome'>): AlternativaDeExercicio {
  return { exercicioId: e.id, nome: e.nome, videoUrl: null };
}

/** Por que a busca não mostra resultados; `null` = erro comum (com "Tentar de novo"). */
export function motivoDaBusca(erro: unknown): 'desligada' | 'semConexao' | null {
  if (codigoApi(erro) === 'TROCA_LIVRE_DESLIGADA') return 'desligada';
  if (erroDeConexao(erro)) return 'semConexao';
  return null;
}

/** Guarda (ou atualiza) um nome; o mais recente vai à frente e a lista não passa do máximo. */
export function comNomeGuardado(nomes: Readonly<Record<string, string>>, alternativa: Pick<AlternativaDeExercicio, 'exercicioId' | 'nome'>): Record<string, string> {
  const resto = Object.entries(nomes).filter(([id]) => id !== alternativa.exercicioId);
  return Object.fromEntries([[alternativa.exercicioId, alternativa.nome], ...resto].slice(0, MAXIMO_DE_NOMES_GUARDADOS));
}

/** Lê o que foi gravado; texto ausente, quebrado ou fora do formato vira vazio (só se perde o nome, nunca a série). */
export function lerNomesGuardados(texto: string | null): Record<string, string> {
  if (!texto) return {};
  try {
    const valor: unknown = JSON.parse(texto);
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return {};
    return Object.fromEntries(Object.entries(valor).filter((par): par is [string, string] => typeof par[1] === 'string' && par[1].trim() !== ''));
  } catch {
    return {};
  }
}

/** Junta duas leituras (a da memória vence: é a mais nova). */
export function juntarNomes(daMemoria: Readonly<Record<string, string>>, gravados: Readonly<Record<string, string>>): Record<string, string> {
  let nomes: Record<string, string> = { ...gravados };
  for (const [exercicioId, nome] of Object.entries(daMemoria).reverse()) nomes = comNomeGuardado(nomes, { exercicioId, nome });
  return nomes;
}
