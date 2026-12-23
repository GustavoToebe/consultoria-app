import type { MelhoresDoExercicio } from '../api/tipos';
import { textoDoPerfil, type Aparelho } from './aparelho';
import { SEM_DADO } from './formatos';
import { textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Folha "Histórico" do exercício do aluno (plano `docs/planos/treino-do-aluno-lacunas-cbum.md`, D2): os melhores que o
 * pacote traz, só reorganizados. Nada é calculado além do que o pacote já tem; sem dado, "—".
 */

/**
 * Os recordes do exercício, um grupo por posição do seletor de resistência (`chaveDoRecorde`). Sem posição nenhuma, um
 * grupo só e sem título, como sempre. O nome vem do cadastro neste celular.
 */
export function gruposDeRecordes(
  exercicios: Record<string, MelhoresDoExercicio>, exercicioId: string, aparelhos: readonly Aparelho[],
): { chave: string; titulo: string | null; melhores: MelhoresDoExercicio | undefined }[] {
  const posicoes = Object.keys(exercicios).filter((k) => k.startsWith(`${exercicioId}|`)).sort();
  const semPosicao = exercicios[exercicioId];
  if (!posicoes.length) return [{ chave: exercicioId, titulo: null, melhores: semPosicao }];
  return [
    ...(semPosicao ? [{ chave: exercicioId, titulo: 'Sem posição informada', melhores: semPosicao }] : []),
    ...posicoes.map((chave, i) => {
      const id = chave.slice(exercicioId.length + 1);
      const aparelho = aparelhos.find((a) => a.perfis?.some((p) => p.id === id));
      const titulo = aparelho ? `${aparelho.apelido} · ${textoDoPerfil(aparelho.perfis!.find((p) => p.id === id)!)}` : `Posição ${i + 1}`;
      return { chave, titulo, melhores: exercicios[chave] };
    }),
  ];
}

export interface LinhaDoRecorde {
  rotulo: string;
  valor: string;
}

/**
 * Três linhas, sempre na mesma ordem: maior carga, mais repetições (a maior contagem entre as cargas; empate, a carga
 * maior) e maior volume (carga × repetições de uma série), com os mesmos nomes do aviso de recorde (`textoDoRecorde`). `null` (exercício sem registro antes do corte) deixa as três em "—".
 */
export function linhasDosRecordes(m: MelhoresDoExercicio | null | undefined, unidade: UnidadeDeCarga = 'kg'): LinhaDoRecorde[] {
  const mais = (m?.repeticoesPorCarga ?? []).reduce<{ carga: number; repeticoes: number } | null>(
    (melhor, r) => (!melhor || r.repeticoes > melhor.repeticoes || (r.repeticoes === melhor.repeticoes && r.carga > melhor.carga) ? r : melhor),
    null,
  );
  return [
    { rotulo: 'Maior carga', valor: m ? textoDaCarga(m.maiorCarga, unidade) : SEM_DADO },
    { rotulo: 'Mais repetições', valor: mais ? `${mais.repeticoes} com ${textoDaCarga(mais.carga, unidade)}` : SEM_DADO },
    { rotulo: 'Maior volume', valor: m ? textoDaCarga(m.maiorVolume, unidade) : SEM_DADO },
  ];
}
