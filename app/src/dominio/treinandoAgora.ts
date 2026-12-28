import { plural } from './formatos';

/** "Treinando agora" (E2 2A): textos do cartão e do detalhe. Os prazos (90 s atrasado, 5 min fora) são do servidor. */
export const INTERVALO_AO_VIVO_MS = 30_000;

export const VAZIO_DO_TREINANDO = 'Ninguém treinando agora.';
export const EXPLICACAO_DO_TREINANDO = 'O aluno aparece enquanto está com o treino aberto no app.';
export const SEM_ATUALIZACAO = 'Sem conexão: mostrando o último dado recebido.';
export const FORA_DO_AO_VIVO = 'O treino terminou ou está sem sinal há mais de 5 minutos.';

export const textoDaQuantidade = (n: number) => `${plural(n, 'aluno', 'alunos')} treinando`;

/** "agora", "há 40 s", "há 3 min": quando chegou o último sinal. */
export function textoDoUltimoSinal(segundos: number): string {
  if (segundos < 10) return 'agora';
  return segundos < 60 ? `há ${segundos} s` : `há ${Math.floor(segundos / 60)} min`;
}

export const textoDasSeries = (feitas: number, total: number) => `${feitas} de ${plural(total, 'série', 'séries')}`;
