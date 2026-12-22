import { dataParaTela } from './formatos';
import { minutosParaSegundos, segundosParaMinutos, type ResultadoDoTreino } from './conclusaoDoTreino';
import type { ConclusaoDoTreino } from './sessoesConcluidas';

/**
 * Textos de "Concluir treino" que a tela mostra (frente Engajamento, passo 0.1). As regras (data, duração, comentário)
 * ficam em `conclusaoDoTreino.ts`; aqui só o que a pessoa lê e a leitura do campo em minutos.
 */

export const ROTULO_DO_RESULTADO: Record<ResultadoDoTreino, string> = {
  COMPLETA: 'Fiz tudo',
  PARCIAL: 'Fiz em parte',
};

/** Pergunta da Folha quando a duração é curta (P9). */
export const PERGUNTA_DURACAO_CURTA = 'Esse treino durou menos de 10 minutos. Quer ajustar a duração?';

/** "52 min"; abaixo de 1 min não acontece (o servidor recusa), mas sai "1 min" em vez de "0 min". */
export function textoDaDuracao(segundos: number): string {
  return `${Math.max(1, segundosParaMinutos(segundos))} min`;
}

/** Linha de baixo do "Treino concluído": "Fiz tudo · 52 min" (sem a duração quando não há). */
export function resumoDaConclusao(c: Pick<ConclusaoDoTreino, 'resultado' | 'duracaoSegundos'>): string {
  return [c.resultado ? ROTULO_DO_RESULTADO[c.resultado] : null, c.duracaoSegundos != null ? textoDaDuracao(c.duracaoSegundos) : null]
    .filter(Boolean)
    .join(' · ');
}

/** Linha do cartão "Hoje" do Início depois de concluir (N3): "Treino concluído · Fiz tudo · 52 min". */
export function textoDoHojeConcluido(c: Pick<ConclusaoDoTreino, 'resultado' | 'duracaoSegundos'>): string {
  const resumo = resumoDaConclusao(c);
  return resumo ? `Treino concluído · ${resumo}` : 'Treino concluído';
}

/** O campo de minutos aceita só dígitos (no máximo 3: até 6 h cabe em 360). */
export function soMinutos(texto: string): string {
  return texto.replace(/\D/g, '').slice(0, 3);
}

/** Texto do campo → segundos do registro; vazio = sem duração. O que está no campo é o que vai. */
export function segundosDoCampo(texto: string): number | null {
  const limpo = soMinutos(texto);
  return limpo === '' ? null : minutosParaSegundos(Number(limpo));
}

/** Duração medida (segundos) → texto inicial do campo; sem medida, vazio. */
export function campoDaDuracao(segundos: number | null): string {
  return segundos === null ? '' : String(segundosParaMinutos(segundos));
}

/** Linha que substitui o botão em data futura. */
export function disponivelAPartirDe(data: string): string {
  return `Você poderá concluir este treino a partir de ${dataParaTela(data)}.`;
}

/**
 * O selo único da comemoração ("Mandou bem!", D2 de 21/12): "Treino completo" (verde) com todas as séries previstas feitas,
 * senão "Fiz em parte · 8 de 15 séries" (âmbar suave); nunca os dois. A contagem é a da D6 (`contagemDeSeries`), a mesma do
 * "Você marcou X de Y". Sem série prevista na contagem não há "0 de 0": a sessão só-guia (aquecimento e feeder, decisão de
 * 21/12) é "Treino completo", e a outra vale o resultado escolhido, sem números.
 */
export function seloDaConclusao(p: { total: number; feitas: number; soGuia: boolean; resultado: ResultadoDoTreino | null }): { texto: string; tipo: 'sucesso' | 'atencao' } {
  if (p.soGuia) return { texto: 'Treino completo', tipo: 'sucesso' };
  if (p.total === 0) return p.resultado === 'COMPLETA' ? { texto: 'Treino completo', tipo: 'sucesso' } : { texto: ROTULO_DO_RESULTADO.PARCIAL, tipo: 'atencao' };
  if (p.feitas >= p.total) return { texto: 'Treino completo', tipo: 'sucesso' };
  return { texto: `${ROTULO_DO_RESULTADO.PARCIAL} · ${p.feitas} de ${p.total} ${p.total === 1 ? 'série' : 'séries'}`, tipo: 'atencao' };
}

/** "Você marcou 3 de 15 séries." (ajuda da escolha do resultado). */
export function textoDasSeriesMarcadas(feitas: number, total: number): string {
  if (total === 0) return 'Este treino não tem séries para marcar.';
  return `Você marcou ${feitas} de ${total} ${total === 1 ? 'série' : 'séries'}.`;
}
