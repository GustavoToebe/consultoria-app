import { ROTULO_DO_RESULTADO } from './conclusaoNaTela';
import type { ResultadoDoTreino } from './mapaDeTreinos';

/** Limite do texto pronto (o post da comunidade aceita mais; o pronto fica curto e editável). */
export const LIMITE_DO_TEXTO_PRONTO = 280;

/**
 * Texto pronto do "Publicar na comunidade" (C11) na tela "Bom trabalho!": só o nome do treino, o resultado e quantos
 * recordes saíram no dia. Nunca carga, peso, medida, dieta ou o comentário do aluno (a função nem os recebe). O nome
 * longo é cortado com "…" para o texto caber em 280.
 */
export function textoDoResultado({ treino, resultado, recordes }: { treino: string; resultado: ResultadoDoTreino | null; recordes: number }): string {
  const fim = [
    resultado ? `, ${ROTULO_DO_RESULTADO[resultado].toLowerCase()}` : '',
    '.',
    recordes > 0 ? ` Bati ${recordes} ${recordes === 1 ? 'recorde pessoal' : 'recordes pessoais'} hoje!` : '',
  ].join('');
  const comeco = 'Treino concluído: ';
  const nome = treino.trim() || 'treino do dia';
  const cabe = LIMITE_DO_TEXTO_PRONTO - comeco.length - fim.length;
  return `${comeco}${nome.length > cabe ? `${nome.slice(0, cabe - 1).trimEnd()}…` : nome}${fim}`;
}

export interface ResumoDoTreino { treino: string; parcial: boolean; recordes: number; comentario: string }

// O texto de `textoDoResultado`, com o que o aluno escreveu depois. Sem o resultado, o nome não pode ter ponto: não daria para
// saber onde ele acaba.
const TEXTO_PRONTO = /^Treino concluído: (?:(.+?), (fiz tudo|fiz em parte)|([^.\n]+))\.(?: Bati (\d+) (?:recorde pessoal|recordes pessoais) hoje!)?(?:\s+([\s\S]+))?$/;

/**
 * O caminho de volta do texto pronto: o mural mostra o treino e os recordes em chips e o comentário do aluno em destaque.
 * Texto que o aluno mudou a ponto de não bater com o pronto: `null`, e a publicação aparece como foi escrita.
 */
export function resumoDoTreino(texto: string): ResumoDoTreino | null {
  const m = TEXTO_PRONTO.exec(texto.trim());
  if (!m) return null;
  return { treino: m[1] ?? m[3], parcial: m[2] === 'fiz em parte', recordes: Number(m[4] ?? 0), comentario: m[5]?.trim() ?? '' };
}
