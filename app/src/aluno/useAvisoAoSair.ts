import { useEffect, useState } from 'react';

import { ehDesktop } from '../plataforma/ambiente';
import { avisoAoSairComPendencias, naoEnviadosDoAparelho } from '../dominio/treinosNaoEnviados';
import { useAluno } from '../offline/AlunoProvider';
import { bancoSoNaMemoria } from '../offline/repositorioDesktop';

/**
 * O aviso do "Sair" do aluno: o que ainda não foi enviado (treinos, mobilidade, água, notas de exercício, fotos e vídeo)
 * e o que acontece com isso ao sair; nulo sem nada. Um lugar só para a Conta e a tela de bloqueio do contrato (D19). Dentro do
 * `AlunoProvider`.
 */
export function useAvisoAoSair(): string | null {
  const [apaga, setApaga] = useState(false);
  useEffect(() => {
    if (ehDesktop()) void bancoSoNaMemoria().then(setApaga);
  }, []);
  return avisoAoSairComPendencias(...naoEnviadosDoAparelho(useAluno()), apaga);
}
