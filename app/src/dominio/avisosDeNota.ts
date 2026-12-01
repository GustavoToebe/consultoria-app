import type { AvisoDeNotaNoTreino } from '../api/avisosDeNota';
import { comMaiuscula, dataRelativa } from './datasRelativas';
import { plural } from './formatos';

/**
 * Avisos de nota no treino no Início do treinador (D7, regra `NOTA_NO_TREINO`): quem escreveu nota em qual exercício, sem
 * o texto da nota (o endpoint não o traz e o cartão não o busca). A API manda até {@link LIMITE_DOS_AVISOS} dos últimos
 * {@link DIAS_DOS_AVISOS} dias e não manda total: com o teto cheio a frase diz "as 50 mais recentes", nunca um total.
 * Sem "Visto" (não existe na API), então nada aqui é pendência que some.
 */
export const DIAS_DOS_AVISOS = 14;
export const LIMITE_DOS_AVISOS = 50;
/** Alunos (grupos) mostrados no cartão do Início; o resto vira "E mais N alunos com notas.". */
export const GRUPOS_NO_CARTAO = 5;
export const TITULO_DOS_AVISOS = 'Notas no treino';
export const VAZIO_DOS_AVISOS = `Nenhuma nota no treino nos últimos ${DIAS_DOS_AVISOS} dias.`;

/** Do mais novo ao mais antigo (`criadoEm`); empate pelo id, para a ordem não depender da resposta. */
export function ordenarAvisos(avisos: readonly AvisoDeNotaNoTreino[]): AvisoDeNotaNoTreino[] {
  return [...avisos].sort((a, b) => (a.criadoEm === b.criadoEm ? a.id.localeCompare(b.id) : a.criadoEm < b.criadoEm ? 1 : -1));
}

/** "Ana escreveu uma nota em Agachamento livre"; sem o exercício na versão do plano, "… uma nota num exercício". */
export function textoDoAviso(a: Pick<AvisoDeNotaNoTreino, 'alunoNome' | 'exercicioNome'>): string {
  const exercicio = a.exercicioNome?.trim();
  return `${a.alunoNome} escreveu uma nota ${exercicio ? `em ${exercicio}` : 'num exercício'}`;
}

export interface GrupoDeAvisos {
  alunoId: string;
  alunoNome: string;
  quantidade: number;
  /** Uma nota: a frase inteira; várias: "Ana · 2 notas". */
  titulo: string;
  /** Várias notas: os exercícios sem repetir ("Agachamento livre, Supino reto"); uma nota ou nenhum nome: nulo. */
  exercicios: string | null;
  /** "Hoje", "Ontem", "Há 3 dias" (uma nota) ou "Última hoje" (várias), pelo dia do treino mais recente. */
  quando: string;
  /** Ficha do aluno na aba Acompanhamento (Treinos concluídos e Progresso, onde o texto da nota aparece). */
  href: string;
  falado: string;
}

/** Agrupa por aluno, na ordem do aviso mais recente de cada um. `hoje` é o dia de Brasília (`hojeEmBrasilia`). */
export function agruparAvisosPorAluno(avisos: readonly AvisoDeNotaNoTreino[], hoje: string): GrupoDeAvisos[] {
  const porAluno = new Map<string, AvisoDeNotaNoTreino[]>();
  for (const a of ordenarAvisos(avisos)) {
    const lista = porAluno.get(a.alunoId);
    if (lista) lista.push(a);
    else porAluno.set(a.alunoId, [a]);
  }
  return [...porAluno.values()].map((lista) => {
    const recente = lista[0];
    const n = lista.length;
    const nomes = [...new Set(lista.map((a) => a.exercicioNome?.trim()).filter((e): e is string => !!e))];
    const dia = dataRelativa(recente.data, hoje);
    const titulo = n === 1 ? textoDoAviso(recente) : `${recente.alunoNome} · ${plural(n, 'nota', 'notas')}`;
    const exercicios = n > 1 && nomes.length ? nomes.join(', ') : null;
    // Mais de 7 dias vira data curta ("17/11"): "Última em 17/11".
    const quando = n === 1 ? comMaiuscula(dia) : `Última ${/^\d/.test(dia) ? `em ${dia}` : dia}`;
    return {
      alunoId: recente.alunoId, alunoNome: recente.alunoNome, quantidade: n, titulo, exercicios, quando,
      href: `/treinador/alunos/${recente.alunoId}?aba=acompanhamento`,
      falado: `${[titulo, exercicios, quando.toLowerCase()].filter(Boolean).join(', ')}. Abrir a ficha`,
    };
  });
}

/** "3 notas de 2 alunos nos últimos 14 dias."; com o teto cheio, "As 50 notas mais recentes, de 12 alunos."; vazio, nulo. */
export function resumoDosAvisos(avisos: readonly Pick<AvisoDeNotaNoTreino, 'alunoId'>[]): string | null {
  if (!avisos.length) return null;
  const alunos = plural(new Set(avisos.map((a) => a.alunoId)).size, 'aluno', 'alunos');
  return avisos.length >= LIMITE_DOS_AVISOS
    ? `As ${avisos.length} notas mais recentes, de ${alunos}.`
    : `${plural(avisos.length, 'nota', 'notas')} de ${alunos} nos últimos ${DIAS_DOS_AVISOS} dias.`;
}

/** Os grupos que cabem no cartão e a frase do resto ("E mais 1 aluno com notas."), sem link: não há lista completa ainda. */
export function gruposDoCartao(grupos: readonly GrupoDeAvisos[], maximo = GRUPOS_NO_CARTAO): { mostrados: GrupoDeAvisos[]; resto: string | null } {
  const sobra = grupos.length - maximo;
  return { mostrados: grupos.slice(0, maximo), resto: sobra > 0 ? `E mais ${plural(sobra, 'aluno', 'alunos')} com notas.` : null };
}
