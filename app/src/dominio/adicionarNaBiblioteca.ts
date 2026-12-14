import type { ConteudoTreino, Exercicio, ExercicioPlano, Modalidade, Sessao } from '../api/tipos';
import { chaveDeNome } from './importarTreinoDeTexto';
import { MODALIDADES } from './modalidades';
import { mapearSessoes } from './semanasDoTreino';

/**
 * "Adicionar à biblioteca" do exercício "Sem grupo" (D6, 14/12): o exercício do treino digitado à mão (`exercicioId` nulo)
 * ganha o vínculo com a biblioteca, pelo que já existe com o mesmo nome ou por um exercício novo. Uma chave só de nome para
 * as duas perguntas ("já está na biblioteca?" e "quais do rascunho são o mesmo?"): `chaveDeNome`, a da importação de texto
 * (sem acento, sem caixa, espaços únicos, pontuação como espaço). Cardio só casa com cardio, como na importação: vincular
 * musculação a um cardio da biblioteca apagaria as séries.
 */

const ehCardio = (modalidade: string | null | undefined) => modalidade === 'CARDIO';

/** Exercício do treino que pode ganhar o vínculo: fora da biblioteca e com nome. */
export const foraDaBiblioteca = (e: ExercicioPlano): boolean => e.exercicioId === null && chaveDeNome(e.nome) !== '';

/** O exercício da biblioteca com o mesmo nome (e do mesmo lado, cardio ou não); nulo se não há. */
export function mesmoNomeNaBiblioteca(e: Pick<ExercicioPlano, 'nome' | 'modalidade'>, biblioteca: readonly Exercicio[]): Exercicio | null {
  const chave = chaveDeNome(e.nome);
  if (!chave) return null;
  return biblioteca.find((x) => chaveDeNome(x.nome) === chave && ehCardio(x.modalidade) === ehCardio(e.modalidade)) ?? null;
}

/**
 * O exercício do OUTRO lado (cardio × musculação) que ocupa o nome: não se vincula, mas a API recusa criar outro com ele
 * (409 `NOME_EM_USO`, `lower(nome)` sem as pontas entre os ativos, sem olhar a modalidade). Mesma conta da API, não a
 * `chaveDeNome`: diferença só de acento a API aceita. Nulo se o nome está livre.
 */
export function nomeOcupadoNoOutroLado(e: Pick<ExercicioPlano, 'nome' | 'modalidade'>, biblioteca: readonly Exercicio[]): Exercicio | null {
  const nome = e.nome.trim().toLowerCase();
  if (!nome) return null;
  return biblioteca.find((x) => x.nome.trim().toLowerCase() === nome && ehCardio(x.modalidade) !== ehCardio(e.modalidade)) ?? null;
}

/** Os exercícios fora da biblioteca do conjunto, um por nome (o primeiro que aparece): a lista da folha vinda do Resumo. */
export function exerciciosForaDaBiblioteca(sessoes: readonly Sessao[]): ExercicioPlano[] {
  const vistos = new Set<string>();
  const lista: ExercicioPlano[] = [];
  for (const s of sessoes) {
    for (const e of s.exercicios) {
      const chave = `${ehCardio(e.modalidade) ? 'c' : 'm'}:${chaveDeNome(e.nome)}`;
      if (!foraDaBiblioteca(e) || vistos.has(chave)) continue;
      vistos.add(chave);
      lista.push(e);
    }
  }
  return lista;
}

/**
 * Liga ao exercício da biblioteca TODAS as ocorrências do rascunho com o mesmo nome e fora dela: só o `exercicioId` muda
 * (o nome de exibição, as séries e o resto ficam). Sem nada a ligar, devolve o mesmo conteúdo (o histórico não ganha passo vazio).
 */
export function vincularNaBiblioteca(conteudo: ConteudoTreino, nome: string, exercicio: Pick<Exercicio, 'id' | 'modalidade'>): { conteudo: ConteudoTreino; vinculados: number } {
  const chave = chaveDeNome(nome);
  let vinculados = 0;
  // Todas as semanas: "todas as ocorrências do rascunho" é no plano inteiro.
  const novo = mapearSessoes(conteudo, (s) => {
    let mudou = false;
    const exercicios = s.exercicios.map((e) => {
      if (!chave || !foraDaBiblioteca(e) || chaveDeNome(e.nome) !== chave || ehCardio(e.modalidade) !== ehCardio(exercicio.modalidade)) return e;
      mudou = true;
      vinculados++;
      return { ...e, exercicioId: exercicio.id };
    });
    return mudou ? { ...s, exercicios } : s;
  });
  return { conteudo: vinculados ? novo : conteudo, vinculados };
}

/**
 * A modalidade do exercício novo: a do treino quando é uma da biblioteca; senão "Outro" (o exercício digitado não diz qual é,
 * e o app não inventa).
 */
export const modalidadeDoNovo = (e: Pick<ExercicioPlano, 'modalidade'>): Modalidade =>
  e.modalidade && Object.prototype.hasOwnProperty.call(MODALIDADES, e.modalidade) ? (e.modalidade as Modalidade) : 'OUTRO';

/** O aviso depois de vincular. O "Desfazer" do aviso só desfaz o vínculo; o exercício novo continua na biblioteca. */
export function textoDoVinculo(vinculados: number, nome: string, criado: boolean): string {
  const onde = criado ? 'adicionado à biblioteca e vinculado' : 'vinculado à biblioteca';
  return vinculados > 1 ? `“${nome}” ${onde} em ${vinculados} exercícios do treino.` : `“${nome}” ${onde}.`;
}
