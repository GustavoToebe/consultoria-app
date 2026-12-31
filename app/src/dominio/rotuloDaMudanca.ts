import type { ConteudoTreino, ExercicioPlano, Serie, Sessao } from '../api/tipos';
import { quantasSemanas, todasAsSessoes } from './semanasDoTreino';

/**
 * O nome de uma alteração do editor de treino para o "Desfazer: <rótulo>" (R1128-C08, 01/12), tirado da diferença entre o
 * conteúdo de antes e o de depois: quem altera (séries, cartão do exercício, sessão) não precisa saber do desfazer. Mudança
 * de campo leva `chave` (o desfazer junta a digitação seguida); mudança de estrutura (somar, tirar, mover, trocar tipo) não.
 * Quem já sabe o nome (receita, remoção, troca de exercício) o passa direto e esta regra nem roda.
 */
export interface RotuloDaMudanca {
  rotulo: string;
  chave?: string;
}

const uids = (lista: readonly { uid: string }[]) => lista.map((x) => x.uid);
const mesmosItens = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
const mesmaOrdem = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const contagem = (n: number, um: string, varios: string) => (n === 1 ? um : `${n} ${varios}`);

/** Séries de um exercício (também a receita de séries do Planejamento); `onde` entra na chave do campo. */
export function rotuloDasSeries(antes: readonly Serie[], depois: readonly Serie[], onde = 'series'): RotuloDaMudanca | null {
  if (antes === depois) return null;
  const a = uids(antes);
  const d = uids(depois);
  if (d.length > a.length && a.every((u) => d.includes(u))) return { rotulo: contagem(d.length - a.length, 'Série adicionada', 'séries adicionadas') };
  if (d.length < a.length && d.every((u) => a.includes(u))) return { rotulo: contagem(a.length - d.length, 'Série removida', 'séries removidas') };
  if (!mesmosItens(a, d)) return { rotulo: 'Séries substituídas' };
  if (!mesmaOrdem(a, d)) return { rotulo: 'Série movida' };
  const porUid = new Map(antes.map((s) => [s.uid, s]));
  if (depois.some((s) => (porUid.get(s.uid)?.tipo ?? null) !== (s.tipo ?? null))) return { rotulo: 'Tipo da série trocado' };
  if (depois.some((s) => (porUid.get(s.uid)?.tecnica?.tipo ?? null) !== (s.tecnica?.tipo ?? null))) return { rotulo: 'Técnica da série trocada' };
  return { rotulo: 'Série alterada', chave: `${onde}:campo` };
}

function rotuloDoExercicio(antes: ExercicioPlano, depois: ExercicioPlano): RotuloDaMudanca | null {
  if (antes === depois) return null;
  if ((antes.exercicioId ?? null) !== (depois.exercicioId ?? null) || (antes.modalidade ?? null) !== (depois.modalidade ?? null)) return { rotulo: 'Exercício trocado' };
  if (antes.series !== depois.series) {
    const r = rotuloDasSeries(antes.series ?? [], depois.series ?? [], `series:${depois.uid}`);
    if (r) return r;
  }
  if (antes.perfilDeResistencia !== depois.perfilDeResistencia) return { rotulo: 'Perfil de resistência alterado', chave: `perfil:${depois.uid}` };
  if (antes.alternativas !== depois.alternativas) return { rotulo: 'Alternativas de troca alteradas' };
  return { rotulo: 'Exercício alterado', chave: `exercicio:${depois.uid}` };
}

function rotuloDaSessao(antes: Sessao, depois: Sessao): RotuloDaMudanca | null {
  if (antes === depois) return null;
  const a = uids(antes.exercicios);
  const d = uids(depois.exercicios);
  if (d.length > a.length) return { rotulo: contagem(d.length - a.length, 'Exercício adicionado', 'exercícios adicionados') };
  if (d.length < a.length) return { rotulo: contagem(a.length - d.length, 'Exercício removido', 'exercícios removidos') };
  if (mesmosItens(a, d) && !mesmaOrdem(a, d)) return { rotulo: 'Exercício movido' };
  if (antes.grupos !== depois.grupos || depois.exercicios.some((e, i) => (e.grupoUid ?? null) !== (antes.exercicios[i]?.grupoUid ?? null))) {
    return { rotulo: 'Grupo de exercícios alterado' };
  }
  const porUid = new Map(antes.exercicios.map((e) => [e.uid, e]));
  for (const e of depois.exercicios) {
    const anterior = porUid.get(e.uid);
    if (!anterior) return { rotulo: 'Exercício trocado' };
    const r = rotuloDoExercicio(anterior, e);
    if (r) return r;
  }
  return { rotulo: 'Sessão alterada', chave: `sessao:${depois.uid}` };
}

/** O nome da alteração no treino inteiro (plano do aluno, semana ou dia de treino). Nulo quando nada mudou. */
export function rotuloDaMudancaNoTreino(antes: ConteudoTreino, depois: ConteudoTreino): RotuloDaMudanca | null {
  if (antes === depois) return null;
  const semanasAntes = quantasSemanas(antes);
  const semanasDepois = quantasSemanas(depois);
  if (semanasDepois > semanasAntes) return { rotulo: 'Semana adicionada' };
  if (semanasDepois < semanasAntes) return { rotulo: 'Semana removida' };
  const sessoesAntes = todasAsSessoes(antes);
  const sessoesDepois = todasAsSessoes(depois);
  const a = uids(sessoesAntes);
  const d = uids(sessoesDepois);
  if (d.length > a.length) return { rotulo: contagem(d.length - a.length, 'Sessão adicionada', 'sessões adicionadas') };
  if (d.length < a.length) return { rotulo: contagem(a.length - d.length, 'Sessão removida', 'sessões removidas') };
  if (!mesmosItens(a, d)) return { rotulo: 'Sessões substituídas' };
  if (!mesmaOrdem(a, d)) return { rotulo: 'Sessão movida' };
  if (antes.metodologia !== depois.metodologia) return { rotulo: 'Metodologia trocada' };
  const porUid = new Map(sessoesAntes.map((s) => [s.uid, s]));
  for (const s of sessoesDepois) {
    const r = rotuloDaSessao(porUid.get(s.uid)!, s);
    if (r) return r;
  }
  return { rotulo: 'Configuração alterada', chave: 'configuracao' };
}
