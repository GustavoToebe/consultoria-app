import { avisoAoSairComPendencias, naoEnviadosDoAparelho } from '../dominio/treinosNaoEnviados';
import { useAluno } from '../offline/AlunoProvider';

/**
 * O aviso do "Sair" do aluno: o que ainda não foi enviado (treinos, mobilidade, água, notas de exercício, fotos e vídeo)
 * e que sair apagaria; nulo sem nada. Um lugar só para a Conta e a tela de bloqueio do contrato (D19). Dentro do
 * `AlunoProvider`.
 */
export function useAvisoAoSair(): string | null {
  return avisoAoSairComPendencias(...naoEnviadosDoAparelho(useAluno()));
}
